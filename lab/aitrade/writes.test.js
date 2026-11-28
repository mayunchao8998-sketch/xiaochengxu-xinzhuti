// AI 贸易 T08 · 核实反馈／关联原单／保存需求报价／技术设置（手册 02 §4 §5）。用例 W01～W08 自编号。
'use strict';
const path = require('path');
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cand = () => ({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }] });
async function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  await M('store.js').upsertCase(cand(), { cfg: F.S.ai_trade_config[0], users: F.S.users });
  F.S.plans = [{ _id: 'PL1', salesOpenid: 'oT-S1', companyKey: 'co-x', rows: [] }, { _id: 'PL2', salesOpenid: 'oT-S2', companyKey: 'co-x', rows: [] }, { _id: 'PL9', salesOpenid: 'oT-S9', companyKey: 'co-x', rows: [] }];
}
const task = (kind, uid) => F.S.ai_trade_tasks.find(t => t.taskKind === kind && (!uid || t.userId === uid));
const cs0 = () => F.S.ai_trade_cases[0];
const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
const tok = async (uid, action, t) => M('token.js').issue(await actorOf(uid), { action: action, targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion, generation: /^tradeSave(Demand|Quote)$/.test(action) ? t.rev : (t.generation || 0) });   // 与 detail.js 一致：保存类令牌的 generation 取任务 rev
const ev = (action, t, k, id, over) => Object.assign({ action: action, taskId: t._id, version: cs0().currentVersion, reqId: id, bizKey: k.bizKey, expectedRev: t.rev, actionToken: k.actionToken }, over || {});
const send = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const DEM = { specKey: 'HRB400E|16|12', quantityMilli: 5000, neededBy: '2026-10-20' };
const QUO = { amountFenPerTon: 380000, taxFreight: '含税含运', termsDays: 30, deliveryDays: 5, validUntil: '2026-10-30', source: '电话询价' };

T('W01', '反馈：销售确认需求→任务完成、需求落库、案例仍待决定；同请求回放不重复', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  const e = ev('tradeFeedback', t, k, 'w01-fb-0001', { outcome: 'demand_confirmed', details: DEM });
  const r = await send('S1', e);
  ck(r.ok && r.data.state === 'done' && r.data.caseState === 'open' && cs0().state === 'open', '任务 done、案例仍 open（反馈≠成交）：' + JSON.stringify(r).slice(0, 120));
  ck(F.S.ai_trade_demand.length === 1 && F.S.ai_trade_feedback.length === 1, '需求、反馈各一条');
  const r2 = await send('S1', e);
  ck(r2.ok && F.S.ai_trade_demand.length === 1 && F.S.ai_trade_feedback.length === 1, '同请求回放不重复写');
});

T('W02b', '需求规格只认本任务规格：拿别的规格写自己名下的需求被拒（反馈与保存两条路）', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  const bad = Object.assign({}, DEM, { specKey: 'HRB400E|25|12' });
  const r = await send('S1', ev('tradeFeedback', t, k, 'w02b-a-0001', { outcome: 'demand_confirmed', details: bad }));
  ck(r.ok === false && r.code === 'INVALID_DETAILS' && (F.S.ai_trade_demand || []).length === 0 && (F.S.ai_trade_feedback || []).length === 0 && task('verify').state !== 'done', '反馈：别的规格拒，没写入：' + r.code);
  const sk = await tok('S1', 'tradeSaveDemand', t);
  const r2 = await send('S1', ev('tradeSaveDemand', t, sk, 'w02b-b-0001', { details: bad }));
  ck(r2.ok === false && r2.code === 'INVALID_DETAILS' && (F.S.ai_trade_demand || []).length === 0, '保存：别的规格拒：' + r2.code);
  const ok = await send('S1', ev('tradeFeedback', t, k, 'w02b-c-0001', { outcome: 'demand_confirmed', details: DEM }));
  ck(ok.ok === true, '本任务规格仍可：' + JSON.stringify(ok).slice(0, 80));
});

T('W02c', '10-09 22号定稿：业务经理改客户只收本人名下计划里的客户键，别人名下／伪造的拒且不写', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  const r = await send('S1', ev('tradeFeedback', t, k, 'w02c-a-0001', { outcome: 'demand_confirmed', details: Object.assign({ customerRef: 'co-other' }, DEM) }));
  ck(r.ok === false && r.code === 'INVALID_DETAILS' && (F.S.ai_trade_demand || []).length === 0 && (F.S.ai_trade_feedback || []).length === 0, '本人名下没有的客户：拒、没写入：' + r.code);
  F.S.plans.push({ _id: 'PL8', salesOpenid: 'oT-S2', companyKey: 'co-s2', rows: [] });
  const r2 = await send('S1', ev('tradeFeedback', t, k, 'w02c-b-0001', { outcome: 'demand_confirmed', details: Object.assign({ customerRef: 'co-s2' }, DEM) }));
  ck(r2.ok === false && r2.code === 'INVALID_DETAILS', '别的业务经理名下的客户：拒：' + r2.code);
  const r3 = await send('S1', ev('tradeFeedback', t, k, 'w02c-c-0001', { outcome: 'demand_confirmed', details: Object.assign({ customerRef: { $ne: 1 } }, DEM) }));
  ck(r3.ok === false && r3.code === 'INVALID_DETAILS', '对象注入：拒：' + r3.code);
  const r4 = await send('S1', ev('tradeFeedback', t, k, 'w02c-d-0001', { outcome: 'demand_confirmed', details: Object.assign({ customerRef: 'co-x' }, DEM) }));
  ck(r4.ok === true && F.S.ai_trade_demand.length === 1, '本人名下客户：通过：' + JSON.stringify(r4).slice(0, 80));
});

T('W02', '反馈：outcome 按岗位限定；缺必填、多余字段、boss 全部拒', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  const go = (id, o, d) => send('S1', ev('tradeFeedback', t, k, id, { outcome: o, details: d }));
  ck((await go('w02-a-0001', 'quote_confirmed', QUO)).code === 'BAD_OUTCOME', '销售不能报采购结果');
  ck((await go('w02-b-0001', 'demand_confirmed', { specKey: 'x' })).code === 'INVALID_DETAILS', '确认需求缺数量/日期');
  ck((await go('w02-c-0001', 'demand_confirmed', Object.assign({ approvedBy: 'U-B0' }, DEM))).code === 'INVALID_DETAILS', '多余字段拒');
  ck((await go('w02-d-0001', 'demand_confirmed', Object.assign({}, DEM, { neededBy: '2026-02-31' }))).code === 'INVALID_DETAILS', '不存在的日期拒');
  const bt = task('decide'), bk = await tok('B0', 'tradeFeedback', bt);
  const b = await send('B0', ev('tradeFeedback', bt, bk, 'w02-e-0001', { outcome: 'no_demand', details: {} }));
  ck(b.ok === false && (b.code === 'BAD_OUTCOME' || b.code === 'TASK_NOT_YOURS'), '领导不能用反馈代替决定：' + b.code);
  ck((F.S.ai_trade_feedback || []).length === 0 && task('verify').state !== 'done', '全程没写入');
});

