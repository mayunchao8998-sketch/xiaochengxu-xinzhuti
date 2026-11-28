// AI 贸易 · 任务详情（02 §4 tradeDetail；01 T07）：taskId 不直接授予访问权——本人＋当前岗位对得上才给，且按岗位投影。
// 先给「需要你做什么」，再给证据/方案；每个 allowedAction 带令牌；来源单据只走白名单目标，不渲染任意 URL。
'use strict';
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const explainMod = require('./explain');
const view = require('./view');
const roleview = require('./roleview');
const dispatch = require('./dispatch');
const { rejected } = require('./errors');

// 来源单据白名单：kind → 路由模板。后端只放行登记过的 kind 且 id 形状合规的
const SOURCE_ROUTES = { plan: '/pages/plan/index?id=', order: '/pages/detail/index?id=' };
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const TODO = { decide: '请对这条建议做决定', quote: '请向供应方询价并录入真实条件', verify: '请核实下面的事项' };
const DONE_STATES = ['decided', 'done', 'transferred', 'superseded', 'invalid'];
const SAVE_ACTIONS = ['tradeSaveDemand', 'tradeSaveQuote'];
const FB_ACTION = { quote: 'tradeFeedback', verify: 'tradeFeedback', diagnose: 'tradeFeedback' };
// 同一条核实/询价任务上除反馈外可做的写动作（令牌各自发，岗位不对的发了也会在写入时被拒）
const EXTRA = { sales: { verify: ['tradeSaveDemand', 'tradeLinkBusiness'] }, guest: { verify: ['tradeSaveDemand', 'tradeLinkBusiness'] }, purchase: { quote: ['tradeSaveQuote'] } };

// 反馈能选的结果名：直接取 writes.js 的 ENUM／VKIND（写入时校验的就是这两张表），不另抄一份
function outcomesOf(actor, task) {
  const W = require('./writes');
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const vk = actor.role === 'keeper' && typeof task.verifyKind === 'string' ? task.verifyKind : null;
  const table = vk ? (own(W.VKIND, vk) ? W.VKIND[vk] : {}) : (own(W.ENUM, actor.role) ? W.ENUM[actor.role] : {});
  return Object.keys(table);
}

function sourcesOf(task) {
  const out = [];
  (task.linkedBusinessRefs || []).forEach(r => {
    if (r && SOURCE_ROUTES[r.kind] && typeof r.id === 'string' && ID_RE.test(r.id)) out.push({ kind: r.kind, label: r.kind === 'plan' ? '销售计划' : '业务单据', route: SOURCE_ROUTES[r.kind] + encodeURIComponent(r.id) });
  });
  return out;
}

