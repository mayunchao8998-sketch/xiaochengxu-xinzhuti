// AI 贸易 · 核实反馈、单据关联、需求/报价保存、技术设置（01 T08；02 §4 §5 outcome 枚举）。
// 全部经 store.runWrite：同请求回放、令牌锁 bizKey、事务里再核 rev / 版本 / 范围、写请求结果＋审计。
// 不写原业务、不改库存、不算金额：数量/金额只记录「谁在什么条件下说了什么」，经营结论仍由领导 tradeDecide 做。
'use strict';
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const cfgMod = require('./config');
const { Rej, rejected } = require('./errors');
const { ymdOk } = require('./runtime/bjday.js');

const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);   // 返修七：所有按键查表一律 own 判断，constructor/__proto__/toString 不当成合法键
const isInt = x => Number.isInteger(x) && x >= 0;
const posInt = x => Number.isInteger(x) && x > 0 && x <= 1e9;
const str = (x, n) => typeof x === 'string' && x.trim().length > 0 && x.length <= n;
const dateOk = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && ymdOk(d);
const reasonOk = r => r === undefined || (typeof r === 'string' && r.length <= 200);
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const RUN_IDS = ['RUN_scan', 'RUN_send'];
const FB_KINDS = ['verify', 'quote', 'diagnose'];

function lockTo(actor, ev, action) {
  const c = token.verify(actor, ev.actionToken, action);
  if (c.targetKind !== 'task' || c.targetId !== ev.taskId) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
  if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
  return c;
}
// details 只认白名单字段，多一个字段就拒（不让自由文本/他人对象混进库）；返回清洗后的对象或 null
function pick(d, spec) {
  if (d === undefined || d === null) d = {};
  if (typeof d !== 'object' || Array.isArray(d)) return null;
  const out = {};
  for (const k of Object.keys(d)) if (!own(spec, k)) return null;
  for (const k of Object.keys(spec)) {
    const required = spec[k].req, v = d[k];
    if (v === undefined) { if (required) return null; continue; }
    if (!spec[k].ok(v)) return null;
    out[k] = v;
  }
  return out;
}
const DEMAND = { specKey: { req: true, ok: v => str(v, 60) }, quantityMilli: { req: true, ok: posInt }, neededBy: { req: true, ok: dateOk } };
const QUOTE = { amountFenPerTon: { req: true, ok: posInt }, taxFreight: { req: true, ok: v => str(v, 40) }, termsDays: { req: true, ok: v => isInt(v) && v <= 365 },
  deliveryDays: { req: true, ok: v => isInt(v) && v <= 365 }, validUntil: { req: true, ok: dateOk }, source: { req: true, ok: v => str(v, 60) } };
const NONE = {};
// 2026-10-09 22号定稿：业务经理反馈需求可改客户（从本人名下客户里选）；customerRef 只收键，服务端按本人名下计划重算，不信客户端
const DEMAND_S = Object.assign({ customerRef: { ok: v => str(v, 60) && v.charAt(0) !== '#' } }, DEMAND);
// 岗位 → outcome → details 规格（null＝没有字段）。boss 没有：经营结果反馈不代替 tradeDecide
const ENUM = {
  sales: { demand_confirmed: DEMAND_S, no_demand: NONE, price_mismatch: NONE, delivery_mismatch: NONE, unreachable: NONE },
  purchase: { quote_confirmed: QUOTE, supply_unavailable: NONE, terms_changed: NONE, need_clarification: NONE },
  keeper: { stock_verified: NONE, discrepancy: { diffMilli: { req: true, ok: v => Number.isInteger(v) && v !== 0 && Math.abs(v) <= 1e9 } }, materials_pending: NONE },
  guest: { information_provided: NONE, demand_changed: { quantityMilli: { ok: posInt }, neededBy: { ok: dateOk } }, no_need: NONE },
  admin: { diagnosed: NONE, recovered: { evidenceRunId: { req: true, ok: v => typeof v === 'string' && ID_RE.test(v) } }, unresolved: NONE }
};
// 10-09 §三：领导「安排核实」的子任务（verifyKind=stock_fact，库管）——已核对 / 有差异 / 无法核实，说明必填；差异吨数可填可不填（库龄、资料类差异没有吨数）
const VKIND = { stock_fact: { stock_verified: NONE, discrepancy: { diffMilli: { ok: v => Number.isInteger(v) && v !== 0 && Math.abs(v) <= 1e9 } }, unverifiable: NONE } };

