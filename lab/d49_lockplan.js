// ============ 演练四十九 · 2026-09-06 锁货锁价 ============
// 场景（马超 2026-09-06 定）：款到、暂不提货，先锁货锁价、不出提货单；
//   审批通过是「已锁·待提」，货和价锁死、且占库存（别人抢不走）；
//   客户要提时 issuePickup 出提货单，转入正常提货流程；
//   不提了可撤锁（作废申请→领导批），货放回。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司' }
  ];
  S.orders = [
    { _id: 'in1', code: 'RK20260813-01', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
      items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const row = (w, price) => ({ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 10, weight: w, quotePrice: price });

(async function () {
  console.log('\n======== 锁货锁价 ========');
  seed();

  // 1) 业务下锁货计划 50 吨（lockMode）
  let r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'L-01', channel: 'external', lockMode: true, rows: [row(50, 3200)] });
  ok(r.ok === true, '锁货计划 50 吨提交成功');
  const idL = S.plans[0] && S.plans[0]._id;
  ok(S.plans[0] && S.plans[0].status === 'pending' && S.plans[0].lockMode === true, '落 pending 且 lockMode=true');

  // 2) 领导审批通过 → locked，不建出库单
  r = await call('o-b', { action: 'reviewPlan', id: idL, pass: true });
  ok(r.ok === true && r.data && r.data.locked === true, '审批通过返回 locked');
  ok(S.plans[0].status === 'locked', '计划落 locked（已锁·待提）');
  ok(!S.plans[0].orderId, '没建出库单（orderId 空）');
  ok(S.orders.length === 1, 'orders 表没动（还是只有那张入库单）');

  // 3) 锁货占库存：再下 30 吨（50 锁 + 30 = 80 > 72.884）必须被拦
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'X-01', channel: 'external', rows: [row(30, 3200)] });
  ok(r.ok === false && /库存不够|库存不足/.test(r.msg || ''), '锁的 50 吨占住库存，新计划 30 吨被拦：' + (r.msg || ''));

  // 4) 客户视图现货：应扣掉锁货（可用 = 72.884 − 50 = 22.884），并另吐已锁 50
  //    （guest 需要一个 guest 用户；这里用业务查不到 guest 口径，改测服务端聚合是否含 locked——见第 3 步已证占库存）

  // 5) issuePickup 出提货单 → 建单、计划转 approved
  //    09-09 晚定：锁价时免司机，出提货单前必须补齐；只有提的人/对应业务经理能操作
  r = await call('o-k', { action: 'issuePickup', id: idL });
  ok(r.ok === false && r.msg === '无权限或不存在', '库管不能代出锁价单：' + (r.msg || ''));   /* 2026-09-24 C7 批 E4（口径审核员）：tableGate 读单后一律「无权限或不存在」 */
  r = await call('o-s', { action: 'issuePickup', id: idL });
  ok(r.ok === false && /先补齐司机/.test(r.msg || ''), '司机没齐不让出提货单：' + (r.msg || ''));
  r = await call('o-s', { action: 'fillLockTrucks', planId: idL, trucks: [{ truckNo: '晋A12345', driver: '张三', driverPhone: '13700000000', driverIdNo: '142729199001013917' }] });
  ok(r.ok === true && (!r.data.missing || r.data.missing.length === 0), '补齐司机：' + JSON.stringify(r.data || r.msg));
  r = await call('o-s', { action: 'issuePickup', id: idL });
  ok(r.ok === true, 'issuePickup 出提货单成功');
  ok(S.plans[0].status === 'approved' && !!S.plans[0].orderId, '锁货单转 approved 且挂上 orderId');
  ok(S.orders.length === 2, '建出了 1 张出库单');
  const ord = S.orders.find(o => o._id === S.plans[0].orderId);
  ok(ord && ord.mode === 'out' && Math.abs(ord.totalWeight - 50) < 0.01, '出库单 50 吨、mode=out');
  // 锁价带进单：销售单价应是锁的 3200
  ok(ord && (ord.items || []).every(it => Number(it.salePrice) === 3200), '锁的价 3200 带进出库单');

  // 6) 出提货后，锁货预留释放（货已成出库单）；此时物理已出 50、剩 22.884
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'Y-01', channel: 'external', rows: [row(20, 3200)] });
  ok(r.ok === true, '出提货后剩 22.884，新计划 20 吨放行');

  // ======== 撤锁：锁了又不提，作废申请→领导批→货放回 ========
  console.log('\n======== 撤锁放货 ========');
  seed();
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'L-02', channel: 'external', lockMode: true, rows: [row(60, 3200)] });
  const idL2 = S.plans[0] && S.plans[0]._id;
  r = await call('o-b', { action: 'reviewPlan', id: idL2, pass: true });
  ok(S.plans[0].status === 'locked', '锁货 60 吨已锁');
  // 锁着时新计划 20 吨被拦（60+20>72.884）
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'Z-01', channel: 'external', rows: [row(20, 3200)] });
  ok(r.ok === false, '锁着 60 吨时，新计划 20 吨被拦');
  // 撤锁：作废申请
  r = await call('o-s', { action: 'applyPlanChange', planId: idL2, type: 'void', reason: '客户不要了，撤锁' });
  ok(r.ok === true, '撤锁（作废申请）提交成功');
  const req = S.requests.find(x => x.planId === idL2);
  ok(!!req, '生成一条作废申请');
  // 领导批准作废
  r = await call('o-b', { action: 'reviewRequest', id: req._id, pass: true, signed: true });
  ok(r.ok === true, '领导批准撤锁');
  const pl2 = S.plans.find(p => p._id === idL2);
  ok(pl2 && pl2.status === 'canceled', '锁货单已作废');
  // 货放回：新计划 60 吨放行
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'W-01', channel: 'external', rows: [row(60, 3200)] });
  ok(r.ok === true, '撤锁后货放回，新计划 60 吨放行');

  console.log(bad === 0 ? '\n✅ 全部通过' : ('\n❌ ' + bad + ' 处未过'));
  process.exit(bad === 0 ? 0 : 1);
})();
