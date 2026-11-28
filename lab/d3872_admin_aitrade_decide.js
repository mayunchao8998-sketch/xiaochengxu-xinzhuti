// d3872 · 问163-2 运维可替公司领导点智能体建议的决策按钮
// 口径（10-29 用户令「运维全部功能可用」）：运维（admin）可代点公司领导的决策任务，以及业务经理/采购/库管各岗任务的反馈、保存需求、保存报价、关联原单，
// 还有安排核实、转交；写入另记操作人 actorUserId/actorRole＝运维、onBehalfOfUserId＝任务绑定人，任务原 userId 不改；
// 非运维他人仍是「没有找到这条任务」；客户（外部货主本人的陈述与决定）的任务运维不代；状态机、版本、rev、未结束、决策人名单等其余前置照旧。
// 每项带反证：把实现拷到临时目录、撤掉放开那一行，子进程只跑该项，必须变红。
// 用法：node lab/d3872_admin_aitrade_decide.js              （全跑＋反证）
//       node lab/d3872_admin_aitrade_decide.js --only A1     （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const STORE = 'cloudfunctions/aitrade/store.js', FBJS = 'cloudfunctions/aitrade/feedback.js', VJS = 'cloudfunctions/aitrade/verify.js';
const GONE = '没有找到这条任务';

const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }] }, over || {});
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');
async function seed(resp) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.tradeOn({ responsibility: Object.assign({ companyDeciders: ['U-B0', 'U-B1'] }, resp || {}) });
  F.singleKeeper();
  await M('store.js').upsertCase(cand(), { cfg: cfg(), users: F.S.users });
}
const cs0 = () => F.S.ai_trade_cases[0];
const tasks = () => (F.S.ai_trade_tasks || []).filter(t => !t.docKind);
const dTask = uid => tasks().find(t => t.taskKind === 'decide' && t.userId === 'U-' + uid);
const send = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
const tokenFor = async (uid, t) => M('token.js').issue(await actorOf(uid), { action: 'tradeDecide', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion, generation: t.generation || 0 });
async function decide(uid, t, rid, over) {
  const k = await tokenFor(uid, t);
  return send(uid, Object.assign({ action: 'tradeDecide', taskId: t._id, version: cs0().currentVersion, expectedRev: t.rev, expectedCaseRev: cs0().rev, decision: 'approve', scenarioId: 'sell_now', reason: '先卖',
    reqId: rid, actionToken: k.actionToken, bizKey: k.bizKey }, over || {}));
}

T('A1', '运维代点成功：详情按公司领导视角出按钮；记操作人；任务原 userId 不改', async ck => {
  await seed(); const t = dTask('B0'), rev0 = t.rev;
  const d = await send('A1', { action: 'tradeDetail', taskId: t._id });
  ck(d.ok && d.data.role === 'boss' && d.data.viewRole === 'boss' && d.data.scenarios.length > 0, '运维打开别人的决策任务：页面按任务原岗位（boss）出方案：' + (d.code || (d.data && d.data.role)));
  const tk = d.ok && (d.data.allowedActions || []).find(a => a.action === 'tradeDecide');
  ck(!!tk, '详情给了运维一枚 tradeDecide 令牌');
  ck(d.ok && !(d.data.allowedActions || []).some(a => a.action === 'tradeMarkRead'), '运维代看不发已读令牌（不替领导标已读）');
  const r = await decide('A1', t, 'a1-req-0001');
  ck(r.ok && r.data && r.data.decision === 'approve', '运维代点批准成功：' + (r.code || ''));
  const t2 = F.S.ai_trade_tasks.find(x => x._id === t._id);
  ck(t2.userId === 'U-B0' && t2.role === 'boss' && t2.state === 'decided' && t2.rev === rev0 + 1, '任务 userId 仍是 U-B0、状态 decided、rev+1');
  ck(cs0().state === 'approved', '案例进入 approved');
  const fb = F.S.ai_trade_feedback.find(x => x.taskId === t._id && x.action === 'tradeDecide');
  ck(fb && fb.actorUserId === 'U-A1' && fb.actorRole === 'admin' && fb.onBehalfOfUserId === 'U-B0', '决策记录：actorUserId=运维、actorRole=admin、onBehalfOfUserId=任务绑定人');
  ck(cs0().decision && cs0().decision.actorUserId === 'U-A1' && cs0().decision.actorRole === 'admin' && cs0().decision.onBehalfOfUserId === 'U-B0', '案例决定里同样记操作人');
  const au = F.S.ai_trade_audit.find(x => x.action === 'tradeDecide');
  ck(au && au.actorUserId === 'U-A1' && au.actorRole === 'admin', '审计记运维为操作人');
  const o = dTask('B1');
  ck(o && o.state === 'superseded', '同案例另一位决策人的任务照旧被置为已被取代');
}, [STORE, "if (!actor || actor.role !== 'admin' || !task", "if (true || !actor || actor.role !== 'admin' || !task"]);