T('W03', '反馈：他人任务／换范围／已结束／旧版本／rev 过期各回各的码；令牌绑任务', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  const base = { outcome: 'no_demand', details: {} };
  const o = await send('S2', ev('tradeFeedback', t, k, 'w03-a-0001', base));
  ck(o.ok === false && ['TASK_NOT_FOUND', 'TOKEN_INVALID'].indexOf(o.code) >= 0, '他人拿到令牌也不行：' + o.code);
  const r1 = await send('S1', ev('tradeFeedback', t, k, 'w03-b-0001', Object.assign({}, base, { expectedRev: t.rev + 5 })));
  ck(r1.code === 'REV_CONFLICT', 'rev 不符 → REV_CONFLICT：' + r1.code);
  const r2 = await send('S1', ev('tradeFeedback', t, k, 'w03-c-0001', Object.assign({}, base, { version: 9 })));
  ck(r2.code === 'STALE_ANALYSIS', '版本不符 → STALE_ANALYSIS：' + r2.code);
  t.recipientScope = 'role:other'; t.recipientOrgUnit = '别的单位';
  const r3 = await send('S1', ev('tradeFeedback', t, k, 'w03-d-0001', base));
  ck(r3.code === 'TASK_NOT_FOUND', '收件人范围变了 → TASK_NOT_FOUND（scopeOk）：' + r3.code);
  ck((F.S.ai_trade_feedback || []).length === 0, '没写入');
});

T('W04', '关联原单：本人的计划可关联、重复幂等；别人的计划/不存在/客户的 → BUSINESS_NOT_YOURS', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeLinkBusiness', t);
  const r = await send('S1', ev('tradeLinkBusiness', t, k, 'w04-a-0001', { kind: 'plan', businessId: 'PL1' }));
  ck(r.ok && r.data.linked && !r.data.already && task('verify').linkedBusinessRefs.length === 1, '关联成功：' + JSON.stringify(r).slice(0, 100));
  const t2 = task('verify'), k2 = await tok('S1', 'tradeLinkBusiness', t2);
  const r2 = await send('S1', ev('tradeLinkBusiness', t2, k2, 'w04-b-0001', { kind: 'plan', businessId: 'PL1' }));
  ck(r2.ok && task('verify').linkedBusinessRefs.length === 1 && r2.data.linked, '同令牌重发＝回放，不加第二条：' + JSON.stringify(r2).slice(0, 140));
  await seed(); const t3 = task('verify'), k3 = await tok('S1', 'tradeLinkBusiness', t3);
  const f = await send('S1', ev('tradeLinkBusiness', t3, k3, 'w04-c-0001', { kind: 'plan', businessId: 'PL2' }));
  ck(f.code === 'BUSINESS_NOT_YOURS', '别人的计划：' + f.code);
  await seed(); const t4 = task('verify'), k4 = await tok('S1', 'tradeLinkBusiness', t4);
  const g = await send('S1', ev('tradeLinkBusiness', t4, k4, 'w04-d-0001', { kind: 'plan', businessId: 'nope' }));
  ck(g.code === 'BUSINESS_NOT_YOURS', '不存在与别人的同一个回答：' + g.code);
  const h = await send('S1', ev('tradeLinkBusiness', t4, k4, 'w04-e-0001', { kind: 'plan', businessId: '../x' }));;
  ck(h.code === 'BAD_REQUEST', '形状不合规 → BAD_REQUEST');
});

T('W05', '保存需求：去重（同条件第二次不新增）；改写需本人；报价只采购；字段白名单', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeSaveDemand', t);
  const rev0 = t.rev;
  const r = await send('S1', ev('tradeSaveDemand', t, k, 'w05-a-0001', { details: DEM }));
  ck(r.ok && r.data.created && F.S.ai_trade_demand.length === 1, '新建一条');
  const r2 = await send('S1', ev('tradeSaveDemand', t, k, 'w05-b-0001', { details: DEM, expectedRev: rev0 }));
  ck(r2.ok && F.S.ai_trade_demand.length === 1 && F.S.ai_trade_demand[0].rev === 1, '同令牌重发＝回放，不新增不加 rev：' + JSON.stringify(r2).slice(0, 140));
  // 口径变化（返修七）：保存会让任务 rev 加一，所以「刷新后换新令牌再存同条件」不再是回放，而是同一条记录的又一次保存（按确定性编号仍只一条，rev 加一）
  const t2 = task('verify'), k2 = await tok('S1', 'tradeSaveDemand', t2);
  const r2b = await send('S1', ev('tradeSaveDemand', t2, k2, 'w05-b-0002', { details: DEM }));
  ck(r2b.ok && F.S.ai_trade_demand.length === 1 && F.S.ai_trade_demand[0].rev === 2, '新令牌同条件：仍只一条，rev=2（去重靠确定性编号）：' + JSON.stringify(r2b).slice(0, 140));
  await seed(); const t3 = task('verify'), k3 = await tok('S1', 'tradeSaveDemand', t3);
  const r3 = await send('S1', ev('tradeSaveDemand', t3, k3, 'w05-c-0001', { demandId: 'ghost-id', details: DEM }));
  ck(r3.code === 'RECORD_NOT_FOUND', '不存在的记录：' + r3.code);
  await seed(); const t5 = task('verify'), k5 = await tok('S1', 'tradeSaveQuote', t5);
  const s0 = await send('S1', ev('tradeSaveQuote', t5, k5, 'w05-f-0001', { details: QUO }));
  ck(s0.ok === false, '销售不能保存报价：' + s0.code);
  await seed(); const pt = task('quote'), pk = await tok('P1', 'tradeSaveQuote', pt);
  const q = await send('P1', ev('tradeSaveQuote', pt, pk, 'w05-d-0001', { details: Object.assign({ supplierGuess: 'X' }, QUO) }));
  ck(q.code === 'INVALID_DETAILS', '多余字段拒（不收模型/前端编的供应商）');
  await seed(); const pt2 = task('quote'), pk2 = await tok('P1', 'tradeSaveQuote', pt2);
  const q2 = await send('P1', ev('tradeSaveQuote', pt2, pk2, 'w05-e-0001', { details: QUO }));
  ck(q2.ok && F.S.ai_trade_quotes.length === 1, '采购保存报价');
});

