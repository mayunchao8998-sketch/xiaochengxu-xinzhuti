// ============ 演练 d4560 · 2026-11-07 问734 先锁量、后定价（仅锁量）正反证 ============
// 正证：开单价可空，「提交，只锁量」→ 待领导批 → 批准即核减库存 → 待定价（不占资金）→ 提交人补价 → 待领导确认价
//       → 确认价不再核减库存 → 补司机、出提货单照常。
// 反证：待定价不能补司机、不能提货；非提交人不能补价；确认价不重复核减库存；待确认价阶段也不能提货；
//       带价的锁货单仍走老路（不受影响）；驳回价后回到待定价、价清零。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const SPEC = 'Φ14×9000';

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-s2', _openid: 'o-s2', name: '另一位', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司' }
  ];
  S.orders = [
    { _id: 'in1', code: 'RK20260813-01', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
      items: [{ spec: SPEC, pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const row = (w, price) => ({ cat: '螺纹钢', spec: SPEC, pieces: 10, weight: w, quotePrice: price });
const submit = (who, code, rows, extra) => call(who, Object.assign({ action: 'submitPlan', salesManager: '杨晓锋', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: code, channel: 'external', lockMode: true, rows: rows }, extra || {}));
const truck = { truckNo: '晋A12345', driver: '张三', driverPhone: '13700000000', driverIdNo: '142729199001013917' };

const planOf = pid => S.plans.find(x => x._id === pid) || {};
(async function () {
  console.log('\n【d4560】问734 仅锁量');
  seed();

  console.log('\n① 单价空也能提，落「待定价」');
  let r = await submit('o-s', 'Q-01', [row(50, 0)]);
  ok(r.ok === true, '锁货单 50 吨、一个价都不填：能提交' + (r.ok ? '' : '：' + r.msg));
  let p = S.plans[0] || {};
  ok(p.status === 'pending' && p.lockMode === true && p.priceState === 'pending', '落待批 + 待定价标记（priceState=pending）');
  ok((p.rows || []).every(x => Number(x.quotePrice || 0) === 0), '整单不带价（行价全 0）→ 占用资金、毛利、亏损闸都读 0');
  const id = p._id;

  console.log('\n② 领导批准即核减库存（价还没定）');
  r = await call('o-b', { action: 'reviewPlan', id: id, pass: true });
  ok(r.ok === true && S.plans[0].status === 'locked' && S.plans[0].priceState === 'pending', '批准后已锁、仍待定价' + (r.ok ? '' : '：' + r.msg));
  r = await submit('o-s', 'Q-02', [row(30, 3200)], { lockMode: false });
  ok(r.ok === false && /库存不够|库存不足/.test(r.msg || ''), '锁的 50 吨已占库存：另提 30 吨被拦（结存 72.884）');

  console.log('\n③ 反证：待定价不能补司机、不能提货');
  r = await call('o-s', { action: 'fillLockTrucks', planId: id, trucks: [truck] });
  ok(r.ok === false, '待定价补司机被拦：' + (r.msg || ''));
  r = await call('o-s', { action: 'issuePickup', id: id });
  ok(r.ok === false && S.plans[0].status === 'locked' && !S.plans[0].orderId, '待定价出提货单被拦，计划仍 locked 无 orderId：' + (r.msg || ''));

  console.log('\n④ 反证：非提交人不能补价');
  r = await call('o-s2', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SPEC]: 3300 } });
  ok(r.ok === false && S.plans[0].priceState === 'pending', '别的业务经理补价被拦，状态没动：' + (r.msg || ''));
  r = await call('o-k', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SPEC]: 3300 } });
  ok(r.ok === false && S.plans[0].priceState === 'pending', '库管补价被拦：' + (r.msg || ''));
  r = await call('o-b', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SPEC]: 3300 } });
  ok(r.ok === false && S.plans[0].priceState === 'pending', '领导自己不替补价：' + (r.msg || ''));

  console.log('\n⑤ 正证：提交人补价 → 待领导确认价（价不全不收）');
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: {} });
  ok(r.ok === false && S.plans[0].priceState === 'pending', '一行价都不给：不收');
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SPEC]: 3300 } });
  ok(r.ok === true && S.plans[0].priceState === 'confirming', '补价成功，进待领导确认价' + (r.ok ? '' : '：' + r.msg));
  ok((S.plans[0].rows || []).every(x => Number(x.quotePrice) === 3300), '价写进了计划行');
  r = await call('o-s', { action: 'issuePickup', id: id });
  ok(r.ok === false && !S.plans[0].orderId, '待确认价阶段仍不能提货：' + (r.msg || ''));
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SPEC]: 3400 } });
  ok(r.ok === false && S.plans[0].priceState === 'confirming', '已补过不能重复补（防改价）');

  console.log('\n⑥ 反证：非领导不能确认价；驳回回到待定价且价清零');
  r = await call('o-s', { action: 'confirmPlanPrice', planId: id, seenRev: planOf(id).rev, pass: true });
  ok(r.ok === false && S.plans[0].priceState === 'confirming', '业务经理不能自己确认价：' + (r.msg || ''));
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id, seenRev: planOf(id).rev, pass: false, note: '价低了' });
  ok(r.ok === true && S.plans[0].priceState === 'pending' && (S.plans[0].rows || []).every(x => Number(x.quotePrice) === 0), '领导驳回：回待定价，行价清零');
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SPEC]: 3350 } });
  ok(r.ok === true && S.plans[0].priceState === 'confirming', '重新补价');

  console.log('\n⑦ 正证：确认价不重复核减库存');
  const ordersBefore = S.orders.length;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id, seenRev: planOf(id).rev, pass: true });
  ok(r.ok === true && !S.plans[0].priceState && S.plans[0].status === 'locked', '领导确认价：状态清空，仍是已锁' + (r.ok ? '' : '：' + r.msg));
  ok(S.orders.length === ordersBefore, '没建任何出库单（库存只在批准时占过一次）');
  r = await submit('o-s', 'Q-03', [row(22.8, 3300)], { lockMode: false });
  ok(r.ok === true, '结存 72.884 − 已锁 50 = 22.884：22.8 吨放行（确认价没再扣一次）' + (r.ok ? '' : '：' + r.msg));
  r = await submit('o-s', 'Q-04', [row(23, 3300)], { lockMode: false });
  ok(r.ok === false && /库存不够|库存不足/.test(r.msg || ''), '23 吨 > 22.884：被拦（库存没少扣）');
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id, seenRev: planOf(id).rev, pass: true });
  ok(r.ok === false, '已确认的不能再确认一遍');

  console.log('\n⑧ 价定下来后，补司机、出提货单照常');
  r = await call('o-s', { action: 'fillLockTrucks', planId: id, trucks: [truck] });
  ok(r.ok === true, '补司机放行' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-s', { action: 'issuePickup', id: id });
  ok(r.ok === true && !!S.plans.find(x => x._id === id).orderId, '出提货单成功' + (r.ok ? '' : '：' + r.msg));
  const ord = S.orders.find(o => o._id === S.plans.find(x => x._id === id).orderId);
  ok(ord && (ord.items || []).every(it => Number(it.salePrice) === 3350), '补的价 3350 带进出库单');

  console.log('\n⑨ 带价的锁货单不受影响');
  seed();
  r = await submit('o-s', 'P-01', [row(10, 3200)]);
  ok(r.ok === true && !S.plans[0].priceState, '带价提交：不进待定价');
  r = await call('o-b', { action: 'reviewPlan', id: S.plans[0]._id, pass: true });
  r = await call('o-s', { action: 'fillPlanPrice', planId: S.plans[0]._id, prices: { [SPEC]: 3300 } });
  ok(r.ok === false, '不是待定价的单：补价被拦（不能借此改已锁的价）');

  console.log(bad ? '\n❌ d4560 有 ' + bad + ' 处不对' : '\n✅ d4560 全部通过');
  process.exit(bad ? 1 : 0);
})();