T('A2', '运维在现有入口（列表）看得到领导的决策任务；未读数不计入', async ck => {
  await seed(); const t = dTask('B0');
  const l = await send('A1', { action: 'tradeList', tab: 'mine' });
  const it = l.ok && l.data.items.find(x => x.taskId === t._id);
  ck(l.ok && !!it && it.row && it.row.title, '运维列表「待办」里有领导的决策任务且行内有标题：' + (l.code || ''));
  ck(l.ok && l.data.counts.unread === 0, '运维未读数不含领导的任务');
  const lb = await send('B0', { action: 'tradeList', tab: 'mine' });
  ck(lb.ok && lb.data.items.length === 1 && lb.data.counts.unread === 1, '领导本人列表照旧（1 条、未读 1）');
}, ['cloudfunctions/aitrade/inbox.js', "if (actor.role !== 'admin' || ownOnly) return own;", "if (true) return own;"]);

T('B1', '非运维他人仍被拒（同一句），业务经理本人照旧', async ck => {
  await seed(); const t = dTask('B0');
  const r = await decide('B1', t, 'b1-req-0001');
  ck(!r.ok && r.msg === GONE, '另一位公司领导点别人的任务：' + (r.msg || r.code));
  const r3 = await decide('B3', t, 'b1-req-0003');
  ck(!r3.ok && r3.msg === GONE, '分公司领导点别人的任务：' + (r3.msg || r3.code));
  const d1 = await send('B1', { action: 'tradeDetail', taskId: t._id });
  ck(!d1.ok && d1.msg === GONE, '另一位公司领导看别人任务详情同一句');
  const rs = await send('S1', { action: 'tradeDecide', taskId: t._id, decision: 'reject', version: 1, expectedRev: t.rev, expectedCaseRev: cs0().rev, reason: 'x', reqId: 'b1-req-0004', actionToken: 'x', bizKey: 'x' });
  ck(!rs.ok, '业务经理调决策动作仍被拒：' + (rs.code || ''));
  ck(cs0().state === 'open' && dTask('B0').state !== 'decided', '以上都没写入');
  const own = await decide('B0', t, 'b1-req-0005');
  ck(own.ok && own.data.decision === 'approve', '领导本人照旧能点');
  const fb = F.S.ai_trade_feedback.find(x => x.taskId === t._id && x.action === 'tradeDecide');
  ck(fb && fb.actorUserId === 'U-B0' && fb.actorRole === 'boss' && fb.onBehalfOfUserId === null, '本人决策记录：操作人=本人、无代点标记');
}, [STORE, "if (!actor || actor.role !== 'admin' || !task", "if (!actor || actor.role === 'zzz' || !task"]);