T('W06', '技术设置：只认技术字段；经营政策与 approvedBy 一律拒；rev 冲突；非 admin 拒', async ck => {
  await seed(); const a = await actorOf('A1'), cfg = { get rev() { return F.S.ai_trade_config[0].rev; } };
  const mk = () => M('token.js').issue(a, { action: 'tradeSaveConfig', targetKind: 'config', targetId: 'CONFIG', rev: cfg.rev, caseRev: null, version: 0, generation: cfg.rev });
  const go = (id, patch, over) => { const k = mk(); return send('A1', Object.assign({ action: 'tradeSaveConfig', reqId: id, bizKey: k.bizKey, actionToken: k.actionToken, expectedRev: cfg.rev, patch: patch }, over || {})); };
  const r = await go('w06-a-0001', { scanIntervalMinutes: 30 });
  ck(r.ok && F.S.ai_trade_config[0].scanIntervalMinutes === 30 && F.S.ai_trade_config[0].rev === cfg.rev, '技术字段改成功：' + JSON.stringify(r).slice(0, 100));
  const rev = F.S.ai_trade_config[0].rev;
  const p = await go('w06-b-0001', { approvedBy: 'U-B0', policyVersion: 'v9' }, { expectedRev: rev });
  ck(p.code === 'POLICY_NOT_ALLOWED', '政策字段拒：' + p.code);
  const bad = await go('w06-c-0001', { sourceMaxRows: -1 }, { expectedRev: rev });
  ck(bad.code === 'INVALID_DETAILS', '非法值拒');
  const old = await send('A1', Object.assign({ action: 'tradeSaveConfig', reqId: 'w06-d-0001', patch: { sourceMaxRows: 100 }, expectedRev: rev - 1 }, (({ bizKey, actionToken }) => ({ bizKey, actionToken }))(M('token.js').issue(a, { action: 'tradeSaveConfig', targetKind: 'config', targetId: 'CONFIG', rev: rev, caseRev: null, version: 0, generation: rev }))));
  ck(old.code === 'REV_CONFLICT', '旧 rev 拒：' + old.code);
  const k = mk();
  const o = await send('S1', { action: 'tradeSaveConfig', reqId: 'w06-e-0001', bizKey: k.bizKey, actionToken: k.actionToken, expectedRev: rev, patch: { sourceMaxRows: 100 } });
  ck(o.ok === false, '非 admin 拒：' + o.code);
});
T('W07', '写动作的守卫各自有用例：任务归属（令牌被借用）、版本、角色表、技术设置角色、boss 无结果枚举', async ck => {
  await seed(); const t = task('verify');
  // 归属：与 S1 同岗同单位的同事 S9 给 S1 的任务拿到合法令牌，verify 和 scopeOk 都过得了，只有「本人」校验能拦
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-S1'), { _id: 'U-S9', _openid: 'oT-S9' }));
  const k2 = await tok('S9', 'tradeFeedback', t);
  const o = await send('S9', ev('tradeFeedback', t, k2, 'w07-a-0001', { outcome: 'no_demand', details: {} }));
  ck(o.ok === false && o.code === 'TASK_NOT_FOUND' && task('verify').state === 'open' && !(F.S.ai_trade_feedback || []).length, '借来的令牌：TASK_NOT_FOUND，任务不动（' + o.code + '）');
  // 版本：任务版本落后于案例（任务 version≠案例 currentVersion）
  const k1 = await tok('S1', 'tradeFeedback', t), v0 = t.version;
  t.version = v0 - 1;
  const sv = await send('S1', ev('tradeFeedback', t, k1, 'w07-b-0001', { outcome: 'no_demand', details: {} }));
  ck(sv.code === 'STALE_ANALYSIS' && t.state === 'open', '任务版本落后 → STALE_ANALYSIS（' + sv.code + '）');
  t.version = v0;
  // 版本：令牌里带的版本与案例当前版本不一致
  const kv = M('token.js').issue(await actorOf('S1'), { action: 'tradeFeedback', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion + 7, generation: t.generation || 0 });
  const sc = await send('S1', ev('tradeFeedback', t, kv, 'w07-c-0001', { outcome: 'no_demand', details: {} }));
  ck(sc.code === 'STALE_ANALYSIS' && t.state === 'open', '令牌版本落后 → STALE_ANALYSIS（' + sc.code + '）');
  // 角色：销售拿着自己名下的合法令牌调采购/技术设置动作——两层各自守
  const W = M('writes.js'), sales = await actorOf('S1');
  const kq = await tok('S1', 'tradeSaveQuote', t);
  const dq = await W.saveQuote(sales, ev('tradeSaveQuote', t, kq, 'w07-d-0001', { details: QUO }));
  ck(dq.ok === false && dq.code === 'FORBIDDEN', '写入层：销售不能存报价（' + dq.code + '）');
  const tq = await send('S1', ev('tradeSaveQuote', t, kq, 'w07-d-0002', { details: QUO }));
  ck(tq.ok === false && tq.code === 'UNKNOWN_ACTION' && !(F.S.ai_trade_quotes || []).length, '入口角色表：销售调 tradeSaveQuote 被拒（' + tq.code + '）');
  const kc = M('token.js').issue(sales, { action: 'tradeSaveConfig', targetKind: 'config', targetId: 'CONFIG', rev: F.S.ai_trade_config[0].rev, caseRev: null, version: 0, generation: F.S.ai_trade_config[0].rev });
  const cev = id => ({ action: 'tradeSaveConfig', reqId: id, bizKey: kc.bizKey, actionToken: kc.actionToken, expectedRev: F.S.ai_trade_config[0].rev, patch: { sourceMaxRows: 77 } });
  const dc = await W.saveConfig(sales, cev('w07-e-0001'));
  ck(dc.ok === false && dc.code === 'FORBIDDEN' && F.S.ai_trade_config[0].sourceMaxRows !== 77, '写入层：非 admin 不能改技术设置（' + dc.code + '）');
  const tc = await send('S1', cev('w07-e-0002'));
  ck(tc.ok === false && tc.code === 'UNKNOWN_ACTION' && F.S.ai_trade_config[0].sourceMaxRows !== 77, '入口角色表：销售调 tradeSaveConfig 被拒，配置不变（' + tc.code + '）');
  // boss：任何结果名都不是枚举
  const bt = task('decide'), bk = await tok('B0', 'tradeFeedback', bt);
  for (const out of ['done', 'decided', 'approved', 'demand_confirmed', 'diagnosed']) {
    const b = await send('B0', ev('tradeFeedback', bt, bk, 'w07-f-' + out.slice(0, 5), { outcome: out, details: {} }));
    ck(b.ok === false && b.code === 'BAD_OUTCOME', 'boss 的反馈结果 ' + out + ' 一律 BAD_OUTCOME（' + b.code + '）');
  }
});