// 任务共同前置：本人＋岗位＋范围＋类型＋未结束＋版本＋rev。不存在与不是你的同一个回答
async function loadTask(t, actor, ev, cl, kinds) {
  const task = await store.getDoc(t.trade('ai_trade_tasks'), ev.taskId);
  if (!store.ownerOk(actor, task)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');   // 10-29 用户令：运维可代点业务/采购/库管任务（客户任务不代）；名单与范围按任务绑定人核
  const holder = await store.withOpenid(store.viewAs(actor, task), actor), proxy = holder !== actor;
  const cs = await store.getDoc(t.trade('ai_trade_cases'), task.caseId);
  if (!cs || !store.scopeOk(task, cs, holder)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
  if (kinds.indexOf(task.taskKind) < 0) throw new Rej('TASK_NOT_YOURS', '这条任务不能做这个操作');
  if (store.OPEN_TASK.indexOf(task.state) < 0) throw new Rej('TASK_CLOSED', '这条任务已结束');
  if (cs.state !== 'open') throw new Rej('CASE_NOT_PENDING', '这条建议已经有决定了');
  const keep = { input: ev.__input || null, currentVersion: cs.currentVersion };
  if (ev.version !== undefined && ev.version !== cs.currentVersion) throw new Rej('STALE_ANALYSIS', '数据已更新，请看新版本', keep);
  if (task.version !== cs.currentVersion || (cl.version !== undefined && cl.version !== cs.currentVersion)) throw new Rej('STALE_ANALYSIS', '数据已更新，请看新版本', keep);
  if (ev.expectedRev !== task.rev || cl.rev !== task.rev) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', keep);
  return { task: task, cs: cs, holder: holder, proxy: proxy };
}
// 代点留痕：操作人是运维（actorUserId / actorRole），任务绑定人记 onBehalfOfUserId；任务 userId 不动
const onBehalf = (proxy, actor, task) => (proxy ? { actorRole: actor.role, onBehalfOfUserId: task.userId } : {});

async function feedback(actor, ev) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || !isInt(ev.version) || !isInt(ev.expectedRev) || typeof ev.outcome !== 'string') return rejected('BAD_REQUEST', '参数不完整');
  // 10-09 §三：先只读看一眼是不是安排核实的子任务（选结果表用）；事务里再核一次 verifyKind 没变
  let vk = null, effRole = actor.role;   // effRole＝结果表按谁的岗位选：运维代点时是任务绑定人的岗位
  if (actor.role === 'keeper' || actor.role === 'admin') {
    try {
      const k0 = await store.getDoc(store.trade('ai_trade_tasks'), ev.taskId);
      if (k0 && store.ownerOk(actor, k0)) effRole = store.viewAs(actor, k0).role;
      if (effRole === 'keeper') vk = k0 && store.ownerOk(actor, k0) && typeof k0.verifyKind === 'string' ? k0.verifyKind : null;
    }
    catch (e) { return rejected('READ_FAILED', '读取失败，请稍后再试'); }
  }
  const table = vk ? (own(VKIND, vk) ? VKIND[vk] : {}) : (own(ENUM, effRole) ? ENUM[effRole] : {});
  const spec = own(table, ev.outcome) ? table[ev.outcome] : undefined;
  if (spec === undefined) return rejected('BAD_OUTCOME', '这个结果类型不能选');
  const details = pick(ev.details, spec);
  if (!details) return rejected('INVALID_DETAILS', '填写的内容不完整或不合规');
  if (!reasonOk(ev.reason)) return rejected('INVALID_DETAILS', '填写的内容不完整或不合规');
  if (vk && !str(ev.reason, 200)) return rejected('REASON_REQUIRED', '请填写说明');
  if (details.customerRef !== undefined) {   // 只有业务经理能带（DEMAND_S 只挂在 sales）；必须是本人名下计划里的客户
    // 寄存货计划不算自营客户；按 _id 翻页找到第一张自营计划就停（原来只看前 100 条，寄存货计划多时误拒）
    let n = 0, oid = actor.currentOpenid; if (effRole === 'sales' && actor.role === 'admin') { try { const k1 = await store.getDoc(store.trade('ai_trade_tasks'), ev.taskId); oid = (await store.withOpenid(store.viewAs(actor, k1), actor)).currentOpenid; } catch (e) { oid = ''; } }
    try { for (let after = '', k = 0; k < 50 && !n; k++) { const pg = await store.biz.page('plans', { salesOpenid: oid, companyKey: details.customerRef }, after, 100); n = pg.filter(x => !(x && x.stockOwner)).length; if (pg.length < 100) break; after = pg[pg.length - 1]._id; } } catch (e) { n = 0; }
    if (!(n > 0)) return rejected('INVALID_DETAILS', '填写的内容不完整或不合规');
  }
  const payload = { taskId: ev.taskId, version: ev.version, outcome: ev.outcome, details: details, reason: ev.reason || null };
  return store.runWrite(actor, 'tradeFeedback', ev, {
    payload: payload,
    verify: async () => lockTo(actor, ev, 'tradeFeedback'),
    body: async (t, cl) => {
      ev.__input = payload;
      const { task, cs, holder, proxy } = await loadTask(t, actor, ev, cl, FB_KINDS);
      if (holder.role !== effRole) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', { input: payload });   // 选表时的岗位和事务里任务的岗位对不上
      if ((typeof task.verifyKind === 'string' ? task.verifyKind : null) !== vk) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', { input: payload });
      if (ev.outcome === 'demand_confirmed' && details.specKey !== cs.specKey) throw new Rej('INVALID_DETAILS', '填写的内容不完整或不合规');   // 2026-10-04 待办 T07：需求的规格只能是本任务的规格，不能拿任意规格写自己名下的需求
      if (ev.outcome === 'recovered') {   // 返修七：不能手工声称恢复——必须核到真实运行记录，且那次运行有完成时间
        const rid = details.evidenceRunId, run = RUN_IDS.indexOf(rid) >= 0 ? await store.getDoc(t.trade('ai_trade_runs'), rid) : null;
        if (!run || !(Date.parse(run.lastCompletedAt) > Date.parse(task.createdAt))) throw new Rej('EVIDENCE_NOT_FOUND', '没有找到对应的运行记录');   // 运行须晚于任务创建
        if (!Array.isArray(run.errorCodes) || run.errorCodes.length) throw new Rej('EVIDENCE_NOT_FOUND', '没有找到对应的运行记录');   // 带错误码的运行不算恢复
      }
      const now = store.iso();
      await t.trade('ai_trade_feedback').add({ data: Object.assign({ _id: ids.sha('feedback', ev.taskId, task.rev), caseId: task.caseId, taskId: ev.taskId, version: cs.currentVersion,
        actorUserId: actor.userId, actorRole: actor.role, onBehalfOfUserId: proxy ? task.userId : null, action: 'tradeFeedback', structuredResult: { outcome: ev.outcome, details: details }, decision: null, reason: ev.reason || null, createdAt: now },
        vk ? { verifyKind: vk, round: task.round, slotId: task.slotId, parentTaskId: task.parentTaskId || null,   // 只记事实＋来源引用与版本，不改业务账、不采纳建议
          sourceRef: { primaryBusinessRef: cs.primaryBusinessRef || null, versionId: ids.versionId(task.caseId, cs.currentVersion), version: cs.currentVersion } } : {}) });
      await t.trade('ai_trade_tasks').doc(ev.taskId).update({ data: store.whole({ state: 'done', rev: task.rev + 1, result: { outcome: ev.outcome }, updatedAt: now }) });
      if (ev.outcome === 'demand_confirmed') await t.trade('ai_trade_demand').doc(ids.sha('demand', holder.userId, ev.taskId, details.specKey, details.neededBy)).set({ data: Object.assign({ caseId: task.caseId, taskId: ev.taskId, userId: holder.userId, role: holder.role, status: 'confirmed', rev: 1, createdAt: now, updatedAt: now }, onBehalf(proxy, actor, task), details) });
      if (ev.outcome === 'quote_confirmed') await t.trade('ai_trade_quotes').doc(ids.sha('quote', holder.userId, ev.taskId, task.rev)).set({ data: Object.assign({ caseId: task.caseId, taskId: ev.taskId, userId: holder.userId, status: 'confirmed', rev: 1, createdAt: now, updatedAt: now }, onBehalf(proxy, actor, task), details) });
      return { data: { taskId: ev.taskId, state: 'done', outcome: ev.outcome, caseId: task.caseId, caseState: cs.state },   // 反馈完成 ≠ 经营完成：案例仍待领导决定
        audit: { objectRef: ev.taskId, beforeRev: task.rev, afterRev: task.rev + 1, factHash: cs.materialHash } };
    }
  });
}