T('C1', '运维代点的边界：不是决策人名单里的绑定人、非公司领导任务、非决策类任务都仍拒；其余前置照旧', async ck => {
  await seed({ companyDeciders: ['U-B0', 'U-B1'] }); const t = dTask('B0');
  cfg().responsibility = Object.assign({}, cfg().responsibility, { companyDeciders: ['U-B1'] });
  const r = await decide('A1', t, 'c1-req-0001');
  ck(!r.ok && r.code === 'TASK_NOT_YOURS', '绑定人已不在决策人名单：运维也不能代点：' + (r.code || ''));
  cfg().responsibility = Object.assign({}, cfg().responsibility, { companyDeciders: ['U-B0', 'U-B1'] });
  const k = await tokenFor('A1', t);
  const stale = await send('A1', { action: 'tradeDecide', taskId: t._id, version: cs0().currentVersion, expectedRev: t.rev + 5, expectedCaseRev: cs0().rev, decision: 'approve', scenarioId: 'sell_now', reason: '先卖', reqId: 'c1-req-0002', actionToken: k.actionToken, bizKey: k.bizKey });
  ck(!stale.ok && /REV_CONFLICT|TOKEN/.test(stale.code), 'rev 对不上仍拒：' + (stale.code || ''));
  const real = await decide('A1', t, 'c1-req-0003');
  ck(real.ok, '名单恢复后运维能点');
  const t3 = F.S.ai_trade_tasks.find(x => x._id === t._id);
  const dd = await send('A1', { action: 'tradeDetail', taskId: t._id });
  ck(dd.ok && !(dd.data.allowedActions || []).some(a => a.action === 'tradeDecide'), '已决定的任务详情不再给运维决策令牌');
  const again = await decide('A1', t3, 'c1-req-0004');
  ck((!again.ok || again.again === true) && F.S.ai_trade_feedback.filter(x => x.taskId === t._id && x.action === 'tradeDecide').length === 1 && F.S.ai_trade_tasks.find(x => x._id === t._id).rev === t3.rev, '已决定的任务运维再点：要么拒、要么同请求回放，不产生第二条决定：' + (again.code || (again.again ? '回放' : '')));
  const st = M('store.js');
  ck(st.proxyOk({ role: 'admin' }, { userId: 'U-B0', role: 'boss', taskKind: 'verify', recipientScope: 'role:boss' }) && st.proxyOk({ role: 'admin' }, { userId: 'U-B3', role: 'boss', taskKind: 'verify', recipientScope: 'unit:集采分公司' }) && !st.proxyOk({ role: 'boss' }, { userId: 'U-B3', role: 'boss', taskKind: 'verify', recipientScope: 'unit:集采分公司' }) && !st.proxyOk({ role: 'admin' }, { userId: 'U-B3', role: 'boss', taskKind: 'verify', recipientScope: 'revoked' }) && st.proxyOk({ role: 'admin' }, { role: 'guest', taskKind: 'verify', recipientScope: 'co:co-g1', userId: 'U-G1a' }) && !st.proxyOk({ role: 'boss' }, { userId: 'U-B0', role: 'boss', taskKind: 'decide', recipientScope: 'role:boss' }), '问353：运维代点不限岗位（公司领导任何任务、单位领导、客户 co: 范围都放行）；非运维不放、已转出不放；非运维不开');
}, [STORE, "task.recipientScope !== 'revoked';", "task.recipientScope !== 'revoked' && task.recipientScope.indexOf('co:') !== 0;"]);

