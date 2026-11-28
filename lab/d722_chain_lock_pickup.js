'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：自营账主线链路，客户与本单位人员归非寄存分公司（寄存单位客户走预付额度账）
// d722 · V1-5 链路③：锁货锁价 → 去提货（客户出单）→ 后续出库
//   核：计划状态（customer_submitted → pending → locked → approved）、占货口径（客户可见余量 / 看板出库吨 / 出库单三处对上）、
//   锁的价不随指导价变、任务索引当前环节（锁货＝去提货）、提醒、越权（别家客户、别单位经理、库管、闻喜库、采购）。
require('./clock_after_launch');
const C = require('./v15chain');
const { S, ok, call, seed, denyAll, sentReset, sentNew, to, finish } = C;
const SPEC = 'Φ16×9000';
const plan = id => S.plans.find(p => p._id === id);
const order = id => S.orders.find(o => o._id === id);
const left = async who => { const r = await call(who, { action: 'qGuestStock' }); const x = ((r.data || {}).specs || []).find(s => s.spec === SPEC); return x ? x.left : 0; };
async function outStock() { const r = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }); return ((r.data.specAgg || []).find(x => x._id === SPEC) || { outW: 0 }).outW; }
(async () => {
  console.log('\n【d722】锁货锁价 → 去提货');
  seed(s => {
    s.orders = [{ _id: 'FAKE_IN1', code: 'RK-FAKE-1', mode: 'in', date: '2026-09-01', voided: false, settleStatus: 'none', party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', pieces: 20, weight: 50 }], totalWeight: 50, logs: [] }];
    s.prices = [{ _id: 'D2026-09-19', date: '2026-09-19', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3100 }] }];
    s.config = [];
  });
  sentReset();
  let r;
  console.log('\n① 客户提锁价单（不填司机）');
  r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_锁', address: 'FAKE_地址', lockMode: true,
    trucks: [{ truckNo: '', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 12, weight: 30, quotePrice: 3350 }] }] });
  ok(r.ok, '提交　' + (r.msg || ''));
  const pid = r.data.id;
  ok(plan(pid).lockMode === true && plan(pid).status === 'customer_submitted', '锁价、待业务经理确认');
  ok(await left('FAKE_guest2') === 50, '提交不占货（别家客户仍见 50）');
  sentNew();

  console.log('\n② 业务经理确认、领导批锁');
  r = await call('FAKE_sales', { action: 'confirmPlan', planId: pid, projectName: 'FAKE_锁', address: 'FAKE_地址', salesManager: 'FAKE_人2', lockMode: true, trucks: plan(pid).trucks });
  ok(r.ok && plan(pid).status === 'pending', '确认后待审批　' + (r.msg || ''));
  sentNew();
  r = await call('FAKE_bossX', { action: 'reviewPlan', id: pid, pass: true });
  ok(!r.ok && plan(pid).status === 'pending', '外单位领导批不了');
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok && plan(pid).status === 'locked' && !plan(pid).orderId, '批准 → locked，不建出库单');
  ok(await outStock() === 0, '看板出库吨不动（锁货不是出库）');
  ok(await left('FAKE_guest2') === 20, '对外余量扣掉锁的 30 → 20');
  let got = sentNew();
  ok(to(got).includes('FAKE_guest') && to(got).includes('FAKE_sales'), '客户、业务经理收到已锁提醒（' + to(got).join('、') + '）');
  r = await call('FAKE_guest2', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_抢', address: 'FAKE_地址',
    trucks: [{ truckNo: 'FAKE_车2', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 10, weight: 25, quotePrice: 3300 }] }] });
  ok(!r.ok && /库存|现货/.test(r.msg || ''), '别家客户要 25 吨被拦：' + r.msg);
  r = await call('FAKE_guest', { action: 'qTaskIndex' });
  const row = r.ok && Object.values(r.data.groups).flatMap(g => g.rows || []).find(x => x.objectId === pid);
  ok(row && row.nextAction === 'issuePickup', '任务索引当前环节＝去提货　' + (row && row.nextAction));

  console.log('\n③ 越权与防呆');
  r = await call('FAKE_guest', { action: 'issuePickup', id: pid });
  ok(!r.ok && /补齐司机/.test(r.msg || ''), '没补司机不能出单：' + r.msg);
  const fill = { action: 'fillLockTrucks', planId: pid, trucks: [{ truckNo: 'FAKE_车1', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件',
    rows: plan(pid).trucks[0].rows }] };
  await denyAll(fill, ['FAKE_guest', 'FAKE_sales', 'FAKE_admin', 'FAKE_boss', 'FAKE_bossU'], '补司机车牌');
  r = await call('FAKE_sales', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: 'FAKE_改数', changes: {} });
  ok(!r.ok && /锁货单不支持改数/.test(r.msg || ''), '锁货单不能改数：' + r.msg);

  console.log('\n④ 指导价涨了，锁的价不变；补司机后去提货');
  S.prices.push({ _id: 'D2026-09-20', date: '2026-09-20', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3400 }] });
  r = await call('FAKE_guest', fill);
  ok(r.ok && plan(pid).trucks[0].truckNo, '客户补司机　' + (r.msg || ''));
  await denyAll({ action: 'issuePickup', id: pid }, ['FAKE_guest', 'FAKE_sales', 'FAKE_admin', 'FAKE_boss', 'FAKE_bossU'], '去提货出单');
  sentNew();
  r = await call('FAKE_guest', { action: 'issuePickup', id: pid });
  ok(r.ok, '客户出单　' + (r.msg || ''));
  const oid = plan(pid).orderId;
  const o = order(oid);
  ok(o && o.mode === 'out' && plan(pid).status === 'approved' && o.fromLock === true, '出库单建成、计划转 approved、标来自锁货');
  ok(o && o.items[0].salePrice === 3350, '售价是锁的 3350：' + (o && o.items[0].salePrice));
  ok(o && o.salesOpenid === 'FAKE_sales', '归属本单业务经理');
  ok(await outStock() === 30, '看板出库吨＝出库单 30');
  ok(await left('FAKE_guest2') === 20, '对外余量不变（锁的 30 转成出库 30）');
  got = sentNew();
  ok(to(got).includes('FAKE_keeper') && to(got).includes('FAKE_admin'), '出单提醒库管（' + to(got).join('、') + '）');
  r = await call('FAKE_guest', { action: 'issuePickup', id: pid });
  ok(!r.ok && S.orders.filter(x => x.mode === 'out').length === 1, '重复出单被拒、不多建');

  console.log('\n⑤ 后续出库一气走完');
  r = await call('FAKE_keeper', { action: 'markPlanExported', id: oid }); ok(r.ok, '库管导出');
  r = await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: oid, truck: 'FAKE_车1', bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 12 }] });
  ok(r.ok, '闻喜库拍四张填数　' + (r.msg || ''));
  r = await call('FAKE_keeper', { action: 'keeperConfirmBill', id: oid }); ok(r.ok, '库管确认');
  const w = Math.round(order(oid).items.reduce((s, x) => s + Number(x.weight || 0), 0) * 1000) / 1000;
  r = await call('FAKE_sales', { action: 'issueSaleBill', id: oid, rows: [{ spec: SPEC, weight: w, price: 3350 }] });
  ok(r.ok && order(oid).saleSettleStatus === 'settled', '按锁价结算　' + (r.msg || ''));
  ok(await outStock() === w, '看板出库吨＝实发 ' + w);

  console.log('\n⑥ 另一张锁货撤锁放货');
  r = await call('FAKE_sales', { action: 'submitPlan', salesManager: 'FAKE_人2', customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_锁2', address: 'FAKE_地址', lockMode: true,
    trucks: [{ truckNo: '', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 8, weight: 20, quotePrice: 3360 }] }] });
  const pid2 = r.data && r.data.id;
  r = await call('FAKE_boss', { action: 'reviewPlan', id: pid2, pass: true });
  ok(r.ok && plan(pid2).status === 'locked' && await left('FAKE_guest2') === 0, '锁满余量 0');
  r = await call('FAKE_sales2', { action: 'applyPlanChange', planId: pid2, type: 'void', reason: 'FAKE_不要了' });
  ok(!r.ok, '外单位业务经理不能申请撤锁');
  r = await call('FAKE_sales', { action: 'applyPlanChange', planId: pid2, type: 'void', reason: 'FAKE_不要了' });
  ok(r.ok && plan(pid2).status === 'locked', '申请撤锁，批前仍锁');
  const rq = S.requests[S.requests.length - 1];
  r = await call('FAKE_bossX', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(!r.ok && plan(pid2).status === 'locked', '外单位领导批不了');
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(r.ok && plan(pid2).status === 'canceled', '批准撤锁 → canceled　' + (r.msg || ''));
  ok(await left('FAKE_guest2') === 20, '货放回，余量 20');
  ok(await outStock() === w, '看板出库吨不受撤锁影响');
  finish('d722');
})().catch(e => { console.error(e); process.exit(2); });