// ---- 返修七 ----
const bad = (r, code) => r && r.ok === false && r.code === code;
T('W08', '原型键：outcome／patch／details 额外字段取 constructor 等一律拒，不写库', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  for (const o of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    const r = await send('S1', ev('tradeFeedback', t, k, 'w08-o-' + o.slice(0, 6), { outcome: o, details: {} }));
    ck(bad(r, 'BAD_OUTCOME') && task('verify').state === 'open' && !(F.S.ai_trade_feedback || []).length, 'outcome=' + o + ' → BAD_OUTCOME，任务不动（' + r.code + '）');
  }
  for (const x of ['constructor', 'toString', 'valueOf', '__proto__']) {
    const d = JSON.parse('{"' + x + '":1}');
    const r = await send('S1', ev('tradeFeedback', t, k, 'w08-d-' + x.slice(0, 6), { outcome: 'no_demand', details: d }));
    ck(bad(r, 'INVALID_DETAILS') && !(F.S.ai_trade_feedback || []).length, 'details 带 ' + x + ' → INVALID_DETAILS（' + r.code + '）');
  }
  const a = await actorOf('A1'), cur = () => F.S.ai_trade_config[0];
  for (const x of ['constructor', 'toString', 'valueOf', '__proto__']) {
    const rev = cur().rev, kk = M('token.js').issue(a, { action: 'tradeSaveConfig', targetKind: 'config', targetId: 'CONFIG', rev: rev, caseRev: null, version: 0, generation: rev });
    const patch = JSON.parse('{"' + x + '":1}');
    const r = await send('A1', { action: 'tradeSaveConfig', reqId: 'w08-p-' + x.slice(0, 6), bizKey: kk.bizKey, actionToken: kk.actionToken, expectedRev: rev, patch: patch });
    ck(bad(r, 'POLICY_NOT_ALLOWED') && cur().rev === rev && !Object.prototype.hasOwnProperty.call(cur(), x), 'patch 带 ' + x + ' → POLICY_NOT_ALLOWED，配置与 rev 不变（' + r.code + '）');
  }
});

T('W09', '需求／报价：本人可改写（带 id、换新令牌）；他人 RECORD_NOT_FOUND；需求只认核实任务、报价只认询价任务', async ck => {
  await seed(); let t = task('verify'), k = await tok('S1', 'tradeSaveDemand', t);
  const r1 = await send('S1', ev('tradeSaveDemand', t, k, 'w09-a-0001', { details: DEM }));
  ck(r1.ok && r1.data.created, '先存一条');
  const id = F.S.ai_trade_demand[0]._id;
  t = task('verify'); k = await tok('S1', 'tradeSaveDemand', t);
  const r2 = await send('S1', ev('tradeSaveDemand', t, k, 'w09-b-0001', { demandId: id, details: Object.assign({}, DEM, { quantityMilli: 9000 }) }));
  ck(r2.ok && !r2.data.created && F.S.ai_trade_demand.length === 1 && F.S.ai_trade_demand[0].quantityMilli === 9000 && F.S.ai_trade_demand[0].rev === 2, '本人改写成功，数量变 9000、rev=2：' + JSON.stringify(r2).slice(0, 140));
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-S1'), { _id: 'U-S9', _openid: 'oT-S9' }));
  const t9 = Object.assign({}, task('verify'), { _id: 'T-S9', userId: 'U-S9' }); F.S.ai_trade_tasks.push(t9);
  const k9 = await tok('S9', 'tradeSaveDemand', t9);
  const r3 = await send('S9', ev('tradeSaveDemand', t9, k9, 'w09-c-0001', { demandId: id, details: DEM }));
  ck(bad(r3, 'RECORD_NOT_FOUND') && F.S.ai_trade_demand[0].quantityMilli === 9000, '同案例同岗的他人改本人的需求 → RECORD_NOT_FOUND：' + r3.code);
  // 同一个人、别的案例下的记录也不能改
  F.S.ai_trade_demand[0].caseId = 'other-case';
  t = task('verify'); k = await tok('S1', 'tradeSaveDemand', t);
  const r4 = await send('S1', ev('tradeSaveDemand', t, k, 'w09-d-0001', { demandId: id, details: DEM }));
  ck(bad(r4, 'RECORD_NOT_FOUND'), '记录属于别的案例 → RECORD_NOT_FOUND：' + r4.code);
  // 报价改写
  await seed(); let pt = task('quote'), pk = await tok('P1', 'tradeSaveQuote', pt);
  const q1 = await send('P1', ev('tradeSaveQuote', pt, pk, 'w09-e-0001', { details: QUO }));
  const qid = F.S.ai_trade_quotes[0]._id;
  pt = task('quote'); pk = await tok('P1', 'tradeSaveQuote', pt);
  const q2 = await send('P1', ev('tradeSaveQuote', pt, pk, 'w09-f-0001', { quoteId: qid, details: Object.assign({}, QUO, { amountFenPerTon: 390000 }) }));
  ck(q1.ok && q2.ok && F.S.ai_trade_quotes.length === 1 && F.S.ai_trade_quotes[0].amountFenPerTon === 390000 && F.S.ai_trade_quotes[0].rev === 2, '采购本人改写报价：' + JSON.stringify(q2).slice(0, 120));
  // 任务类型
  await seed(); const qt = task('quote'), vt = task('verify');
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-S1'), { _id: 'U-S8', _openid: 'oT-S8' }));
  const sq = Object.assign({}, vt, { _id: 'T-SQ', userId: 'U-S8', taskKind: 'quote' }); F.S.ai_trade_tasks.push(sq);
  const sk = await tok('S8', 'tradeSaveDemand', sq);
  const r5 = await send('S8', ev('tradeSaveDemand', sq, sk, 'w09-g-0001', { details: DEM }));
  ck(bad(r5, 'TASK_NOT_YOURS') && !(F.S.ai_trade_demand || []).length, '销售在询价任务上存需求 → TASK_NOT_YOURS：' + r5.code);
  const pv = Object.assign({}, vt, { _id: 'T-PV', userId: 'U-P1', role: 'purchase', taskKind: 'verify', recipientScope: qt.recipientScope, recipientOrgUnit: qt.recipientOrgUnit }); F.S.ai_trade_tasks.push(pv);
  const pk2 = await tok('P1', 'tradeSaveQuote', pv);
  const r6 = await send('P1', ev('tradeSaveQuote', pv, pk2, 'w09-h-0001', { details: QUO }));
  ck(bad(r6, 'TASK_NOT_YOURS') && !(F.S.ai_trade_quotes || []).length, '采购在核实任务上存报价 → TASK_NOT_YOURS：' + r6.code);
});