T('U1', '运维读单位领导（分公司）的任务：放行；公司领导、业务、采购、库管等非运维他人仍拒；已转出不开；列表里运维看得到', async ck => {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.tradeOn({ responsibility: { companyDeciders: ['U-B0', 'U-B1'] } });
  F.singleKeeper();
  await M('store.js').upsertCase(cand({ scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] }), { cfg: cfg(), users: F.S.users });
  const u = tasks().find(x => x.userId === 'U-B3');
  ck(!!u && u.recipientScope === 'unit:集采分公司', '种子里有单位领导的任务');
  const a = await send('A1', { action: 'tradeDetail', taskId: u._id });
  ck(a.ok && a.data.role === 'boss', '运维打开单位领导的任务：按原岗位 boss 出：' + (a.code || ''));
  const own = await send('B3', { action: 'tradeDetail', taskId: u._id });
  ck(own.ok, '单位领导本人照旧能看');
  for (const uid of ['B0', 'B1', 'S1', 'P1', 'K1']) {
    const d = await send(uid, { action: 'tradeDetail', taskId: u._id });
    ck(!d.ok && d.msg === GONE, uid + ' 看别人的单位领导任务：同一句');
  }
  const l = await send('A1', { action: 'tradeList', tab: 'mine' });
  ck(l.ok && (l.data.items || []).some(x => x.taskId === u._id), '运维的列表里看得到单位领导的任务');
  const lb = await send('B0', { action: 'tradeList', tab: 'mine' });
  ck(lb.ok && !(lb.data.items || []).some(x => x.taskId === u._id), '公司领导的列表里没有单位领导的任务');
  const mv = F.S.ai_trade_tasks.find(x => x._id === u._id); mv.recipientScope = 'revoked';
  const rv = await send('A1', { action: 'tradeDetail', taskId: u._id });
  ck(!rv.ok && rv.msg === GONE, '已转出（revoked）的任务运维也不开：' + (rv.code || ''));
}, [STORE, "task.recipientScope !== 'revoked';", "task.recipientScope !== 'revoked' && task.recipientScope.indexOf('unit:') !== 0;"]);


// ---- 以下：运维代点业务经理/采购/库管各岗任务，及安排核实、转交 ----
const SEED2 = [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }];
async function seed2(over, resp) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.tradeOn({ responsibility: Object.assign({ companyDeciders: ['U-B0', 'U-B1'], keeperOwners: ['U-K1'] }, resp || {}) });
  F.singleKeeper();
  await M('store.js').upsertCase(cand(Object.assign({ needs: SEED2 }, over || {})), { cfg: cfg(), users: F.S.users });
  F.S.plans = [{ _id: 'PL1', salesOpenid: 'oT-S1', companyKey: 'co-x', rows: [] }, { _id: 'PL2', salesOpenid: 'oT-S2', companyKey: 'co-x', rows: [] }];
}
const byKind = (kind, uid) => tasks().find(t => t.taskKind === kind && (!uid || t.userId === uid) && !t.docKind && !t.verifyKind);
const live = id => F.S.ai_trade_tasks.find(t => t._id === id);
const tokD = (d, a) => d && (d.allowedActions || []).find(x => x.action === a);
let rseq = 0;
// 端到端：先按页面取详情（同一份令牌），再发动作
async function act(uid, taskId, action, over) {
  const d = await send(uid, { action: 'tradeDetail', taskId: taskId });
  if (!d.ok) return { ok: false, code: d.code, msg: d.msg, noDetail: true };
  const k = tokD(d.data, action);
  if (!k) return { ok: false, code: 'NO_TOKEN', msg: '详情没给这个令牌', detail: d.data };
  return send(uid, Object.assign({ action: action, taskId: taskId, version: d.data.version, expectedRev: d.data.rev, expectedCaseRev: d.data.caseRev, reqId: 'd3872-r' + (++rseq) + '-0001', actionToken: k.actionToken, bizKey: k.bizKey }, over || {}));
}
const DEM = { specKey: 'HRB400E|16|12', quantityMilli: 5000, neededBy: '2026-10-20' };
const QUO = { amountFenPerTon: 380000, taxFreight: '含税含运', termsDays: 30, deliveryDays: 5, validUntil: '2026-10-30', source: '电话询价' };
const fbOf = (taskId, action) => F.S.ai_trade_feedback.filter(x => x.taskId === taskId && x.action === action);
const PROXY_SALES = [STORE, "task.recipientScope !== 'revoked';", "task.recipientScope !== 'revoked' && task.role === 'boss';"];

