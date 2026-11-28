// AI 贸易 · 分公司/科室领导不是全公司、不是公司决策人（2026-10-03 审核返修③④，D9 第 3 条）
//   ③ auth：单位领导 scopeKey＝unit:<单位>，不再 role:boss；profitAdapter 不给 inScope → SCOPE_UNRESOLVED（不默认全公司）
//   ④ 决定类任务：派发（recipients.resolve）、转交目标（tradeAssign）、分派人本身、拍板（tradeDecide 再核一次）都排除单位领导
'use strict';
const path = require('path');
const F = require('./fixtures');
const S = F.S;
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';

async function actorOf(uid) { const r = await M('auth.js').resolveActor('oT-' + uid); if (!r.actor) throw new Error('actor ' + uid + ' ' + JSON.stringify(r.error)); return r.actor; }
function cfgOf() { return S.ai_trade_config.find(d => d._id === 'CONFIG'); }
function cand() {
  return { type: 'stock_age', priorityClass: 'ordinary', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-U1', ownerScope: 'company',
    material: { ageDays: 40, qtyMilli: 10000000 }, facts: { asOfBJ: '2026-10-03', ageDays: 40 },
    scenarios: [{ id: 'hold' }, { id: 'sell' }], sourceManifest: [], calculationVersion: null, policyVersion: 'fixture-1', configRev: 1,
    needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'keeper' }] };
}
const up = c => M('store.js').upsertCase(c, { cfg: cfgOf(), users: S.users });
const taskOf = (uid, kind) => (S.ai_trade_tasks || []).find(t => t.userId === uid && (!kind || t.taskKind === kind));
function fresh2(resp) { F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ responsibility: resp }); }

T('U01', '单位领导范围是本单位，不是全公司（返修③）', async ck => {
  F.fresh();
  const b0 = await actorOf('B0'), b3 = await actorOf('B3'), a1 = await actorOf('A1');
  ck(b0.scopeKey === 'role:boss' && a1.scopeKey === 'role:admin', '公司领导 role:boss、运维 role:admin（全公司）');
  ck(b3.scopeKey === 'unit:集采分公司', '集采分公司领导 scopeKey＝' + b3.scopeKey);
  const srcs = { orders: { complete: true, stable: true, rows: [] }, prices: { complete: true, stable: true, rows: [] } };
  const r = await M('profit.js').actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: b3.scopeKey }, { sources: srcs });
  ck(r.ready === false && r.code === 'SCOPE_UNRESOLVED', '单位领导不给 inScope 调 profitAdapter → ' + r.code + '（不按全公司出）');
  // 返修 E：调用方把 scope 写错成 role:boss，但带了 actor——按人核，单位领导、带 unitScope、非领导岗一律不算全公司；公司领导、运维照出
  const pa = (scope, actor) => M('profit.js').actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: scope }, { sources: srcs, actor: actor });
  const e1 = await pa('role:boss', b3), e2 = await pa('role:admin', Object.assign({}, a1, { unitScope: '集采分公司' })), e3 = await pa('role:boss', { role: 'sales', orgUnit: '' });
  ck(e1.code === 'SCOPE_UNRESOLVED' && e2.code === 'SCOPE_UNRESOLVED' && e3.code === 'SCOPE_UNRESOLVED', 'scope 写 role:boss 带单位领导 actor → ' + e1.code + '；带 unitScope → ' + e2.code + '；业务岗 → ' + e3.code);
  const f1 = await pa('role:boss', b0), f2 = await pa('role:admin', a1);
  ck(f1.code !== 'SCOPE_UNRESOLVED' && f2.code !== 'SCOPE_UNRESOLVED', '公司领导、运维带 actor 照按全公司（' + f1.code + '、' + f2.code + '）');
  // 2026-10-03 审核 1640 甲：贸易分公司领导＝公司领导（FULL_UNITS）——scopeKey role:boss、按人核算全公司；审核 1635 K2：全公司口径漏传 actor 不出
  const b4 = await actorOf('B4');
  ck(b4.scopeKey === 'role:boss', '贸易分公司领导 scopeKey＝' + b4.scopeKey);
  const g1 = await pa('role:boss', b4), g0 = await pa('role:boss', b0), g2 = await pa('role:boss', undefined);
  ck(g1.code !== 'SCOPE_UNRESOLVED' && JSON.stringify(g1) === JSON.stringify(g0), '贸易分公司领导带 actor 与公司领导输出逐字节一致（' + g1.code + '）');
  ck(g2.code === 'SCOPE_UNRESOLVED', 'role:boss 不带 actor → ' + g2.code);
});