// 关联原单：服务端读原单核归属；原单不存在与不是你的同一个回答；同目标重复关联幂等（不建第二条）
const LINK_COLL = { plan: 'plans', order: 'orders' };
async function linkBusiness(actor, ev) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || !isInt(ev.expectedRev) || !own(LINK_COLL, ev.kind) || typeof ev.businessId !== 'string' || !ID_RE.test(ev.businessId)) return rejected('BAD_REQUEST', '参数不完整');
  if (ev.requestRef !== undefined && !(typeof ev.requestRef === 'string' && ID_RE.test(ev.requestRef))) return rejected('BAD_REQUEST', '参数不完整');
  if (actor.role !== 'sales' && actor.role !== 'guest' && actor.role !== 'admin') return rejected('FORBIDDEN', '无权关联');   // 10-29 用户令：运维全部功能可用（单据归属核对照旧）
  const payload = { taskId: ev.taskId, kind: ev.kind, businessId: ev.businessId, requestRef: ev.requestRef || null };
  return store.runWrite(actor, 'tradeLinkBusiness', ev, {
    payload: payload,
    verify: async () => lockTo(actor, ev, 'tradeLinkBusiness'),
    body: async (t, cl) => {
      const { task, cs, holder, proxy } = await loadTask(t, actor, ev, cl, ['verify']);
      const doc = await store.biz.findOne(LINK_COLL[ev.kind], { _id: ev.businessId });
      const me = await store.biz.findOne('users', { _id: holder.userId });   // 单据归属按任务绑定人核
      const mine = !!doc && !!me && (holder.role === 'guest' ? (!!holder.companyKey && doc.companyKey === holder.companyKey) : (!!me._openid && doc.salesOpenid === me._openid));
      // 2026-10-30 用户令（问200-10）：寄存单（stockOwner 属 CONSIGN_UNITS）允许「本人」关联——任务绑定人是业务经理、单据是他本人的、且他就在这家货主单位；客户、外部货主、别家单位的寄存单照旧不认
      const consignOk = !!doc && !!doc.stockOwner && holder.role === 'sales' && holder.role !== 'guest' && require('./runtime/orgunits.js').isConsignUnit(doc.stockOwner) && !!me && (String(me.orgUnit || '') === String(doc.stockOwner) || (String(me.orgUnit || '') === '贸易分公司' && String(doc.stockOwner) === '物资贸易总部'));   // 问1025（同 api 问1004-46／问1011）：贸易分公司的业务经理关联本部名下自己的单；集采不放
      if (!mine || (doc.stockOwner && !consignOk)) throw new Rej('BUSINESS_NOT_YOURS', '没有找到可以关联的单据');
      const refs = Array.isArray(task.linkedBusinessRefs) ? task.linkedBusinessRefs : [];
      const now = store.iso();
      if (refs.some(r => r && r.kind === ev.kind && r.id === ev.businessId)) return { data: { taskId: ev.taskId, kind: ev.kind, businessId: ev.businessId, linked: true, already: true },
        audit: { objectRef: ev.taskId, beforeRev: task.rev, afterRev: task.rev, factHash: cs.materialHash } };
      await t.trade('ai_trade_tasks').doc(ev.taskId).update({ data: { linkedBusinessRefs: refs.concat([{ kind: ev.kind, id: ev.businessId, at: now }]), rev: task.rev + 1, updatedAt: now } });
      return { data: { taskId: ev.taskId, kind: ev.kind, businessId: ev.businessId, linked: true, already: false },
        audit: { objectRef: ev.taskId, beforeRev: task.rev, afterRev: task.rev + 1, factHash: cs.materialHash } };
    }
  });
}