T('W10', '任务前置各自有用例：任务已结束／案例已有决定／令牌绑任务／bizKey 与令牌／task.role', async ck => {
  await seed(); let t = task('verify'), k = await tok('S1', 'tradeFeedback', t);
  const base = { outcome: 'no_demand', details: {} };
  t.state = 'done';
  let r = await send('S1', ev('tradeFeedback', t, k, 'w10-a-0001', base));
  ck(bad(r, 'TASK_CLOSED') && !(F.S.ai_trade_feedback || []).length, '任务已结束 → TASK_CLOSED：' + r.code);
  t.state = 'open'; cs0().state = 'decided';
  r = await send('S1', ev('tradeFeedback', t, k, 'w10-b-0001', base));
  ck(bad(r, 'CASE_NOT_PENDING') && !(F.S.ai_trade_feedback || []).length, '案例已有决定 → CASE_NOT_PENDING：' + r.code);
  cs0().state = 'open';
  // 同一个人拿「另一条任务」的令牌打这条任务
  const t2 = Object.assign({}, t, { _id: 'T-S1B' }); F.S.ai_trade_tasks.push(t2);
  const k2 = await tok('S1', 'tradeFeedback', t2);
  r = await send('S1', ev('tradeFeedback', t, k2, 'w10-c-0001', base));
  ck(bad(r, 'TOKEN_INVALID') && t.state === 'open' && !(F.S.ai_trade_feedback || []).length, '同人换任务用令牌 → TOKEN_INVALID：' + r.code);
  // bizKey 与令牌不一致
  r = await send('S1', ev('tradeFeedback', t, k, 'w10-d-0001', Object.assign({}, base, { bizKey: 'bz-forged-0001' })));
  ck(bad(r, 'BIZKEY_MISMATCH') && t.state === 'open', 'bizKey 与令牌不符 → BIZKEY_MISMATCH：' + r.code);
  // task.role 与演员岗位不一致（范围、本人都对得上，只差岗位）
  t.role = 'guest';
  r = await send('S1', ev('tradeFeedback', t, k, 'w10-e-0001', base));
  ck(bad(r, 'TASK_NOT_FOUND') && !(F.S.ai_trade_feedback || []).length, '任务岗位≠演员岗位 → TASK_NOT_FOUND：' + r.code);
  t.role = 'sales';
  // 任务类型：反馈不接 decide 任务
  const bt = task('decide'), bk = await tok('B0', 'tradeFeedback', bt);
  r = await send('B0', ev('tradeFeedback', bt, bk, 'w10-f-0001', { outcome: 'no_demand', details: {} }));
  ck(r.ok === false && !(F.S.ai_trade_feedback || []).length, '决定类任务不接反馈（' + r.code + '）');
  // 反馈类任务不接「技术设置」前提：质押类型守卫（反馈用 verify/quote/diagnose）——用 keeper 岗位的 decide 任务
  const dt = Object.assign({}, t, { _id: 'T-DK', taskKind: 'decide' }); F.S.ai_trade_tasks.push(dt);
  const dk = await tok('S1', 'tradeFeedback', dt);
  r = await send('S1', ev('tradeFeedback', dt, dk, 'w10-g-0001', base));
  ck(bad(r, 'TASK_NOT_YOURS'), '本人名下的 decide 任务做反馈 → TASK_NOT_YOURS：' + r.code);
});

T('W11', '运维 recovered：evidenceRunId 只认 RUN_scan／RUN_send，且是任务创建之后完成、无错误码的运行', async ck => {
  await seed(); const a = await actorOf('A1');
  const dx = Object.assign({}, task('verify'), { _id: 'T-DX', userId: 'U-A1', role: 'admin', taskKind: 'diagnose', recipientScope: a.scopeKey, recipientOrgUnit: a.orgUnit || '', createdAt: '2026-10-04T00:00:00.000Z' });
  F.S.ai_trade_tasks.push(dx);
  const go = async (id, run) => { const k = await tok('A1', 'tradeFeedback', dx); return send('A1', ev('tradeFeedback', dx, k, id, { outcome: 'recovered', details: { evidenceRunId: run } })); };
  const no = async (id, run, why) => { const r = await go(id, run); ck(bad(r, 'EVIDENCE_NOT_FOUND') && dx.state !== 'done' && !(F.S.ai_trade_feedback || []).length, why + ' → EVIDENCE_NOT_FOUND：' + r.code); };
  await no('w11-a-0001', 'RUN_nope', '运行记录不存在');
  F.S.ai_trade_runs = F.S.ai_trade_runs || [];
  F.S.ai_trade_runs.push({ _id: 'RUN_scan', kind: 'scan', state: 'running', errorCodes: [] });
  await no('w11-b-0001', 'RUN_scan', '存在但没完成过');
  F.S.ai_trade_runs[0].lastCompletedAt = '2026-10-03T23:00:00.000Z';
  await no('w11-c-0001', 'RUN_scan', '运行早于任务创建（旧运行）');
  F.S.ai_trade_runs[0].lastCompletedAt = '2026-10-04T01:00:00.000Z'; F.S.ai_trade_runs[0].errorCodes = ['SOURCE_DOWN'];
  await no('w11-d-0001', 'RUN_scan', '带错误码的运行');
  F.S.ai_trade_runs[0].errorCodes = [];
  F.S.ai_trade_runs.push({ _id: 'BUDGET_X', lastCompletedAt: '2026-10-04T02:00:00.000Z', errorCodes: [] });
  await no('w11-e-0001', 'BUDGET_X', '非运行文档（手工带 lastCompletedAt）');
  const r = await go('w11-f-0001', 'RUN_scan');
  ck(r.ok && task('diagnose').state === 'done', '真实、晚于任务、无错误码的 RUN_scan → 通过：' + JSON.stringify(r).slice(0, 100));
});

