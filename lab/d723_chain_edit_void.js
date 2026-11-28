'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：自营账主线链路，客户与本单位人员归非寄存分公司（寄存单位客户走预付额度账）
// d723 · V1-5 链路④：改单、撤单
//   ① 客户自己改 / 撤（业务经理没确认前）：只本公司能动，撤了不占货
//   ② 待审批计划改数：申请 → 批前不动 → 驳回不动、原因落库 → 再申请 → 批准才改、占货跟着变
//   ③ 已批准计划改抬头：批准后计划与出库单同步
//   ④ 已批准计划作废：出库单作废、看板出库吨退回
//   ⑤ 客户申请撤回：领导批了才作废
//   ⑥ 已结算的撤不了；同一张计划两条待审申请不许并存
//   每一步核：计划/申请/出库单状态、看板出库吨＝未作废出库单合计、提醒收件人、越权岗全拒且库不变。
const C = require('./v15chain');
const { S, ok, call, seed: seed0, denyAll, sentReset, sentNew, to, pageExists, finish } = C;
function seed() { seed0(); require('./lossfix').inject(); }   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const SPEC = 'Φ14×9000';
const plan = id => S.plans.find(p => p._id === id);
const order = id => S.orders.find(o => o._id === id);
const lastReq = () => S.requests[S.requests.length - 1];
const truck = (w, price) => ({ truckNo: 'FAKE_车1', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件',
  rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 9, weight: w, quotePrice: price || 3250 }] });