// 保存需求 / 报价：服务端按确定性编号去重（同人同任务同条件只一条）；不改任务状态，完成仍走 tradeFeedback
async function saveRecord(actor, ev, cfg) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || !isInt(ev.expectedRev)) return rejected('BAD_REQUEST', '参数不完整');
  if (ev[cfg.idField] !== undefined && !(typeof ev[cfg.idField] === 'string' && ID_RE.test(ev[cfg.idField]))) return rejected('BAD_REQUEST', '参数不完整');
  if (cfg.roles.indexOf(actor.role) < 0) return rejected('FORBIDDEN', '无权保存');
  const details = pick(ev.details, cfg.spec);
  if (!details) return rejected('INVALID_DETAILS', '填写的内容不完整或不合规');
  const payload = { taskId: ev.taskId, id: ev[cfg.idField] || null, details: details };
  return store.runWrite(actor, cfg.action, ev, {
    payload: payload,
    verify: async () => lockTo(actor, ev, cfg.action),
    body: async (t, cl) => {
      ev.__input = payload;
      const { task, cs, holder, proxy } = await loadTask(t, actor, ev, cl, [cfg.kind]);   // 返修七：需求只认核实类任务、报价只认询价类任务
      if (proxy && cfg.roles.indexOf(holder.role) < 0) throw new Rej('TASK_NOT_YOURS', '这条任务不能做这个操作');   // 代点时按任务绑定人的岗位核（库管核实任务不能被代存成需求）
      if (cfg.spec === DEMAND && details.specKey !== cs.specKey) throw new Rej('INVALID_DETAILS', '填写的内容不完整或不合规');   // 同上：保存需求也只认本任务规格
      const C = t.trade(cfg.coll), now = store.iso();
      const id = ev[cfg.idField] || cfg.mkId(holder, ev, details);
      const old = await store.getDoc(C, id);
      if (ev[cfg.idField] && !old) throw new Rej('RECORD_NOT_FOUND', '没有找到这条记录');
      if (old && (old.userId !== holder.userId || old.caseId !== task.caseId)) throw new Rej('RECORD_NOT_FOUND', '没有找到这条记录');
      const doc = Object.assign({}, details, onBehalf(proxy, actor, task), { caseId: task.caseId, taskId: ev.taskId, userId: holder.userId, role: holder.role, status: 'saved', rev: old ? old.rev + 1 : 1, createdAt: old ? old.createdAt : now, updatedAt: now });
      await C.doc(id).set({ data: doc });
      // 任务 rev 随保存递增：令牌与 bizKey 绑任务 rev，改写（第二次保存）必须换新令牌，否则同 bizKey 异载荷会被当成冲突
      await t.trade('ai_trade_tasks').doc(ev.taskId).update({ data: { rev: task.rev + 1, updatedAt: now } });
      return { data: { taskId: ev.taskId, id: id, rev: doc.rev, created: !old, taskRev: task.rev + 1 }, audit: { objectRef: id, beforeRev: old ? old.rev : 0, afterRev: doc.rev, factHash: cs.materialHash } };
    }
  });
}
const saveDemand = (actor, ev) => saveRecord(actor, ev, { action: 'tradeSaveDemand', coll: 'ai_trade_demand', idField: 'demandId', kind: 'verify', roles: ['sales', 'guest', 'admin'], spec: DEMAND,
  mkId: (a, e, d) => ids.sha('demand', a.userId, e.taskId, d.specKey, d.neededBy) });