T('W12', '技术设置边界：sourceMaxRows ≤20000、scanIntervalMinutes ≥5', async ck => {
  await seed(); const a = await actorOf('A1'), cur = () => F.S.ai_trade_config[0];
  const go = (id, patch) => { const rev = cur().rev, kk = M('token.js').issue(a, { action: 'tradeSaveConfig', targetKind: 'config', targetId: 'CONFIG', rev: rev, caseRev: null, version: 0, generation: rev }); return send('A1', { action: 'tradeSaveConfig', reqId: id, bizKey: kk.bizKey, actionToken: kk.actionToken, expectedRev: rev, patch: patch }); };
  ck(bad(await go('w12-a-0001', { sourceMaxRows: 20001 }), 'INVALID_DETAILS'), 'sourceMaxRows 20001 拒');
  ck(bad(await go('w12-b-0001', { scanIntervalMinutes: 4 }), 'INVALID_DETAILS'), 'scanIntervalMinutes 4 拒');
  ck((await go('w12-c-0001', { sourceMaxRows: 20000, scanIntervalMinutes: 5 })).ok === true, '20000 与 5 是边界，可过');
});

T('W13', '端到端：tradeDetail 发的保存令牌，存一次、刷新后再存一次（改写）都能成功', async ck => {
  await seed(); const t = task('verify'); const dem = { specKey: 'HRB400E|16|12', neededBy: '2026-10-20' };
  const fresh = async () => { F.as('oT-S1'); const d = await F.call({ action: 'tradeDetail', taskId: t._id }); return d.ok ? d.data.allowedActions.find(a => a.action === 'tradeSaveDemand') : null; };
  const a1 = await fresh(); ck(!!a1, '详情给出保存需求的令牌');
  const r1 = await send('S1', { action: 'tradeSaveDemand', taskId: t._id, version: cs0().currentVersion, reqId: 'w13-a-0001', bizKey: a1.bizKey, actionToken: a1.actionToken, expectedRev: t.rev, details: Object.assign({ quantityMilli: 5000 }, dem) });
  ck(r1.ok && r1.data.created, '第一次保存');
  const a2 = await fresh(); ck(!!a2 && a2.bizKey !== a1.bizKey, '刷新后的令牌 bizKey 不同（随任务 rev）');
  const r2 = await send('S1', { action: 'tradeSaveDemand', taskId: t._id, version: cs0().currentVersion, reqId: 'w13-b-0001', bizKey: a2.bizKey, actionToken: a2.actionToken, expectedRev: t.rev, demandId: r1.data.id, details: Object.assign({ quantityMilli: 8000 }, dem) });
  ck(r2.ok && !r2.data.created && F.S.ai_trade_demand.length === 1 && F.S.ai_trade_demand[0].quantityMilli === 8000, '第二次（带 demandId 改数量）成功：' + JSON.stringify(r2).slice(0, 120));
});
T('W14', 'S08 关联写失败：不冒充成功、不动业务单；同令牌重试只关联一次、原单不增', async ck => {
  await seed(); const t = task('verify'), k = await tok('S1', 'tradeLinkBusiness', t);
  const plansBefore = JSON.stringify(F.S.plans);
  F.S.__updThrowOn = { ai_trade_tasks: 'database request timeout (w14)' };
  let r; try { r = await send('S1', ev('tradeLinkBusiness', t, k, 'w14-a-0001', { kind: 'plan', businessId: 'PL1' })); } finally { F.S.__updThrowOn = null; }
  ck(r && r.ok !== true && r.completion !== 'done', '关联写失败不返回成功：' + JSON.stringify(r).slice(0, 120));
  ck(!(task('verify').linkedBusinessRefs || []).length, '任务上没有半截关联');
  ck(JSON.stringify(F.S.plans) === plansBefore, '业务计划集合原样（关联失败不碰也不重建原单）');
  const r2 = await send('S1', ev('tradeLinkBusiness', t, k, 'w14-b-0001', { kind: 'plan', businessId: 'PL1' }));
  ck(r2.ok && r2.data.linked && task('verify').linkedBusinessRefs.length === 1, '补关联成功且只有一条：' + JSON.stringify(r2).slice(0, 100));
  ck(JSON.stringify(F.S.plans) === plansBefore, '补关联后原单仍只有原来的');
  const r3 = await send('S1', ev('tradeLinkBusiness', t, k, 'w14-b-0001', { kind: 'plan', businessId: 'PL1' }));
  ck(r3 && r3.ok && task('verify').linkedBusinessRefs.length === 1, '同 reqId 重放：仍只一条关联、不重复写：' + JSON.stringify(r3).slice(0, 100));
  ck(JSON.stringify(F.S.plans) === plansBefore, '同 reqId 重放后原单不变');
});
// 2026-10-04 待办 T10（返修九并入）：A04 他人任务的入口全拒。
// 已覆盖入口：tradeDetail（含用 caseId 探测）、tradeFeedback、tradeSaveDemand、tradeLinkBusiness、tradeMarkRead、tradeList（标题与计数）、tradeDecide、tradeSaveQuote、tradeAssign；
// 他人 = 同范围同岗位的 S9（只差 userId，专证任务级归属）与不同单位的 S2（证范围）。令牌都用攻击者自己的身份签发，拒绝只能来自归属校验。
// 未覆盖：tradeResults、tradeAsk 服务端未实现（index.js HANDLERS 无此项），追问 historyToken 同样未实现，不在本批；「搜索」当前只有 tradeList 的 type 过滤，无关键词搜索。
// 其余相关用例：DT01（详情他人／不存在同一回答）、W04（别人的计划不可关联）。
T('W15', 'A04 他人任务：全部入口断言具体拒绝码、整体零写入；本人同参数成功', async ck => {
  await seed();
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-S1'), { _id: 'U-S9', _openid: 'oT-S9', name: '合成S9', oldOpenid: undefined, retiredOpenids: undefined, revokedOpenids: undefined }));
  const t = task('verify', 'U-S1');
  const tp = { details: DEM };
  const kind = { tradeFeedback: { outcome: 'demand_confirmed', details: DEM }, tradeSaveDemand: tp, tradeLinkBusiness: { kind: 'plan', businessId: 'PL2' } };
  const full = () => JSON.stringify(Object.assign({}, F.S, { ai_trade_requests: null, __openid: null }));   // 被拒请求会落一条 completion=rejected 的请求账（重放用），单独核；其余集合整体比较
  const before = full();
  const NF = 'TASK_NOT_FOUND';
  for (const who of ['S9', 'S2']) {
    const rows = [];
    for (const a of ['tradeFeedback', 'tradeSaveDemand', 'tradeLinkBusiness', 'tradeMarkRead']) {
      const k = await tok(who, a, t);
      const extra = kind[a] || {};
      const r = await send(who, ev(a, t, k, 'w15-' + who + '-' + a.slice(5, 9), Object.assign({}, extra, a === 'tradeLinkBusiness' ? { businessId: who === 'S9' ? 'PL9' : 'PL2' } : {})));
      rows.push([a, r]);
    }
    rows.forEach(([a, r]) => ck(r && r.ok === false && r.code === NF, who + ' 对他人任务 ' + a + ' → ' + NF + '：' + (r && r.code)));
    F.as('oT-' + who);
    const d = await F.call({ action: 'tradeDetail', taskId: t._id }), dc = await F.call({ action: 'tradeDetail', taskId: t.caseId });
    ck(d.code === NF && dc.code === NF && !/HRB400E|380000/.test(JSON.stringify([d, dc])), who + ' 详情（taskId／caseId 探测）→ ' + NF + '，不漏标题与事实');
    const l = await F.call({ action: 'tradeList', tab: 'mine' }), l2 = await F.call({ action: 'tradeList', tab: 'inbox' });
    ck(l.ok && !JSON.stringify([l, l2]).includes(t._id) && !JSON.stringify([l, l2]).includes('HRB400E') && Object.keys(l.data.counts || {}).length > 0 && Object.values(l.data.counts).every(n => n === 0), who + ' 列表与计数不含他人任务：' + JSON.stringify((l.data || {}).counts));
  }
  // 归属型写入口：用 boss／purchase／admin 对 S1 的核实任务试
  const kd = await tok('B1', 'tradeDecide', t), rd = await send('B1', ev('tradeDecide', t, kd, 'w15-dec-0001', { decision: 'reject', reason: '越权试探', expectedCaseRev: cs0().rev }));
  ck(rd.ok === false && rd.code === NF, 'boss 对他人（销售）的核实任务 tradeDecide → ' + NF + '：' + rd.code);
  const kq = await tok('P1', 'tradeSaveQuote', t), rq = await send('P1', ev('tradeSaveQuote', t, kq, 'w15-quo-0001', { details: QUO }));
  ck(rq.ok === false && rq.code === NF, 'purchase 对他人任务 tradeSaveQuote → ' + NF + '：' + rq.code);
  // tradeAssign：归属型写入口，非决策人按权限拒（FORBIDDEN）；决策人（companyDeciders 里的 B0）跨归属按 TASK_NOT_FOUND 拒（覆盖 feedback.js 决策人之后的范围拦截）。admin 技术分派是设计，不在此列
  const ka = await tok('B1', 'tradeAssign', t), ra = await send('B1', ev('tradeAssign', t, ka, 'w15-asg-0001', { targetUserId: 'U-S9', reason: '越权试探' }));
  ck(ra.ok === false && ra.code === 'FORBIDDEN', '非决策人 boss tradeAssign → FORBIDDEN：' + ra.code);
  // 真决策人（companyDeciders 内的 B0）：案例在其收件范围内分派是设计允许的；案例属别家公司范围（co:）时按 TASK_NOT_FOUND 拒，覆盖 feedback.js 决策人判断之后的范围拦截。临时把案例改成别家公司再还原
  ck((F.S.ai_trade_config[0].responsibility.companyDeciders || []).indexOf('U-B0') >= 0, '前提：B0 是 companyDeciders 里的真决策人');
  const sk0 = cs0().scopeKey; let kb, rb;
  try {
    cs0().scopeKey = 'co:other-company';
    kb = await tok('B0', 'tradeAssign', t); rb = await send('B0', ev('tradeAssign', t, kb, 'w15-asg-0002', { targetUserId: 'U-S9', reason: '越权试探' }));
  } finally { cs0().scopeKey = sk0; }
  ck(rb.ok === false && rb.code === NF, '真决策人 B0 对别家公司范围案例的任务 tradeAssign → ' + NF + '：' + rb.code);
  ck(full() === before, '以上全部拒绝后，F.S 除请求账外整体（含 runs／audit／outbox／versions／config／quotes／feedback／demand）零变化');
  const sent = 2 * 4 + 2;   // 入账的被拒请求：S9、S2 各 4 个写入口，加 B1 tradeDecide、P1 tradeSaveQuote；tradeAssign 的两次拒绝发生在 verify 阶段（权限／范围），不入请求账，下面单独断言
  const reqs = F.S.ai_trade_requests || [];
  ck(reqs.length === sent && reqs.every(r => r.completion === 'rejected' && r.code && r.code !== 'ok'), '请求账新增条数恰好等于被拒请求数（' + reqs.length + '／' + sent + '），全部 completion=rejected');
  const rowKeys = [...new Set([].concat(...reqs.map(r => Object.keys(r))))].sort();
  const KEYS_OK = ['_id', 'action', 'actorUserId', 'bizKey', 'code', 'completion', 'createdAt', 'kind', 'msg', 'orig', 'payloadHash', 'reqDocId', 'reqId'];
  ck(rowKeys.every(k => KEYS_OK.indexOf(k) >= 0), '请求账字段都在白名单内：' + rowKeys.join(','));
  ck(!/HRB400E|380000|越权试探|PL1|PL9/.test(JSON.stringify(reqs.map(r => r.orig))), '请求账记录的 orig 不含他人任务内容（规格、价格、理由、计划号）');
  ck(!reqs.some(r => r.action === 'tradeAssign'), 'tradeAssign 两次权限／范围拒绝发生在 verify 阶段，不入请求账');
  ck(reqs.length > 0 && !rowKeys.some(k => /payload(?!Hash)|token|details|actionToken/i.test(k)) && !/HRB400E|380000|越权试探|actionToken/.test(JSON.stringify(reqs)), '请求账字段不落 payload／令牌／details，也不含任务内容：' + rowKeys.join(','));
  // 正例：同样参数由 S1 本人做，必须成功——证明参数和令牌都合法，上面的拒绝只因归属
  const k1 = await tok('S1', 'tradeSaveDemand', t), ok1 = await send('S1', ev('tradeSaveDemand', t, k1, 'w15-own-0001', tp));
  ck(ok1.ok === true, '本人 tradeSaveDemand 同参数成功：' + JSON.stringify(ok1).slice(0, 80));
  const t2 = task('verify', 'U-S1'), k2 = await tok('S1', 'tradeLinkBusiness', t2), ok2 = await send('S1', ev('tradeLinkBusiness', t2, k2, 'w15-own-0002', { kind: 'plan', businessId: 'PL1' }));
  ck(ok2.ok === true, '本人 tradeLinkBusiness 成功：' + JSON.stringify(ok2).slice(0, 80));
  const t3 = task('verify', 'U-S1'), k3 = await tok('S1', 'tradeMarkRead', t3), ok3 = await send('S1', ev('tradeMarkRead', t3, k3, 'w15-own-0003', {}));
  ck(ok3.ok === true, '本人 tradeMarkRead 成功：' + JSON.stringify(ok3).slice(0, 80));
  const t4 = task('verify', 'U-S1'), k4 = await tok('S1', 'tradeFeedback', t4), ok4 = await send('S1', ev('tradeFeedback', t4, k4, 'w15-own-0004', kind.tradeFeedback));
  ck(ok4.ok === true, '本人 tradeFeedback 成功：' + JSON.stringify(ok4).slice(0, 80));
});
// ---- T10 缺口：S06、S10（手册 04 §3）。回款阶段、部分出库、实际结果（关联业务结果）服务端未实现，不在本批断言范围 ----
const bizOnly = () => JSON.stringify(Object.keys(F.S).filter(k => !/^ai_trade_|^__/.test(k)).sort().map(k => [k, F.S[k]]));   // 原业务集合（users／plans／orders／库存…）整体快照
T('S06', '经营完成不由反馈／已读／关联推断：案例保持 open，任务 done 只代表这条子任务；服务端无回款／出库状态可写', async ck => {
  await seed(); const biz0 = bizOnly();
  const t = task('verify', 'U-S1');
  const rk = await tok('S1', 'tradeMarkRead', t), rr = await send('S1', ev('tradeMarkRead', t, rk, 's06-read-0001', {}));
  ck(rr.ok === true && cs0().state === 'open' && task('verify', 'U-S1').state !== 'done', '已读：案例 open、任务未完成（已读≠完成）：' + JSON.stringify(rr).slice(0, 80));
  const t1 = task('verify', 'U-S1'), k1 = await tok('S1', 'tradeLinkBusiness', t1), r1 = await send('S1', ev('tradeLinkBusiness', t1, k1, 's06-link-0001', { kind: 'plan', businessId: 'PL1' }));
  ck(r1.ok === true && cs0().state === 'open', '关联原单：案例仍 open：' + JSON.stringify(r1).slice(0, 80));
  const t2 = task('verify', 'U-S1'), k2 = await tok('S1', 'tradeFeedback', t2), r2 = await send('S1', ev('tradeFeedback', t2, k2, 's06-fb-0001', { outcome: 'demand_confirmed', details: DEM }));
  ck(r2.ok === true && r2.data.state === 'done' && r2.data.caseState === 'open' && cs0().state === 'open', '已反馈：任务 done，案例 open（只有领导决定才改案例状态）');
  const FINISHED = /done|completed|closed|finished|paid|received|shipped|delivered|outbound/i;
  ck(!FINISHED.test(cs0().state) && !Object.keys(cs0()).some(k => /^(paid|received|collected|shipped|outbound|remaining|finished|completedAt)/i.test(k)), '案例上没有已回款／已出库／已完成类字段：' + Object.keys(cs0()).join(','));
  const tasks = F.S.ai_trade_tasks.filter(x => x.taskKind === 'verify' && x.userId === 'U-S1');
  ck(tasks.every(x => !('paid' in x) && !('shipped' in x) && !('remainingMilli' in x)), '任务上也没有回款／出库／剩余吨数字段');
  ck(bizOnly() === biz0, '原业务集合整体不变（反馈、已读、关联都不改原单）');
  ck(['tradePaid', 'tradeShip', 'tradeOutbound', 'tradeReceive'].every(a => !/tradePaid|tradeShip|tradeOutbound|tradeReceive/.test(JSON.stringify(Object.keys(M('index.js').HANDLERS || {})))), '没有可写回款／出库状态的 action（实际结果阶段服务端未实现，未验：部分出库保持剩余跟进、回款未收到不标已回款）');
});