T('E1', '运维代点业务经理的任务：详情按业务岗出、保存需求、关联原单、反馈都成功；记录归绑定人、另记操作人', async ck => {
  await seed2(); let t0 = byKind('verify', 'U-S1');
  const l2 = await act('A1', t0._id, 'tradeLinkBusiness', { kind: 'plan', businessId: 'PL2' });
  ck(!l2.ok && l2.code === 'BUSINESS_NOT_YOURS', '别的业务经理的计划 PL2 关联不了（单据归属按绑定人核）：' + (l2.code || ''));
  await seed2(); t0 = byKind('verify', 'U-S1');
  const d = await send('A1', { action: 'tradeDetail', taskId: t0._id });
  ck(d.ok && d.data.role === 'sales' && tokD(d.data, 'tradeFeedback') && tokD(d.data, 'tradeSaveDemand') && tokD(d.data, 'tradeLinkBusiness') && !tokD(d.data, 'tradeDecide'), '运维打开业务经理的核实任务：按业务岗出，给反馈/保存需求/关联原单令牌：' + (d.code || (d.data && d.data.role)));
  const fb0 = tokD(d.data, 'tradeFeedback');
  ck(fb0 && fb0.outcomes && fb0.outcomes.indexOf('demand_confirmed') >= 0 && fb0.outcomes.indexOf('diagnosed') < 0, '反馈可选结果是业务岗的，不是运维的');
  ck(d.ok && d.data.form && d.data.form.specKey === 'HRB400E|16|12', '需求表单规格键照出');
  const s1 = await act('A1', t0._id, 'tradeSaveDemand', { details: DEM });
  ck(s1.ok, '代存需求成功：' + (s1.code || ''));
  const dm = F.S.ai_trade_demand[0];
  ck(dm && dm.userId === 'U-S1' && dm.role === 'sales' && dm.actorRole === 'admin' && dm.onBehalfOfUserId === 'U-S1', '需求记录归 U-S1，另记 actorRole=admin、onBehalfOfUserId=U-S1');
  const l1 = await act('A1', t0._id, 'tradeLinkBusiness', { kind: 'plan', businessId: 'PL1' });
  ck(l1.ok && live(t0._id).linkedBusinessRefs.length === 1, '代关联 U-S1 名下计划 PL1 成功：' + (l1.code || ''));
  const f = await act('A1', t0._id, 'tradeFeedback', { outcome: 'demand_confirmed', details: Object.assign({ customerRef: 'co-x' }, DEM), reason: '' });
  ck(f.ok && f.data.state === 'done', '代反馈「需求确认」（带客户键）成功：' + (f.code || ''));
  const t2 = live(t0._id);
  ck(t2.userId === 'U-S1' && t2.role === 'sales' && t2.state === 'done', '任务 userId/role 不变、已完成');
  const fr = fbOf(t0._id, 'tradeFeedback')[0];
  ck(fr && fr.actorUserId === 'U-A1' && fr.actorRole === 'admin' && fr.onBehalfOfUserId === 'U-S1', '反馈记录：actorUserId=运维、actorRole=admin、onBehalfOfUserId=U-S1');
  const au = F.S.ai_trade_audit.filter(x => x.action === 'tradeFeedback')[0];
  ck(au && au.actorUserId === 'U-A1' && au.actorRole === 'admin', '审计记运维');
  ck(cs0().state === 'open', '反馈≠决定：案例仍待领导决定');
}, PROXY_SALES);

