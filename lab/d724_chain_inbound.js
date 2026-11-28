'use strict';
// d724 · V1-5 链路⑤：入库与核对
//   库管登记入库 → 库存即增（看板入库吨＝入库单合计；客户可见余量跟着加）→ 库管带凭证核实 → 物采回填采购结算价
//   → 同车同日同吨 30 分钟内重复登记被拦 → 入库单作废走申请、领导批了才剔除。
//   「录入时间 / 最近录入」（实施计划 3.9）：createTime 由服务端写、客户端带的不认；业务日期 date 照填；qOrders 把两者都带给内部岗；
//   qLastIn（最近入库日）只给领导、运维、物采，作废的不算。
//   每步核单据状态、库存台账、越权岗全拒且库不变。
const C = require('./v15chain');
const { S, ok, call, seed, denyAll, finish } = C;
const SPEC = 'Φ18×9000';
const inOrder = (truck, w, pcs, date, extra) => Object.assign({ mode: 'in', stockOwner: '', date: date || '2026-09-20', party: 'FAKE_钢厂', truck: truck, grade: 'HRB400E',
  items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: pcs }] }, extra || {});
const order = id => S.orders.find(o => o._id === id);
async function inW() { const r = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }); return Math.round((((r.data.specAgg || []).find(x => x._id === SPEC)) || { inW: 0 }).inW * 1000) / 1000; }
const docIn = () => Math.round(S.orders.filter(o => o.mode === 'in' && !o.voided).reduce((s, o) => s + (o.items || []).filter(x => x.spec === SPEC).reduce((t, x) => t + Number(x.weight || 0), 0), 0) * 1000) / 1000;
async function guestLeft() { const r = await call('FAKE_guest', { action: 'qGuestStock' }); const x = ((r.data || {}).specs || []).find(s => s.spec === SPEC); return x ? Math.round(x.left * 1000) / 1000 : 0; }
async function same(label) { const b = await inW(); ok(b === docIn() && await guestLeft() === docIn(), label + '：看板入库吨 ' + b + ' = 客户可见余量 = 未作废入库单合计 ' + docIn()); }
const lastIn = async who => { const r = await call(who, { action: 'qLastIn' }); return r.ok ? r.data.date : null; };
(async () => {
  console.log('\n【d724】入库与核对');
  seed(s => { s.orders = []; });
  let r;
  await same('入库前');

  console.log('\n① 登记入库（只库管）');
  const FAKE_CT = new Date('2020-01-01T00:00:00Z');
  const add1 = { action: 'addOrder', order: inOrder('FAKE_车A', 36.442, 14, '2026-09-20', { createTime: FAKE_CT, operator: 'FAKE_冒名', verified: true }) };
  await denyAll(add1, ['FAKE_keeper', 'FAKE_admin'], '登记入库单（库管；运维顶班）');
  const t0 = Date.now();
  r = await call('FAKE_keeper', add1);
  ok(r.ok && /^RK/.test(r.data.code || ''), '库管登记：成、给 RK 号　' + (r.msg || r.data.code));
  const id1 = r.data.id;
  const o1 = order(id1);
  const ct = new Date(o1.createTime).getTime();
  ok(ct >= t0 - 1000 && ct <= Date.now() + 1000, '录入时间由服务端写（客户端带的 2020 年不认）');
  ok(o1.date === '2026-09-20', '业务日期照填 2026-09-20，与录入时间分开');
  ok(o1.operator === C.NAME_OF.FAKE_keeper && o1.verified === false, '登记人记本人、没带凭证不算已核实（客户端带的不认）');
  ok(!o1.orgUnit, '入库单不挂单位（归公司领导）');
  await same('登记后');

  console.log('\n② 录入时间与最近入库日');
  r = await call('FAKE_keeper', { action: 'qOrders' });
  const row1 = r.ok && r.data.find(x => x._id === id1);
  ok(row1 && row1.date === '2026-09-20' && row1.createTime && new Date(row1.createTime).getTime() === ct, '单据列表同时带业务日期与录入时间');
  ok(await lastIn('FAKE_boss') === '2026-09-20' && await lastIn('FAKE_purchase') === '2026-09-20' && await lastIn('FAKE_admin') === '2026-09-20', '最近入库日：公司领导、物采、运维都是 2026-09-20');
  ok(await lastIn('FAKE_sales') === null && await lastIn('FAKE_keeper') === null, '业务经理、库管不给（指导价归物采）');
  ok(await lastIn('FAKE_bossU') === '', '分公司领导：入库不挂单位，本单位没有入库就不给日期');
  ok(await lastIn('FAKE_guest') === null && await lastIn('FAKE_wenxi') === null, '客户、闻喜库不给');

  console.log('\n③ 重复登记与补录');
  r = await call('FAKE_keeper', { action: 'addOrder', order: inOrder('FAKE_车A', 36.442, 14) });
  ok(!r.ok && /刚登记过/.test(r.msg || '') && S.orders.filter(o => o.mode === 'in').length === 1, '同车同日同吨 30 分钟内再登记被拦、不多建');
  r = await call('FAKE_keeper', { action: 'addOrder', order: inOrder('FAKE_车B', 20, 8, '2026-09-18') });
  const id2 = r.data && r.data.id;
  ok(r.ok, '补录一张更早业务日期的（09-18）');
  ok(await lastIn('FAKE_boss') === '2026-09-20', '最近入库日按业务日期取最大，补录早日期的不改它');
  await same('两张入库后');

  console.log('\n④ 核实到货（库管带凭证）');
  await denyAll({ action: 'verifyOrder', id: id1, photo: 'cloud://env/FAKE_r.jpg' }, ['FAKE_keeper', 'FAKE_admin'], '核实到货（库管；运维顶班）');
  r = await call('FAKE_keeper', { action: 'verifyOrder', id: id1, photo: 'FAKE_不是云存储' });
  ok(!r.ok && order(id1).verified === false, '没有云存储凭证被拒');
  r = await call('FAKE_keeper', { action: 'verifyOrder', id: id1, photo: 'cloud://env/FAKE_r.jpg' });
  ok(r.ok && order(id1).verified === true && order(id1).verifyBy === C.NAME_OF.FAKE_keeper, '带凭证核实：已核实、记核实人');

  console.log('\n⑤ 采购结算价（只物采）');
  await denyAll({ action: 'settleItem', id: id1, idx: 0, price: 3022 }, ['FAKE_purchase', 'FAKE_admin'], '回填采购结算价');
  r = await call('FAKE_purchase', { action: 'settleItem', id: id1, idx: 0, price: 3022 });
  ok(r.ok && order(id1).settleStatus === 'settled', '物采回填：整单已结算');
  ok(Math.abs(order(id1).totalCost - 36.442 * 3022) < 1, '采购成本＝36.442×3022：' + order(id1).totalCost);
  await same('结算后（结算不动吨）');

  console.log('\n⑥ 作废入库单：申请 → 领导批了才剔除');
  const vq = { action: 'applyRequest', orderId: id2, type: 'void', reason: 'FAKE_重复录' };
  r = await call('FAKE_sales', vq);
  ok(!r.ok, '业务经理不能对入库单发起作废：' + r.msg);
  r = await call('FAKE_guest', vq);
  ok(!r.ok, '客户不能发起');
  r = await call('FAKE_keeper', vq);
  const rq = S.requests[S.requests.length - 1];
  ok(r.ok && rq && rq.status === 'pending' && order(id2).voided !== true, '库管申请作废，批前不动　' + (r.msg || ''));
  await same('申请作废未批');
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(!r.ok && order(id2).voided !== true, '分公司领导批不了入库单（归公司领导）：' + r.msg);
  r = await call('FAKE_boss', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(r.ok && order(id2).voided === true, '公司领导批准 → 作废　' + (r.msg || ''));
  await same('作废后');
  ok(await lastIn('FAKE_boss') === '2026-09-20', '最近入库日不受作废那张影响');

  console.log('\n⑦ 最近入库日跟着新登记走');
  r = await call('FAKE_keeper', { action: 'addOrder', order: inOrder('FAKE_车C', 10, 4, '2026-09-25') });
  ok(r.ok && await lastIn('FAKE_purchase') === '2026-09-25', '新登记 09-25 → 最近入库日 09-25');
  r = await call('FAKE_keeper', { action: 'addOrder', order: inOrder('FAKE_车D', 10, 4, '2026-02-30') });
  ok(!r.ok, '不存在的业务日期被拒：' + r.msg);
  await same('收尾');
  finish('d724');
})().catch(e => { console.error(e); process.exit(2); });
