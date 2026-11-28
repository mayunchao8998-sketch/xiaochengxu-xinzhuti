// 演练五十 · 2026-09-06 全链路抓 bug：提计划→审批建单→导出→闻喜库传实发件数→业务经理开结算。
// 重点：闻喜库件数一致→开结算卡口真打通、开得出；不符→开不了、库管上传盖章单订正后才开得出。
const { load, S, as, stub } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' }
  ];
  S.orders = [
    { _id: 'in1', code: 'RK20260813-01', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
      items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260.30 }], totalWeight: 260.30, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const truck = (no, id) => ({ truckNo: no, driver: '王泽', driverPhone: '13850000002', driverIdNo: id || '142522199001011234',
  rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] });

async function makeOrder(no, idno, scheme) {
  let r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: scheme, channel: 'external', customerName: '山西立昂', trucks: [truck(no, idno)] });
  if (!r.ok) throw new Error('submit ' + scheme + ' 失败:' + r.msg);
  const plan = S.plans[S.plans.length - 1];
  r = await call('o-b', { action: 'reviewPlan', id: plan._id, pass: true });
  if (!r.ok) throw new Error('review ' + scheme + ' 失败:' + r.msg);
  const oid = (r.data && (r.data.orderId || (r.data.orderIds || [])[0]));
  await call('o-k', { action: 'markPlanExported', id: oid });
  return S.orders.find(o => o._id === oid);
}

(async function () {
  console.log('\n======== 全链路：一致 → 开结算成 ========');
  seed();
  let o1 = await makeOrder('晋LC4355', '142522199001011234', 'F-A');
  ok(o1 && o1.exported === true && o1.wxStatus === 'pending', 'A 单已导出、待闻喜库上传');
  // 闻喜库传：实发件数=计划 9 件
  let r = await call('o-w', { action: 'uploadWenxiBill', id: o1._id, truck: '晋LC4355',
    bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  o1 = S.orders.find(o => o._id === o1._id);
  ok(r.ok && r.data.allDone === true && r.data.mismatch === false, 'A 闻喜库传齐、件数一致');
  ok(o1.wxStatus === 'kconfirm', 'A wxStatus=kconfirm（闻喜传齐、等库管确认）');
  ok(Array.isArray(o1.warehouseBills) && o1.warehouseBills.length === 1, 'A 实发写进 warehouseBills（卡口应已解锁）');
  ok(stub.__sent().some(x => x.api === 'subscribeMessage.send' && x.arg.touser === 'o-s'), 'A 传齐推送业务经理');
  r = await call('o-k', { action: 'keeperConfirmBill', id: o1._id });   // 09-06 库管确认闸
  ok(r.ok, 'A 库管确认无误'); o1 = S.orders.find(o => o._id === o1._id);
  ok(o1.wxStatus === 'done', 'A 确认后 wxStatus=done');
  // 业务经理开结算 —— 这一步过，才证明卡口真打通
  r = await call('o-s', { action: 'issueSaleBill', id: o1._id, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3200 }] });
  ok(r.ok === true, 'A 业务经理开销售结算：成（卡口打通）：' + (r.ok ? '' : r.msg));
  o1 = S.orders.find(o => o._id === o1._id);
  ok(o1.saleSettleStatus === 'settled', 'A 已结算');

  console.log('\n======== 全链路：不符 → 闻喜库照片自动当出库单 → 库管只确认 → 成（2026-09-16 改）========');
  let o2 = await makeOrder('晋LB2233', '142522199001015678', 'F-B');
  // 闻喜库传：实发 8 件 ≠ 计划 9 件。新规则：照片直接当出库单，实发折进 items，只标 mismatch，不再打回重传。
  r = await call('o-w', { action: 'uploadWenxiBill', id: o2._id, truck: '晋LB2233',
    bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ14×9000', pieces: 8 }] });
  o2 = S.orders.find(o => o._id === o2._id);
  ok(r.ok && r.data.mismatch === true && o2.wxStatus === 'kconfirm', 'B 件数不符 → 仍写卡口、只标 mismatch、待库管确认（不再 recheck 打回）');
  ok(Array.isArray(o2.warehouseBills) && o2.warehouseBills.length === 1 && o2.warehouseBills[0].fromWenxi === true,
     'B 闻喜库照片自动写进 warehouseBills（库管不必再传一次）');
  ok(Math.abs(o2.items[0].weight - 20.824) < 0.001, 'B 实发 8 件已折进 items：20.824 吨（8×2.603），实得 ' + o2.items[0].weight);
  // 库管还没确认，业务经理开结算应被「等库管确认」拦
  r = await call('o-s', { action: 'issueSaleBill', id: o2._id, rows: [{ spec: 'Φ14×9000', weight: 20.824, price: 3200 }] });
  ok(r.ok === false && /确认/.test(r.msg || ''), 'B 库管没确认前，开结算被拦：' + (r.msg || ''));
  // 库管只需「确认无误」——不再上传第二次
  r = await call('o-k', { action: 'keeperConfirmBill', id: o2._id });
  o2 = S.orders.find(o => o._id === o2._id);
  ok(r.ok === true && o2.wbConfirmed === true, 'B 库管一步确认（不再重复上传盖章单）：' + (r.ok ? 'ok' : r.msg));
  r = await call('o-s', { action: 'issueSaleBill', id: o2._id, rows: [{ spec: 'Φ14×9000', weight: 20.824, price: 3200 }] });
  ok(r.ok === true, 'B 确认后开结算：成：' + (r.ok ? '' : r.msg));

  console.log(bad === 0 ? '\n✅ 全链路全部通过' : ('\n❌ ' + bad + ' 处未过'));
  process.exit(bad === 0 ? 0 : 1);
})();