async function detail(actor, ev, deps) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || !ev.taskId || ev.taskId.length > 128) return rejected('BAD_REQUEST', '参数不完整');
  let task, cs, ver, va = actor;   // va＝页面按谁的视角画：运维代点时是任务原岗位（公司领导），令牌与写入仍用运维本人
  try {
    task = await store.getDoc(store.trade('ai_trade_tasks'), ev.taskId);
    // 本人＋岗位＋范围三者都要对得上（换公司/换单位后旧任务不再可读），不区分「不存在」和「不是你的」
    const peek = dispatch.peekOk(actor, task, deps && deps.cfg);   // 公司决策领导只读看库管核实／采购询价并派人，不代办
    if (!store.ownerOk(actor, task) && !peek) return rejected('TASK_NOT_FOUND', '没有找到这条任务');   // 问163-2：运维可看并代点公司领导的决策任务
    va = peek ? dispatch.peekAs(task) : await store.withOpenid(store.viewAs(actor, task), actor);
    cs = await store.getDoc(store.trade('ai_trade_cases'), task.caseId);
    if (!store.scopeOk(task, cs, va)) return rejected('TASK_NOT_FOUND', '没有找到这条任务');
    if (await require('./bookfence').denied(actor, task, ev, store.biz)) return rejected('TASK_NOT_FOUND', '没有找到这条任务');   // 问1300-07：任务挂的单据不在本人有权、或不在前端当前账的那本账，一律按没有这条任务拒
    ver = cs ? await store.getDoc(store.trade('ai_trade_versions'), ids.versionId(task.caseId, cs.currentVersion)) : null;
  } catch (e) { console.error('[aitrade] detail', e && e.message); return { ok: false, code: 'READ_FAILED', msg: '读取失败，请稍后再试', completion: 'rejected' }; }   // 读失败：不是业务写入，不标「结果未明」
  if (!cs || !ver) return { ok: false, code: 'READ_FAILED', msg: '数据暂时不全，请稍后再试', completion: 'rejected' };   // 任务在、案例或版本缺：读取不完整，不冒充「没有这条任务」
  const analysis = { type: cs.type, scopeKey: cs.scopeKey, version: cs.currentVersion, priorityClass: cs.priorityClass, facts: ver.facts, scenarios: ver.scenarios, requiredChecks: (ver.facts && ver.facts.requiredChecks) || [] };
  const ex = await explainMod.explain(va, analysis, { cfg: deps && deps.cfg });
  if (!ex) return rejected('TASK_NOT_FOUND', '没有找到这条任务');
  const open = store.OPEN_TASK.indexOf(task.state) >= 0 && cs.state === 'open';
  const stale = task.version !== cs.currentVersion;                       // 任务指向旧版本：提示重算，不允许直接决定
  const allowed = [];
  let sign = null;
  const peekOnly = va !== actor && actor.role === 'boss';   // 领导只读看：不发反馈令牌
  if (open && !stale) {
    // 保存类动作可多次改写：bizKey 随任务 rev 变（与技术设置同做法），否则改写会撞上一次的同 bizKey
    const mk = (action) => { try { const t = token.issue(actor, { action: action, targetKind: 'task', targetId: ev.taskId, rev: task.rev, caseRev: cs.rev, version: cs.currentVersion, generation: SAVE_ACTIONS.indexOf(action) >= 0 ? task.rev : (task.generation || 0) }); allowed.push({ action: action, actionToken: t.actionToken, bizKey: t.bizKey }); } catch (e) { sign = 'SIGN_KEY_MISSING'; } };
    if (task.taskKind === 'decide') mk('tradeDecide'); else if (FB_ACTION[task.taskKind] && !peekOnly) { mk(FB_ACTION[task.taskKind]); ((EXTRA[va.role] || {})[task.taskKind] || []).forEach(mk); }
    // 2026-10-10 Codex 0003 第 12 项（P049）：反馈令牌带上本岗本任务能选的结果（与 writes.feedback 选表同一判据：库管核实子任务用 VKIND，其余按岗位 ENUM），页面按它画岗位按钮，不自判
    const fb = allowed.filter(a => a.action === 'tradeFeedback')[0];
    if (fb) fb.outcomes = outcomesOf(va, task);
  }
  if (!task.readAt && open && va === actor) { try { const t = token.issue(actor, { action: 'tradeMarkRead', targetKind: 'task', targetId: ev.taskId, rev: task.rev, caseRev: cs.rev, version: cs.currentVersion, generation: task.generation || 0 }); allowed.push({ action: 'tradeMarkRead', actionToken: t.actionToken, bizKey: t.bizKey }); } catch (e) { sign = 'SIGN_KEY_MISSING'; } }
  const srcs = view.viewRole(va) === 'unit' ? [] : sourcesOf(task);
  const rv = await roleview.roleViewOf(va, task, cs, ex, srcs);   // 2026-10-04 待办 T07：岗位块（只给本岗位本人）
  if (actor.role === 'admin' && task.taskKind === 'diagnose' && open && !stale) { try { const rv0 = (deps && deps.cfg && deps.cfg.rev) || 0; const t = token.issue(actor, { action: 'tradeRunScan', targetKind: 'config', targetId: 'SCAN', rev: rv0, caseRev: null, version: 0, generation: rv0 }); allowed.push({ action: 'tradeRunScan', actionToken: t.actionToken, bizKey: t.bizKey }); } catch (e) { /* 没有令牌页面不画「有界重试」 */ } }
  // 10-09 §三：安排核实——领导决定任务上：可发起（令牌＋候选库管，服务端判合格才给）与只读跟踪；库管子任务上：领导的核实说明
  let vv = null;
  if (task.taskKind === 'decide' && va.role === 'boss') {
    try { vv = await require('./verify').leaderView(actor, Object.assign({ _id: ev.taskId }, task), cs, deps && deps.cfg, open && !stale); }
    catch (e) { vv = null; if (e && e.code === 'SIGN_KEY_MISSING') sign = 'SIGN_KEY_MISSING'; else console.error('[aitrade] detail verify', e && e.message); }
    if (vv && vv.token) allowed.push(vv.token);
  }
  // 领导／运维打开库管核实、采购询价：可派给该岗位在岗的人（令牌＋候选）；任务已结束给处理人与结果
  let dsp = null, handled = null;
  try { dsp = await dispatch.dispatchView(actor, Object.assign({ _id: ev.taskId }, task), cs, open && !stale, deps && deps.cfg); if (dsp && DONE_STATES.indexOf(task.state) >= 0) dsp = null; if (dsp && dsp.token) allowed.push(dsp.token); }
  catch (e) { dsp = null; if (e && e.code === 'SIGN_KEY_MISSING') sign = 'SIGN_KEY_MISSING'; else console.error('[aitrade] detail dispatch', e && e.message); }
  try { handled = await dispatch.handledOf(Object.assign({ _id: ev.taskId }, task), cs); } catch (e) { handled = null; console.error('[aitrade] detail handled', e && e.message); }
  const verifyReq = task.taskKind === 'verify' && typeof task.verifyKind === 'string' ? { kind: task.verifyKind, round: task.round || 1, note: typeof task.note === 'string' ? task.note : '', reason: task.reverifyReason || null } : null;
  return { ok: true, data: {
    dispatch: dsp ? { fromName: dsp.fromName, role: dsp.role, targets: dsp.targets, noTarget: dsp.noTarget } : null, handled: handled,
    verify: vv ? { track: vv.track, targets: vv.targets, reverify: vv.reverify, noTarget: !!vv.noTarget } : null, verifyReq: verifyReq,
    taskId: ev.taskId, caseId: task.caseId, taskKind: task.taskKind, state: task.state, caseState: cs.state, priorityClass: cs.priorityClass, version: cs.currentVersion, taskVersion: task.version,
    rev: task.rev, caseRev: cs.rev, stale: stale, needRecalc: stale, todo: TODO[task.taskKind] || '请查看', title: ex.view.title, headline: view.headline(task.taskKind, va.role, ex.view), deadline: ex.view.deadline, scopeLabel: ex.view.scopeLabel, role: va.role, viewRole: view.viewRole(va),
    form: (va.role === 'sales' || va.role === 'guest') && task.taskKind === 'verify' && typeof cs.specKey === 'string' && cs.specKey.length <= 60 ? { specKey: cs.specKey } : null,   // 需求表单要的规格键：只给本人自己的核实任务，页面不显示
    explain: { source: ex.source, summary: ex.summary, points: ex.points }, evidence: ex.view.facts.map(f => ({ key: f.key, label: f.label, display: f.display })),
    scenarios: ex.view.scenarios.map(s => ({ id: s.id, label: s.label, missing: s.missing, facts: s.facts.map(f => ({ key: f.key, label: f.label, display: f.display })) })),
    missing: ex.view.missing, checks: ex.view.checks, sources: srcs, roleView: rv, allowedActions: allowed, signError: sign,
    decision: cs.decision ? { decision: cs.decision.decision, at: cs.decision.at } : null, nextReviewAt: cs.nextReviewAt || null, finished: DONE_STATES.indexOf(task.state) >= 0 } };
}
module.exports = { detail: detail, SOURCE_ROUTES: SOURCE_ROUTES };