T('U02', '决定类任务不派给、不转给单位领导；单位领导不能分派、不能拍板（返修④）', async ck => {
  // 配置里误把单位领导写进公司决策人：派发时剔掉
  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0', 'U-B3'] });
  const rs = M('recipients.js').resolve([{ taskKind: 'decide', role: 'boss' }], cfgOf(), S.users);
  ck(rs.length === 1 && rs[0].userId === 'U-B0', '决策人名单里有 B3（集采分公司领导）：只派给 B0（' + rs.map(x => x.userId).join('、') + '）');
  // 2026-10-03 审核 1640 甲：贸易分公司领导＝公司领导，写进决策人照派
  const rs4 = M('recipients.js').resolve([{ taskKind: 'decide', role: 'boss' }], Object.assign({}, cfgOf(), { responsibility: { purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B3', 'U-B4'] } }), S.users);
  ck(rs4.length === 1 && rs4[0].userId === 'U-B4', '决策人 B3＋B4：只派给 B4（贸易分公司领导）（' + rs4.map(x => x.userId).join('、') + '）');
  await up(cand());
  ck(!taskOf('U-B3', 'decide') && !!taskOf('U-B0', 'decide'), '写库后 B3 没有决定任务');
  // 转交目标是单位领导 → 拒
  const t = taskOf('U-B0', 'decide'), ad = await actorOf('A1');
  const cs = (S.ai_trade_cases || []).find(c => c._id === t.caseId);
  const tk = M('token.js').issue(ad, { action: 'tradeAssign', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation });
  const ra = await M('feedback.js').assign(ad, { taskId: t._id, targetUserId: 'U-B3', reason: '合成：转交', reqId: 'req-unit-asg1', bizKey: tk.bizKey, expectedRev: t.rev, actionToken: tk.actionToken }, { cfg: cfgOf() });
  ck(ra.ok === false && ra.code === 'ASSIGN_TARGET_INVALID', '运维把决定任务转给单位领导：' + ra.code);
  // 单位领导即使在名单里也不能分派
  const b3 = await actorOf('B3');
  const tk3 = M('token.js').issue(b3, { action: 'tradeAssign', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation });
  const rb = await M('feedback.js').assign(b3, { taskId: t._id, targetUserId: 'U-B1', reason: '合成：转交', reqId: 'req-unit-asg2', bizKey: tk3.bizKey, expectedRev: t.rev, actionToken: tk3.actionToken }, { cfg: cfgOf() });
  ck(rb.ok === false && rb.code === 'FORBIDDEN', '单位领导（名单里有）去分派：' + rb.code);
  // 旧任务落在一个后来调去单位的领导身上：拍板时再核一次 → 拒
  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0', 'U-B1'] });
  await up(cand());
  const t1 = taskOf('U-B1', 'decide');
  S.users.find(u => u._id === 'U-B1').orgUnit = '集采分公司';   // 模拟管理员把 B1 调去集采分公司
  const a1 = await actorOf('B1'), c1 = (S.ai_trade_cases || []).find(c => c._id === t1.caseId);
  const tkd = M('token.js').issue(a1, { action: 'tradeDecide', targetKind: 'task', targetId: t1._id, rev: t1.rev, caseRev: c1.rev, version: c1.currentVersion, generation: t1.generation });
  const rd = await M('feedback.js').decide(a1, { action: 'tradeDecide', taskId: t1._id, version: c1.currentVersion, decision: 'reject', reason: '合成', reqId: 'req-unit-dec1', bizKey: tkd.bizKey, expectedRev: t1.rev, expectedCaseRev: c1.rev, actionToken: tkd.actionToken }, { cfg: cfgOf() });
  ck(rd.ok === false && rd.code === 'TASK_NOT_FOUND', '调去单位后拿新令牌拍板：' + rd.code);
  // 名单里撤掉的公司领导也不能再拍
  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0', 'U-B2'] });
  await up(cand());
  const t2 = taskOf('U-B2', 'decide'); cfgOf().responsibility.companyDeciders = ['U-B0'];
  const a2 = await actorOf('B2'), c2 = (S.ai_trade_cases || []).find(c => c._id === t2.caseId);
  const tk2 = M('token.js').issue(a2, { action: 'tradeDecide', targetKind: 'task', targetId: t2._id, rev: t2.rev, caseRev: c2.rev, version: c2.currentVersion, generation: t2.generation });
  const r2 = await M('feedback.js').decide(a2, { action: 'tradeDecide', taskId: t2._id, version: c2.currentVersion, decision: 'reject', reason: '合成', reqId: 'req-unit-dec2', bizKey: tk2.bizKey, expectedRev: t2.rev, expectedCaseRev: c2.rev, actionToken: tk2.actionToken }, { cfg: cfgOf() });
  ck(r2.ok === false && r2.code === 'TASK_NOT_YOURS', '名单里撤掉后拍板：' + r2.code);
});

module.exports = { cases: cases };
