// d1500 · 2026-10-10 G1：业务经理拿入库采购价——单据列表口（qOrders、qBoot.orders，库存页批次成本、看板读的就是这两处）
//   a1 业务经理（公司领导单位）qOrders 取入库单：带 3122、带入库单号；qBoot.orders 同
//   a2 库存页批次成本：qBoot 里业务经理的入库单行 costPrice 为 3122（前端按它算批次成本）
//   a3 反证：库管 qOrders／qBoot 里没有 3122；客户（guest）调 qOrders 拒、里面没有 3122
//   a4 业务经理仍只拿自己名下的出库：业务乙的 TH-G2、客户乙、4567 不出现；业务甲自己的 3456 照有
// 用法：node lab/d1500_sales_inbound_cost_orders.js     撤修：D1500_REVERT=1
const C = require('./d1500_common'); const { seed, raw, has, ok } = C;
(async () => {
  seed(); let r = await raw('s', 'qOrders', {});
  ok('a1', r.ok && has(r, 3122) && has(r, 'RK-G1'), '业务经理 qOrders 有入库采购价 3122 与入库单号');
  seed(); r = await raw('s', 'qOrders', { modeIn: ['in', 'direct'], dateFrom: C.sh(-30), dateTo: C.today });
  ok('a1', r.ok && has(r, 3122), '业务经理按「入库」筛 qOrders 有 3122');
  seed(); r = await raw('s', 'qBoot', {});
  const bo = r.ok ? (r.data.orders || []) : [];
  const ib = bo.find(o => o.mode === 'in');
  ok('a2', r.ok && !!ib && ib.items[0].costPrice === 3122, '业务经理 qBoot.orders 的入库单行 costPrice＝3122（库存页批次成本取这里）');
  seed(); r = await raw('k', 'qOrders', {});
  ok('a3', r.ok && !has(r, 3122), '库管 qOrders 无 3122（反证）');
  seed(); r = await raw('k', 'qBoot', {});
  ok('a3', r.ok && !has(r, 3122) && !has(r, '"costPrice"'), '库管 qBoot 无 3122、无 costPrice（反证）');
  seed(); r = await raw('g', 'qOrders', {});
  ok('a3', !r.ok && !has(r, 3122), '客户调 qOrders 被拒、无 3122（反证）');
  seed(); r = await raw('s', 'qOrders', {});
  ok('a4', r.ok && has(r, 3456) && !has(r, 4567) && !has(r, 'TH-G2') && !has(r, '客户乙'), '业务经理仍只看自己名下出库（有 3456，无乙的 TH-G2／客户乙／4567）');
  C.done('d1500');
})();
