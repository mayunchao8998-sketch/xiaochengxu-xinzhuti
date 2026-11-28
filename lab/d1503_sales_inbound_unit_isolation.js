// d1503 · 2026-10-10 G1：隔离不放宽——单位、归属
//   d1 电商分公司业务经理：入库单归公司领导范围，qOrders／qOrderDoc／qFlow／导出流水里仍拿不到入库单、3122（原样不放宽）；自己名下出库照有
//   d2 业务乙看不到业务甲的出库与 3456（别人的客户、售价仍不给）；入库单双方都看得到
//   d3 分公司领导（原有隔离）qOrders 里入库单仍是裁过的（无 3122、无入库单号）
//   d4 物采 qOrders 仍只有入库、有 3122，出库行售价不给
// 用法：node lab/d1503_sales_inbound_unit_isolation.js     撤修：D1500_REVERT=1
const C = require('./d1500_common'); const { seed, raw, sheet, has, ok, U, S } = C;
(async () => {
  seed(); S.orders.find(o => o._id === 'o1').salesOpenid = 'o-e'; S.orders.find(o => o._id === 'o1').orgUnit = '电商分公司';
  let r = await raw('e', 'qOrders', {});
  ok('d1', r.ok && !has(r, 3122) && !has(r, 'RK-G1') && has(r, 3456), '分公司业务经理 qOrders 无入库单／3122，自己的出库 3456 照有');
  r = await raw('e', 'qOrderDoc', { id: 'i1' });
  ok('d1', !r.ok && !has(r, 3122), '分公司业务经理 qOrderDoc 取入库单仍拒');
  r = await raw('e', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  ok('d1', r.ok && !has(r, 3122) && !has(r, 'RK-G1'), '分公司业务经理 qFlow 无入库行／3122');
  r = await sheet('e', { type: 'flow', start: C.sh(-30), end: C.today });
  ok('d1', !r.err && r.txt.indexOf('3122') < 0 && r.txt.indexOf('RK-G1') < 0, '分公司业务经理导流水无入库行／3122');
  seed(); r = await raw('t', 'qOrders', {});
  ok('d2', r.ok && has(r, 3122) && has(r, 4567) && !has(r, 3456) && !has(r, 'TH-G1') && !has(r, '客户甲'), '业务乙 qOrders：有入库 3122、自己的 4567，无甲的 3456／TH-G1／客户甲');
  seed(); r = await raw('t', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  ok('d2', r.ok && has(r, 3122) && !has(r, 3456), '业务乙 qFlow 无甲的 3456');
  seed(); S.users.push({ _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }); U.be = S.users[S.users.length - 1];
  r = await raw('be', 'qOrders', {});
  ok('d3', r.ok && !has(r, 3122) && !has(r, 'RK-G1'), '分公司领导 qOrders 入库单仍裁过：无 3122、无入库单号（原隔离）');
  seed(); r = await raw('p', 'qOrders', {});
  ok('d4', r.ok && has(r, 3122) && !has(r, 3456) && !has(r, 4567), '物采 qOrders 照旧：有入库 3122，出库无售价');
  C.done('d1503');
})();