const saveQuote = (actor, ev) => saveRecord(actor, ev, { action: 'tradeSaveQuote', coll: 'ai_trade_quotes', idField: 'quoteId', kind: 'quote', roles: ['purchase', 'admin'], spec: QUOTE,
  mkId: (a, e) => ids.sha('quote', a.userId, e.taskId, 'saved') });

// 技术设置（admin）：只开放运行参数；经营政策（阈值、预算、岗位开关、责任人、政策版本/批准人）本期一律拒，不认前端 approvedBy
const TECH = { scanIntervalMinutes: v => Number.isInteger(v) && v >= 5 && v <= 1440, sourceMaxRows: v => Number.isInteger(v) && v >= 1 && v <= 20000, executionMode: v => v === 'rules_only' || v === 'model_assist' };
async function saveConfig(actor, ev) {
  ev = ev || {};
  if (actor.role !== 'admin') return rejected('FORBIDDEN', '无权设置');
  if (!isInt(ev.expectedRev) || !ev.patch || typeof ev.patch !== 'object' || Array.isArray(ev.patch) || !Object.keys(ev.patch).length) return rejected('BAD_REQUEST', '参数不完整');
  const keys = Object.keys(ev.patch);
  if (keys.some(k => !own(TECH, k))) return rejected('POLICY_NOT_ALLOWED', '经营政策需要已确认的政策凭据，不能在这里修改');
  if (keys.some(k => !TECH[k](ev.patch[k]))) return rejected('INVALID_DETAILS', '填写的内容不完整或不合规');
  const payload = { patch: ev.patch };
  return store.runWrite(actor, 'tradeSaveConfig', ev, {
    payload: payload,
    verify: async () => {
      const c = token.verify(actor, ev.actionToken, 'tradeSaveConfig');
      if (c.targetKind !== 'config' || c.targetId !== 'CONFIG') throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
      return c;
    },
    body: async (t, cl) => {
      const K = t.trade('ai_trade_config');
      const cur = await store.getDoc(K, 'CONFIG');
      if (!cur) throw new Rej('TRADE_CONFIG_MISSING', '配置不存在');
      if (ev.expectedRev !== cur.rev || cl.rev !== cur.rev) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', { input: payload });
      const next = Object.assign({}, cur, ev.patch, { rev: cur.rev + 1, updatedAt: store.iso() });
      delete next._id;
      if (!cfgMod.validate(next)) throw new Rej('INVALID_DETAILS', '填写的内容不完整或不合规');
      await K.doc('CONFIG').set({ data: next });
      return { data: { rev: next.rev, patch: ev.patch }, audit: { objectRef: 'CONFIG', beforeRev: cur.rev, afterRev: next.rev } };
    }
  });
}
module.exports = { feedback: feedback, linkBusiness: linkBusiness, saveDemand: saveDemand, saveQuote: saveQuote, saveConfig: saveConfig, ENUM: ENUM, VKIND: VKIND };
