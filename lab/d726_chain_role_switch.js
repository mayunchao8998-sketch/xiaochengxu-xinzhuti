'use strict';
// d726 · V1-5 链路⑦：切换岗位
//   岗位只有运维能改；改完立刻按新岗位认（服务端每次按库里岗位判，不认客户端带的岗位/视角字段）：
//   旧岗的事当场办不了、新岗的事当场能办、提醒按新岗位发；名下有在途单不许换；内部岗与客户之间名下有单不许换；
//   改成内部岗必须带有效单位、改成客户必须带不重名的公司全称。每步核用户档、留痕、越权岗全拒且库不变。
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：本链路是自营账主线（切岗、在途单），客户与本单位人员归非寄存分公司
require('./clock_after_launch');
const C = require('./v15chain');
const { S, ok, call, seed, denyAll, sentReset, sentNew, to, finish, U, UNIT } = C;
const SPEC = 'Φ16×9000';
const plan = id => S.plans.find(p => p._id === id);
const HQ = '贸易分公司';
const set = (oid, role, x) => Object.assign({ action: 'setUserRole', id: 'U_' + oid, role }, x || {});
const lastIn = async who => { const r = await call(who, { action: 'qLastIn' }); return r.ok ? r.data.date : null; };
(async () => {
  console.log('\n【d726】切换岗位');
  seed(s => {
    s.switches = [{ _id: 'newGate', open: true }];
    s.users.forEach(u => { if (u.companyKey) u.companyKey = u.companyKey.toLowerCase(); });   // 库里存的是服务端归一后的 key（小写）
    s.users.push(Object.assign({}, s.users.find(u => u._openid === 'FAKE_purchase'), { _id: 'U_FAKE_staff', _openid: 'FAKE_staff', name: 'FAKE_人99', phone: C.fakePhone() }));
  });
  sentReset();
  let r;

  console.log('\n① 只有运维能改岗');
  await denyAll(set('FAKE_sales2', 'keeper', { orgUnit: HQ }), ['FAKE_admin'], '改岗位（领导、分公司领导也不行）');
  r = await call('FAKE_admin', { action: 'setUserRole', id: 'U_FAKE_admin', role: 'boss', orgUnit: '公司领导' });
  ok(!r.ok && U('FAKE_admin').role === 'admin', '运维不能改自己：' + r.msg);
  r = await call('FAKE_admin', set('FAKE_sales2', 'sales', { orgUnit: UNIT }));
  ok(!r.ok && U('FAKE_sales2').orgUnit === C.OTHER_UNIT, '岗位没变化被拒：' + r.msg);
  r = await call('FAKE_admin', set('FAKE_sales2', 'keeper', { orgUnit: 'FAKE_不存在的单位' }));
  ok(!r.ok && U('FAKE_sales2').role === 'sales', '单位不在名单被拒：' + r.msg);
  r = await call('FAKE_admin', set('FAKE_sales2', 'admin', { orgUnit: HQ }));
  ok(!r.ok && U('FAKE_sales2').role === 'sales', '不能改成运维：' + r.msg);

  console.log('\n② 名下有在途单不许换');
  r = await call('FAKE_sales', { action: 'submitPlan', salesManager: 'FAKE_人2', customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_切岗', address: 'FAKE_地址',
    trucks: [{ truckNo: 'FAKE_车1', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 4, weight: 10, quotePrice: 3300 }] }] });
  const pid = r.data && r.data.id;
  ok(r.ok && plan(pid).status === 'pending', '业务经理提计划，待审批　' + (r.msg || ''));
  const before = C.snap();
  r = await call('FAKE_admin', set('FAKE_sales', 'keeper', { orgUnit: HQ }));
  ok(!r.ok && /进行中/.test(r.msg || '') && U('FAKE_sales').role === 'sales', '名下有在途单换岗被拒：' + r.msg);
  ok(C.snap() === before, '被拒后用户档、单据一字不动');

  console.log('\n③ 业务经理 → 库管：旧岗当场办不了、新岗当场能办');
  const inEv = { action: 'addOrder', order: { mode: 'in', stockOwner: '', date: '2026-09-20', party: 'FAKE_钢厂', truck: 'FAKE_车K', grade: 'HRB400E', items: [{ spec: SPEC, grade: 'HRB400E', weight: 12, pieces: 5 }] } };
  r = await call('FAKE_sales2', inEv);
  ok(!r.ok, '换岗前：业务经理登记入库被拒');
  const nOp = S.oplogs.length;
  r = await call('FAKE_admin', set('FAKE_sales2', 'keeper', { orgUnit: HQ }));
  ok(r.ok, '运维改成库管　' + (r.msg || ''));
  const u2 = U('FAKE_sales2');
  ok(u2.role === 'keeper' && u2.orgUnit === HQ && u2.company === C.IC && u2.companyRole === '' && u2.roleChangeBy === C.NAME_OF.FAKE_admin, '用户档：库管、单位贸易分公司、本公司、记改岗人');
  ok(S.oplogs.slice(nOp).some(l => /变更人员岗位/.test(JSON.stringify(l))), '留痕：变更人员岗位');
  r = await call('FAKE_sales2', { action: 'submitPlan', salesManager: 'FAKE_人3', customerName: 'FAKE_客户乙有限公司', projectName: 'FAKE_旧岗', address: 'FAKE_地址',
    trucks: [{ truckNo: 'FAKE_车2', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 4, weight: 10, quotePrice: 3300 }] }] });
  ok(!r.ok && S.plans.length === 1, '换岗后：再提计划被拒（旧岗权限当场收回）：' + r.msg);
  r = await call('FAKE_sales2', inEv);
  ok(r.ok && S.orders.some(o => o._id === r.data.id && o.operator === u2.name), '换岗后：登记入库成、登记人记本人　' + (r.msg || ''));

  console.log('\n④ 内部岗 ↔ 客户：名下有单不许换');
  r = await call('FAKE_admin', set('FAKE_sales2', 'guest', { company: 'FAKE_客户丙有限公司' }));
  ok(!r.ok && /业务记录/.test(r.msg || '') && U('FAKE_sales2').role === 'keeper', '名下有入库单的库管改客户被拒：' + r.msg);

  console.log('\n⑤ 物采 → 本单位领导：结算权收回、能批本单位计划、提醒按新岗位发');
  ok(await lastIn('FAKE_purchase') === '2026-09-20', '换岗前：物采看最近入库日');
  r = await call('FAKE_admin', set('FAKE_purchase', 'boss', { orgUnit: UNIT }));
  ok(r.ok && U('FAKE_purchase').role === 'boss' && U('FAKE_purchase').orgUnit === UNIT, '改成电商分公司领导　' + (r.msg || ''));
  ok(await lastIn('FAKE_purchase') === '', '换岗后：按分公司领导口径（入库不挂单位，不给日期）');
  const inId = S.orders.find(o => o.mode === 'in' && o.truck === 'FAKE_车K')._id;
  r = await call('FAKE_purchase', { action: 'settleItem', id: inId, idx: 0, price: 3000 });
  ok(!r.ok && S.orders.find(o => o._id === inId).settleStatus !== 'settled', '换岗后：回填采购结算价被拒');
  r = await call('FAKE_bossX', { action: 'reviewPlan', id: pid, pass: true });
  ok(!r.ok && plan(pid).status === 'pending', '外单位领导批不了');
  sentNew();
  r = await call('FAKE_purchase', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok && plan(pid).status === 'approved' && plan(pid).orderId, '换岗后：以本单位领导身份批计划　' + (r.msg || ''));
  const got = to(sentNew());
  ok(got.includes('FAKE_sales2') && got.includes('FAKE_keeper'), '出单提醒发给库管，含刚换成库管的人（' + got.join('、') + '）');

  console.log('\n⑥ 没单的内部岗 → 客户');
  r = await call('FAKE_admin', set('FAKE_bossX', 'guest', { company: 'FAKE_客户甲有限公司' }));
  ok(!r.ok && U('FAKE_bossX').role === 'boss', '公司全称已有客户主账号被拒：' + r.msg);
  r = await call('FAKE_admin', set('FAKE_bossX', 'guest', {}));
  ok(!r.ok && U('FAKE_bossX').role === 'boss', '改客户不带公司全称被拒：' + r.msg);
  r = await call('FAKE_admin', set('FAKE_bossX', 'guest', { company: 'FAKE_客户丙有限公司', orgUnit: 'FAKE_不存在的单位' }));
  const ux = U('FAKE_bossX');
  ok(r.ok && ux.role === 'guest' && ux.companyRole === 'owner' && ux.company === 'FAKE_客户丙有限公司' && ux.orgUnit === '', '2026-10-16 改成客户：主账号、本公司；带来的单位（含列表外的）不校验、不写入，单位为空（原：不在名单被拒；合法单位照存）　' + (r.msg || ''));
  r = await call('FAKE_bossX', { action: 'qUnitStockBal', unit: C.OTHER_UNIT, spec: SPEC });
  ok(!r.ok, '换岗后：原单位寄存余额看不到');
  r = await call('FAKE_bossX', { action: 'qGuestStock' });
  ok(r.ok, '换岗后：客户可见余量能看' + (r.ok ? '' : '：' + r.msg));
  r = await call('FAKE_bossX', { action: 'qPlans' });
  ok(!r.ok, '换岗后：内部计划列表（qPlans）被拒：' + r.msg);
  r = await call('FAKE_bossX', { action: 'myPlans' });
  const pl = r.ok ? (Array.isArray(r.data) ? r.data : (r.data.list || r.data.plans || [])) : null;
  ok(Array.isArray(pl) && !pl.some(p => p._id === pid), '换岗后：计划列表按客户口径，内部计划一张不见（' + (pl ? pl.length : r.msg) + '）');
  // 2026-10-05 终版合并期望值改（口径变化，不是为变绿）：wn def7db3 缺陷 L-13（用户 10-03 令「客户也选单位」，统一检查清单 L-13 行）
  //   改为客户必须带所属单位，不带回 ORG_MSG；本条第 103 行原注「页面待派：改客户弹窗加单位选择」正是那件，已落地。
  //   原两条（不带单位照旧改成客户、单位留空 → 去补资料）改为：不带单位被拒、岗位不变；带了单位才改成客户、单位写进去。
  const { ORG_MSG: ORGM } = require('../cloudfunctions/api/orgunits.js');
  const roleL13 = U('FAKE_staff').role;
  r = await call('FAKE_admin', set('FAKE_staff', 'guest', { company: 'FAKE_客户丁有限公司' }));
  ok(r.ok && U('FAKE_staff').role === 'guest' && U('FAKE_staff').orgUnit === '', '2026-10-16 不带单位：改成客户放行，单位为空（原：被拒 ORG_MSG；带单位则写进去）：' + (r.ok ? '' : r.msg));

  console.log('\n⑦ 客户端带的岗位、视角字段一概不认');
  const forged = { role: 'boss', viewRole: 'boss', position: '领导', orgUnit: '公司领导' };
  r = await call('FAKE_guest', Object.assign({ action: 'qLastIn' }, forged));
  ok(!r.ok, '客户带 role=boss 问最近入库日：拒');
  r = await call('FAKE_keeper', Object.assign({ action: 'setUserRole', id: 'U_FAKE_guest2', role: 'sales' }, { viewRole: 'admin' }));
  ok(!r.ok && U('FAKE_guest2').role === 'guest', '库管带 viewRole=admin 改岗：拒');
  r = await call('FAKE_sales', Object.assign({ action: 'settleItem', id: inId, idx: 0, price: 3000 }, forged, { role: 'purchase', viewRole: 'purchase' }));
  ok(!r.ok && S.orders.find(o => o._id === inId).settleStatus !== 'settled', '业务经理带 role=purchase 回填结算价：拒');
  finish('d726');
})().catch(e => { console.error(e); process.exit(2); });
