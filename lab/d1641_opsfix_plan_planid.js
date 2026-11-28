// d1641 · F1 路 2（P119 真故障）：多车次计划摊成一车一张卡，卡的 _id 是出库单号、计划号在 _planId；
// qPlanRepair 收的是计划号（planId → PLANS.doc）。card() 的 id、load() 去重、pick() 调 qPlanRepair 都要用 _planId || _id
const F = require('./_f1x');
const { loadApi } = F;
const FILE = 'miniprogram/pages/opsfix/plan.js';
const multi = (oid, k) => ({ _id: oid, _planId: 'PL1', schemeCode: 'P20261004-020', status: 'approved', issuing: true, orderId: oid, orderIds: ['ordM1', 'ordM2'], rows: [{ spec: 'Φ16×12000' }], totalWeight: 20 + k });
async function run(text) {
  const sent = [];
  const cfg = F.loadPage('miniprogram/pages/opsfix/plan.js'.replace('miniprogram/', ''), {
    'utils/api.js': { call: (a, d) => a === 'qPlans' ? Promise.resolve(d.status === 'approved' ? [multi('ordM1', 0), multi('ordM2', 1)] : []) : (sent.push([a, d]), Promise.resolve({ planId: d.planId, code: 'x', how: 'clearIssuing', why: '', rev: 1 })), alert() {} },
    'utils/submitFlow.js': { submitFlow: () => Promise.resolve({}) },
    'utils/role.js': { guardPage: () => true }, 'utils/specs.js': { specShort: s => s }, 'utils/stview.js': { short: () => '已批准' }, 'unitStock.js': { lite: () => false } }, text);
  const p = F.inst(cfg); p.onLoad(); await F.tick(); await F.tick();
  const n = p.data.list.length, id0 = p.data.list[0] && p.data.list[0].id;
  if (n) { p.pick({ currentTarget: { dataset: { i: 0 } } }); await F.tick(); }
  return { n, id0, sent };
}
(async function () {
  console.log('【d1641】修计划状态：多车次卡用计划号（_planId）');
  const cur = F.rd(FILE);
  const good = r => r.n === 1 && r.id0 === 'PL1' && r.sent.length === 1 && r.sent[0][1].planId === 'PL1';
  const r1 = await run(cur);
  F.ok(good(r1), '修后：同一计划两张车次卡去重成 1 张、id=计划号、pick 调 qPlanRepair 带计划号　' + JSON.stringify(r1));
  const und = cur.replace(/function pid\(p\) \{[^\n]*\}/, 'function pid(p) { return String((p && p._id) || \'\'); }');
  F.ok(und !== cur, '撤修改动到了 pid');
  const r2 = await run(und);
  F.ok(!good(r2), '撤修红：回到 _id 就是 2 张卡、id 是出库单号　' + JSON.stringify(r2));
  const r3 = await run(F.baseText(FILE));
  F.ok(!good(r3), '修前红（c0400557）：　' + JSON.stringify(r3));
  // 服务端确认：qPlanRepair 收计划号，收出库单号拿不到计划
  const { S, as } = require('./load');
  const api = loadApi();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [{ _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true }];
  S.plans = [{ _id: 'PL1', schemeCode: 'P-FAKE-1', status: 'approved', issuing: true, orderId: 'ordM1', orderIds: ['ordM1', 'ordM2'] }];
  S.orders = [{ _id: 'ordM1', code: 'CK-FAKE-1', planId: 'PL1' }, { _id: 'ordM2', code: 'CK-FAKE-2', planId: 'PL1' }];
  as('o-FAKEadmin'); let r = await api.main({ action: 'qPlanRepair', planId: 'PL1' });
  F.ok(r.ok && r.data.code === 'P-FAKE-1', '服务端 qPlanRepair 收计划号能查到：' + (r.ok ? r.data.code : r.msg));
  r = await api.main({ action: 'qPlanRepair', planId: 'ordM1' });
  F.ok(!r.ok, '收出库单号查不到（所以前端必须传计划号）：' + r.msg);
  F.done('d1641');
})().catch(e => { console.error(e); process.exit(2); });