T('E2', '运维代点采购的询价任务：保存报价、反馈成功；采购本人流程照旧', async ck => {
  await seed2(); const t0 = byKind('quote', 'U-P1');
  const s1 = await act('A1', t0._id, 'tradeSaveQuote', { details: QUO });
  ck(s1.ok, '代存报价成功：' + (s1.code || ''));
  const q = F.S.ai_trade_quotes[0];
  ck(q && q.userId === 'U-P1' && q.actorRole === 'admin' && q.onBehalfOfUserId === 'U-P1', '报价记录归 U-P1，另记操作人标记');
  const f = await act('A1', t0._id, 'tradeFeedback', { outcome: 'supply_unavailable', details: {}, reason: '' });
  ck(f.ok && live(t0._id).state === 'done' && live(t0._id).userId === 'U-P1', '代反馈「无货」成功，任务 userId 不变：' + (f.code || ''));
  const fr = fbOf(t0._id, 'tradeFeedback')[0];
  ck(fr && fr.actorUserId === 'U-A1' && fr.onBehalfOfUserId === 'U-P1', '反馈记录记操作人与绑定人');
  const dn = await act('A1', byKind('verify', 'U-S1')._id, 'tradeSaveQuote', { details: QUO });
  ck(!dn.ok, '业务经理的核实任务上存报价仍拒（任务类型不符）：' + (dn.code || ''));
  await seed2(); const t1 = byKind('quote', 'U-P1');
  const own = await act('P1', t1._id, 'tradeFeedback', { outcome: 'supply_unavailable', details: {}, reason: '' });
  const fr1 = fbOf(t1._id, 'tradeFeedback')[0];
  ck(own.ok && fr1 && fr1.actorUserId === 'U-P1' && fr1.onBehalfOfUserId === null, '采购本人反馈照旧、无代点标记');
}, PROXY_SALES);

T('E3', '运维代点库管的核实任务：反馈「已核对」成功；库管本人照旧', async ck => {
  await seed2(); const t0 = byKind('verify', 'U-K1');
  const d = await send('A1', { action: 'tradeDetail', taskId: t0._id });
  const fb0 = d.ok && tokD(d.data, 'tradeFeedback');
  ck(d.ok && d.data.role === 'keeper' && fb0 && fb0.outcomes.indexOf('stock_verified') >= 0, '详情按库管岗出，结果选项是库管的：' + (d.code || ''));
  const f = await act('A1', t0._id, 'tradeFeedback', { outcome: 'stock_verified', details: {}, reason: '' });
  const fr = fbOf(t0._id, 'tradeFeedback')[0];
  ck(f.ok && live(t0._id).state === 'done' && live(t0._id).userId === 'U-K1' && fr && fr.actorUserId === 'U-A1' && fr.onBehalfOfUserId === 'U-K1', '代反馈成功、任务 userId 不变、记操作人：' + (f.code || ''));
  await seed2(); const t1 = byKind('verify', 'U-K1');
  const own = await act('K1', t1._id, 'tradeFeedback', { outcome: 'stock_verified', details: {}, reason: '' });
  const fr1 = fbOf(t1._id, 'tradeFeedback')[0];
  ck(own.ok && fr1 && fr1.actorUserId === 'U-K1' && fr1.onBehalfOfUserId === null, '库管本人照旧、无代点标记');
}, PROXY_SALES);