const docOut = () => Math.round(S.orders.filter(o => o.mode === 'out' && !o.voided).reduce((s, o) => s + (o.items || []).filter(x => x.spec === SPEC).reduce((t, x) => t + Number(x.weight || 0), 0), 0) * 1000) / 1000;
async function boardOut() { const r = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }); return Math.round((((r.data.specAgg || []).find(x => x._id === SPEC)) || { outW: 0 }).outW * 1000) / 1000; }
async function same(label) { const b = await boardOut(); ok(b === docOut(), label + '：看板出库吨 ' + b + ' = 未作废出库单合计 ' + docOut()); }
// 客户提 → 业务经理确认 → 待审批（客户名下、客户看得到的计划）
async function custPlan(name, w) {
  let r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: name, address: 'FAKE_地址', trucks: [truck(w)] });
  if (r && r.nearDup) r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: name, address: 'FAKE_地址', trucks: [truck(w)], dupOk: true });
  const id = r.data && r.data.id;
  await call('FAKE_sales', { action: 'confirmPlan', planId: id, projectName: name, address: 'FAKE_地址', salesManager: 'FAKE_人2', trucks: [truck(w)] });
  return id;
}
async function salesPlan(name, w) {
  let r = await call('FAKE_sales', { action: 'submitPlan', salesManager: 'FAKE_人2', customerName: 'FAKE_客户甲有限公司', projectName: name, address: 'FAKE_地址', trucks: [truck(w)] });
  if (r && r.nearDup) r = await call('FAKE_sales', { action: 'submitPlan', salesManager: 'FAKE_人2', customerName: 'FAKE_客户甲有限公司', projectName: name, address: 'FAKE_地址', trucks: [truck(w)], dupOk: true });
  return r.data && r.data.id;
}
(async () => {
  console.log('\n【d723】改单、撤单');
  seed(); sentReset();
  let r, got;

  console.log('\n① 客户自己改、撤（业务经理没确认前）');
  r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_自改', address: 'FAKE_地址', trucks: [truck(10)] });
  const p1 = r.data && r.data.id;
  ok(r.ok && plan(p1).status === 'customer_submitted', '客户提交');
  const upd = { action: 'updateMyPlan', planId: p1, projectName: 'FAKE_自改', address: 'FAKE_地址', trucks: [truck(12)] };
  await denyAll(upd, ['FAKE_guest', 'FAKE_admin'], '客户改自己的计划');
  r = await call('FAKE_guest', upd);
  ok(r.ok && Number(plan(p1).totalWeight) === 12, '客户改成 12 吨　' + (r.msg || ''));
  await denyAll({ action: 'cancelMyPlan', planId: p1, reason: 'FAKE_不要' }, ['FAKE_guest', 'FAKE_admin'], '客户撤自己的计划');
  r = await call('FAKE_guest', { action: 'cancelMyPlan', planId: p1, reason: 'FAKE_不要' });
  ok(r.ok && plan(p1).status === 'canceled', '客户撤回 → canceled');
  r = await call('FAKE_guest', { action: 'updateMyPlan', planId: p1, projectName: 'FAKE_自改', address: 'FAKE_地址', trucks: [truck(13)] });
  ok(!r.ok && Number(plan(p1).totalWeight) === 12, '撤了再改被拒');
  await same('客户撤回后');

  console.log('\n② 待审批计划改数（驳回 → 再申请 → 批准）');
  const p2 = await salesPlan('FAKE_待批改', 20);
  ok(p2 && plan(p2).status === 'pending', '业务经理提单待审批');
  sentNew();
  const ed = { action: 'applyPlanChange', planId: p2, type: 'edit', reason: 'FAKE_改数', changes: { trucks: [truck(15)] } };
  await denyAll(ed, ['FAKE_sales', 'FAKE_admin'], '申请改计划');
  r = await call('FAKE_sales', ed);
  ok(r.ok && lastReq().status === 'pending' && Number(plan(p2).totalWeight) === 20, '申请落库，批前计划仍 20 吨　' + (r.msg || ''));
  got = sentNew();
  ok(to(got).includes('FAKE_boss') && to(got).includes('FAKE_bossU') && !to(got).includes('FAKE_bossX'), '提醒公司领导和本单位领导（' + to(got).join('、') + '）');
  ok(got.every(x => pageExists(x.arg.page)), '提醒落地页存在');
  r = await call('FAKE_sales', ed);
  ok(!r.ok && S.requests.filter(q => q.planId === p2 && q.status === 'pending').length === 1, '同一张计划第二条待审申请被拒');
  const rq1 = lastReq()._id;
  await denyAll({ action: 'reviewRequest', id: rq1, pass: false, note: 'FAKE_不同意' }, ['FAKE_boss', 'FAKE_bossU', 'FAKE_admin'], '审改单申请');
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: rq1, pass: false, note: 'FAKE_不同意' });
  const q1 = S.requests.find(q => q._id === rq1);
  ok(r.ok && q1.status === 'rejected' && /FAKE_不同意/.test(q1.reviewNote || '') && Number(plan(p2).totalWeight) === 20, '驳回：申请 rejected、原因落库、计划不动');
  r = await call('FAKE_sales', ed);
  const rq2 = lastReq()._id;
  ok(r.ok && rq2 !== rq1, '驳回后可再申请');
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: rq2, pass: true });
  ok(r.ok && S.requests.find(q => q._id === rq2).status === 'approved' && Number(plan(p2).totalWeight) === 15, '批准：计划改成 15 吨　' + (r.msg || ''));
  r = await call('FAKE_boss', { action: 'reviewRequest', id: rq2, pass: true });
  ok(!r.ok, '已批的申请再批被拒');
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: p2, pass: true });
  ok(r.ok && plan(p2).status === 'approved' && order(plan(p2).orderId), '计划批准建出库单');
  ok(order(plan(p2).orderId).items[0].weight === 15, '出库单是改后的 15 吨');
  await same('改数批准、计划批准后');

  console.log('\n③ 已批准计划改抬头（地址）');
  const o2 = plan(p2).orderId;
  r = await call('FAKE_sales', { action: 'applyPlanChange', planId: p2, type: 'edit', reason: 'FAKE_改地址', changes: { head: { address: 'FAKE_新地址' } } });
  ok(r.ok && plan(p2).address === 'FAKE_地址', '申请改地址，批前不动　' + (r.msg || ''));
  r = await call('FAKE_boss', { action: 'reviewRequest', id: lastReq()._id, pass: true });
  ok(r.ok && plan(p2).address === 'FAKE_新地址', '批准后计划地址改了');
  ok(!order(o2).voided && order(o2).items[0].weight === 15, '出库单不动吨数');
  await same('改抬头后');

  console.log('\n④ 已批准计划作废 → 出库单作废、出库吨退回');
  sentNew();
  r = await call('FAKE_sales2', { action: 'applyPlanChange', planId: p2, type: 'void', reason: 'FAKE_作废' });
  ok(!r.ok, '外单位业务经理不能申请作废');
  r = await call('FAKE_guest', { action: 'applyPlanChange', planId: p2, type: 'void', reason: 'FAKE_作废' });
  ok(!r.ok, '客户不能走业务经理的作废申请');
  r = await call('FAKE_sales', { action: 'applyPlanChange', planId: p2, type: 'void', reason: 'FAKE_作废' });
  ok(r.ok && plan(p2).status === 'approved' && !order(o2).voided, '申请作废，批前不动');
  r = await call('FAKE_bossX', { action: 'reviewRequest', id: lastReq()._id, pass: true });
  ok(!r.ok && !order(o2).voided, '外单位领导批不了');
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: lastReq()._id, pass: true });
  ok(r.ok && plan(p2).status === 'canceled' && order(o2).voided === true, '批准：计划 canceled、出库单作废　' + (r.msg || ''));
  got = sentNew();
  ok(S.requests.find(q => q.planId === p2 && q.type === 'void').reviewBy, '申请记下批准人（发起人靠申请记录看结果）');
  console.log('  ℹ️ 现状：批准作废后订阅提醒只有申请时那一轮（' + to(got).join('、') + '），发起的业务经理收不到结果提醒——列缺口待定');
  await same('作废后');

  console.log('\n⑤ 客户申请撤回（已批准的单）');
  const p3 = await custPlan('FAKE_客撤', 8);
  r = await call('FAKE_boss', { action: 'reviewPlan', id: p3, pass: true });
  const o3 = plan(p3).orderId;
  ok(r.ok && o3, '另一张批准出单');
  const wd = { action: 'applyPlanWithdraw', planId: p3, reason: 'FAKE_客户不要了' };
  r = await call('FAKE_guest2', wd);
  ok(!r.ok && !S.requests.some(q => q.planId === p3), '别家客户撤不了、不建申请');
  r = await call('FAKE_guest', wd);
  ok(r.ok && lastReq().type === 'withdraw' && plan(p3).status === 'approved', '本公司客户申请撤回，批前不动　' + (r.msg || ''));
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: lastReq()._id, pass: true });
  ok(r.ok && plan(p3).status === 'canceled' && order(o3).voided === true, '批准：计划作废、出库单作废　' + (r.msg || ''));
  await same('客户撤回后');

  console.log('\n⑥ 已结算的撤不了');
  const p4 = await custPlan('FAKE_已结', 6);
  await call('FAKE_boss', { action: 'reviewPlan', id: p4, pass: true });
  const o4 = plan(p4).orderId;
  await call('FAKE_keeper', { action: 'markPlanExported', id: o4 });
  await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: o4, truck: 'FAKE_车1', bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 9 }] });
  await call('FAKE_keeper', { action: 'keeperConfirmBill', id: o4 });
  const w4 = order(o4).items.reduce((s, x) => s + Number(x.weight || 0), 0);
  r = await call('FAKE_sales', { action: 'issueSaleBill', id: o4, rows: [{ spec: SPEC, weight: w4, price: 3250 }] });
  ok(r.ok && order(o4).saleSettleStatus === 'settled', '走到结算　' + (r.msg || ''));
  const n0 = S.requests.length;
  r = await call('FAKE_guest', { action: 'applyPlanWithdraw', planId: p4, reason: 'FAKE_想撤' });
  ok(!r.ok && /结算/.test(r.msg || ''), '客户撤回被拒：' + r.msg);
  r = await call('FAKE_sales', { action: 'applyPlanChange', planId: p4, type: 'void', reason: 'FAKE_想撤' });
  ok(!r.ok && /结算/.test(r.msg || ''), '业务经理作废被拒：' + r.msg);
  ok(S.requests.length === n0 && !order(o4).voided, '不建申请、出库单不动');
  await same('结算后');
  finish('d723');
})().catch(e => { console.error(e); process.exit(2); });