T('S10', 'keeper 差异反馈不直接改库存；领导批准只写案例决定、不等于原计划审批；AI 全程不创建采购／报价／出库', async ck => {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.S.plans = [{ _id: 'PL1', salesOpenid: 'oT-S1', companyKey: 'co-x', status: 'pending', rows: [] }];
  const biz0 = bizOnly();
  const c = cand(); c.needs = [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }];
  await M('store.js').upsertCase(c, { cfg: F.S.ai_trade_config[0], users: F.S.users });
  const kt = task('verify', 'U-K1');
  ck(!!kt, '前提：库管有一条核实任务');
  const kk = await tok('K1', 'tradeFeedback', kt), kr = await send('K1', ev('tradeFeedback', kt, kk, 's10-kp-0001', { outcome: 'discrepancy', details: { diffMilli: -3000 } }));
  ck(kr.ok === true && kr.data.caseState === 'open', 'keeper 提交差异 -3 吨成功，案例仍 open：' + JSON.stringify(kr).slice(0, 100));
  ck(bizOnly() === biz0, 'keeper 差异反馈后：库存、订单、计划、用户等原业务集合整体不变（不直接改库存）');
  ck((F.S.ai_trade_feedback || []).length === 1 && F.S.ai_trade_feedback[0].structuredResult.outcome === 'discrepancy' && F.S.ai_trade_feedback[0].structuredResult.details.diffMilli === -3000, '差异只落在 ai_trade_feedback（待领导/核实流程处理）');
  const bt = task('decide'), bk = await tok('B0', 'tradeDecide', bt);
  const br = await send('B0', ev('tradeDecide', bt, bk, 's10-dc-0001', { decision: 'approve', scenarioId: 'sell_now', reason: '同意经营安排', expectedCaseRev: cs0().rev }));
  ck(br.ok === true && cs0().state === 'approved', '领导批准经营安排：案例 approved：' + JSON.stringify(br).slice(0, 100));
  ck(bizOnly() === biz0, '领导批准后原业务集合仍整体不变——计划 PL1 保持 pending，批准≠原计划审批');
  ck(F.S.plans[0].status === 'pending' && !F.S.plans[0].approvedBy, '计划 PL1 状态与审批人未被动');
  ck(!(cs0().decision && /plan|order|approval|purchase|quote|outbound/i.test(Object.keys(cs0().decision).join())), '案例决定里没有指向原单审批／采购／报价／出库的字段：' + Object.keys(cs0().decision || {}).join(','));
  const BIZ_ACTIONS = ['createOrder', 'createPlan', 'approvePlan', 'purchase', 'outbound', 'submitQuote', 'adjustStock'];
  ck(!BIZ_ACTIONS.some(a => (M('index.js').HANDLERS || {})[a]), 'aitrade 的处理器里没有采购／报价／出库／库存类 action——提醒只通知，不自动执行');
});
module.exports = { cases: cases };