T('E4', '运维代领导「安排核实」，再代库管填核实结果（子任务）；非运维他人仍拒', async ck => {
  await seed2(); const t = dTask('B0');
  const dB = await send('B1', { action: 'tradeDetail', taskId: t._id });
  ck(!dB.ok && dB.msg === GONE, '另一位公司领导看不到 B0 的任务详情');
  const d = await send('A1', { action: 'tradeDetail', taskId: t._id });
  const tg = d.ok && d.data.verify && (d.data.verify.targets || [])[0];
  ck(!!tg && !!tokD(d.data, 'tradeVerifyOpen'), '运维在领导任务详情里拿到「安排核实」令牌和候选库管：' + (d.code || ''));
  const o = await act('A1', t._id, 'tradeVerifyOpen', { targetUserId: tg && tg.id, targetKey: tg && tg.tk, note: '请核对 16 规格库存和库龄' });
  ck(o.ok && o.data && o.data.existing === false, '运维代发起成功：' + (o.code || ''));
  const sub = tasks().find(x => x.taskKind === 'verify' && x.verifyKind === 'stock_fact');
  ck(sub && sub.userId === 'U-K1' && sub.openedBy === 'U-A1' && sub.openedByRole === 'admin' && sub.onBehalfOfUserId === 'U-B0', '子任务给库管 K1；记 openedBy=运维、onBehalfOfUserId=U-B0');
  ck(dTask('B0').state === 'open' && dTask('B0').userId === 'U-B0', '原决定任务不动');
  const u1 = await act('B1', t._id, 'tradeVerifyOpen', {});
  ck(!u1.ok && u1.msg === GONE, '另一位公司领导发起安排核实：仍是没有找到这条任务');
  const fk = await act('A1', sub._id, 'tradeFeedback', { outcome: 'unverifiable', details: {}, reason: '库房盘点中' });
  const fr = fbOf(sub._id, 'tradeFeedback')[0];
  ck(fk.ok && live(sub._id).state === 'done' && fr && fr.actorUserId === 'U-A1' && fr.onBehalfOfUserId === 'U-K1' && fr.verifyKind === 'stock_fact', '运维代库管填核实结果成功（核实子任务选表）：' + (fk.code || ''));
}, [VJS, '|| !store.ownerOk(actor, task)) return false;', '|| task.userId !== actor.userId) return false;']);

T('E5', '转交（tradeAssign）：运维可转他人任务；非决策人的领导、业务经理仍拒', async ck => {
  await seed2(null, { companyDeciders: ['U-B0'] }); const t = dTask('B0');
  cfg().responsibility = Object.assign({}, cfg().responsibility, { companyDeciders: ['U-B0', 'U-B1'] });
  const a = await tokenFor2('A1', 'tradeAssign', t);
  const r = await send('A1', { action: 'tradeAssign', taskId: t._id, targetUserId: 'U-B1', expectedRev: t.rev, reason: '运维替转', reqId: 'd3872-as-0001', actionToken: a.actionToken, bizKey: a.bizKey });
  ck(r.ok, '运维转交公司领导任务成功：' + (r.code || '') + (r.msg || ''));
  ck(live(t._id).state === 'transferred' && tasks().some(x => x.userId === 'U-B1' && x.taskKind === 'decide'), '原任务已转出、B1 收到新任务');
  const b = await tokenFor2('B2', 'tradeAssign', dTask('B1'));
  const rb = await send('B2', { action: 'tradeAssign', taskId: dTask('B1')._id, targetUserId: 'U-B0', expectedRev: dTask('B1').rev, reason: 'x', reqId: 'd3872-as-0002', actionToken: b.actionToken, bizKey: b.bizKey });
  ck(!rb.ok && rb.code === 'FORBIDDEN', '不在决策人名单里的领导 B2 转交仍拒：' + (rb.code || ''));
  const rs = await send('S1', { action: 'tradeAssign', taskId: t._id, targetUserId: 'U-B1', expectedRev: t.rev, reason: 'x', reqId: 'd3872-as-0003', actionToken: 'x', bizKey: 'x' });
  ck(!rs.ok && rs.code === 'UNKNOWN_ACTION', '业务经理调转交动作仍是未知操作');
}, ['cloudfunctions/aitrade/feedback.js', "if (!(decider || actor.role === 'admin'))", "if (!decider)"]);
const tokenFor2 = async (uid, action, t) => M('token.js').issue(await actorOf(uid), { action: action, targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion, generation: t.generation || 0 });

T('E6', '客户（co: 范围）的任务运维可代（问353）：详情按客户岗出、反馈成功并留痕「运维代办」（操作人=运维、代办对象=客户）；客户本人照旧', async ck => {
  await seed2({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const t = tasks().find(x => x.role === 'guest');
  ck(!!t, '种子里有客户任务（不许静默跳过）');
  const own0 = await send('G1a', { action: 'tradeDetail', taskId: t._id });
  ck(own0.ok, '客户本人照旧能看');
  // 问395 恢复：问353 只放开运维；运维以外的岗位（业务经理、采购、库管）碰客户任务仍是同一句「没有找到」，且零写入
  for (const uid of ['S1', 'P1', 'K1']) {
    const dd = await send(uid, { action: 'tradeDetail', taskId: t._id });
    ck(!dd.ok && dd.msg === GONE, uid + ' 看客户任务详情：没有找到（运维以外不代客户）');
  }
  ck(live(t._id).state === 'open' && !(F.S.ai_trade_feedback || []).length, '运维以外被拒后没写入');
  const d = await send('A1', { action: 'tradeDetail', taskId: t._id });
  ck(d.ok && d.data.role === 'guest', '运维看客户任务详情：按客户岗出：' + (d.code || d.msg || ''));
  const k = await tokenFor2('A1', 'tradeFeedback', t);
  const r = await send('A1', { action: 'tradeFeedback', taskId: t._id, version: cs0().currentVersion, expectedRev: t.rev, outcome: 'information_provided', details: {}, reason: '', reqId: 'd3872-g-feed-001', actionToken: k.actionToken, bizKey: k.bizKey });
  ck(r.ok, '运维对客户任务发 tradeFeedback：成功（' + (r.code || '') + (r.msg || '') + '）');
  const fr = fbOf(t._id, 'tradeFeedback')[0];
  ck(live(t._id).state === 'done' && fr && fr.actorRole === 'admin' && fr.onBehalfOfUserId === 'U-G1a', '留痕：操作人岗位=admin，代办对象=客户绑定人（运维代办）');
}, [STORE, "task.recipientScope !== 'revoked';", "task.recipientScope !== 'revoked' && task.recipientScope.indexOf('co:') !== 0;"]);

T('E7', '非运维他人对业务岗任务：详情、反馈、保存、关联、安排核实都仍是「没有找到这条任务」', async ck => {
  await seed2(); const t = byKind('verify', 'U-S1');
  for (const uid of ['S2', 'B1', 'B3', 'K1', 'P1']) {
    const d = await send(uid, { action: 'tradeDetail', taskId: t._id });
    ck(!d.ok && d.msg === GONE, uid + ' 看别人的业务任务详情：同一句');
  }
  const k = await tokenFor2('S2', 'tradeFeedback', t);
  const r = await send('S2', { action: 'tradeFeedback', taskId: t._id, version: cs0().currentVersion, expectedRev: t.rev, outcome: 'no_demand', details: {}, reqId: 'd3872-x-0001', actionToken: k.actionToken, bizKey: k.bizKey });
  ck(!r.ok && r.msg === GONE, '另一位业务经理拿自己的令牌点别人的任务：同一句（' + (r.code || '') + '）');
  const kp = await tokenFor2('P1', 'tradeFeedback', t);
  const rp = await send('P1', { action: 'tradeFeedback', taskId: t._id, version: cs0().currentVersion, expectedRev: t.rev, outcome: 'quote_confirmed', details: QUO, reqId: 'd3872-x-0002', actionToken: kp.actionToken, bizKey: kp.bizKey });
  ck(!rp.ok && rp.msg === GONE, '采购点业务经理的任务：同一句');
  ck(live(t._id).state === 'open' && !(F.S.ai_trade_feedback || []).length, '以上都没写入');
  const own = await act('S1', t._id, 'tradeFeedback', { outcome: 'no_demand', details: {}, reason: '' });
  const fr = fbOf(t._id, 'tradeFeedback')[0];
  ck(own.ok && fr && fr.actorUserId === 'U-S1' && fr.onBehalfOfUserId === null, '业务经理本人照旧、无代点标记');
}, [STORE, "if (!actor || actor.role !== 'admin' || !task", "if (!actor || actor.role === 'zzz' || !task"]);

async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd3872-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 120000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d3872】AI 贸易 · 运维代点决策按钮（问163-2）');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock();
  if (!only) {
    console.log('\n【反证】撤掉放开那一行，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut || !c.mut[1]) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改坏 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
  }
  console.log('\nd3872：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
