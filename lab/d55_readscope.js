// 演练五五：只读接口的角色隔离（2026-09-16 马超「角色隔离还是没做好」）
//
// 钉三条边界，全是「窗户开着」型漏洞——流水列表锁了，但取单据/台账/结算的接口没锁：
//   ① qOrderDoc 凭 id 取任意单据（IDOR）：物采开不了出库、业务经理开不了别人的、客户开不了任何单
//   ② qOrders / qLedger / qSettled 客户和闻喜库直接 callFunction 也拿不到（原来只判 isActive）
//   ③ 业务经理只能拿到自己的业务单，不能靠列表或详情看到别人单据
//
// 反面同样钉死（免得下次谁顺手收紧）：
//   · 采购成本对内部各岗一律保留——业务经理照样看得到（2026-08-31 定，报价要用，见 d29）
//   · 库存吨数（weight/inW/outW）人人可见
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u-boss', _openid: 'o-boss', name: '马总',   role: 'boss',     status: 'active' },
  { _id: 'u-keep', _openid: 'o-keep', name: '张库管', role: 'keeper',   status: 'active' },
  { _id: 'u-purc', _openid: 'o-purc', name: '刘物采', role: 'purchase', status: 'active' },
  { _id: 'u-s1',   _openid: 'o-s1',   name: '王甲',   role: 'sales',    status: 'active', orgUnit: '电商分公司' },
  { _id: 'u-s2',   _openid: 'o-s2',   name: '李乙',   role: 'sales',    status: 'active', orgUnit: '电商分公司' },
  { _id: 'u-cust', _openid: 'o-cust', name: '客户丙', role: 'guest',    status: 'active' },
  { _id: 'u-wx',   _openid: 'o-wx',   name: '闻喜库', role: 'wenxi',    status: 'active' }
];

// 出库单 A：王甲的客户；带售价，也带出库成本（COGS）
const OUT_A = { _id: 'OUT_A', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-001',
  party: '西安五创', phone: '13800000001', salesManager: '王甲', salesOpenid: 'o-s1', totalCost: 55000,
  items: [{ spec: 'Φ25×9000', weight: 20, salePrice: 3600, saleAmount: 72000, quotePrice: 3600,
            costPrice: 2750, costAmount: 55000 }] };
// 出库单 B：李乙的客户（对王甲来说是「别人的单」）
const OUT_B = { _id: 'OUT_B', mode: 'out', voided: false, date: '2026-09-11', code: 'SJTH-202609-002',
  party: '中铁十二局', phone: '13800000002', salesManager: '李乙', salesOpenid: 'o-s2', totalCost: 42000,
  items: [{ spec: 'Φ25×9000', weight: 15, salePrice: 3700, saleAmount: 55500, quotePrice: 3700,
            costPrice: 2800, costAmount: 42000 }] };
// 进货单 C：物采对建龙
const IN_C = { _id: 'IN_C', mode: 'in', voided: false, date: '2026-09-05', code: 'RK20260905-001',
  party: '山西建龙', totalCost: 99000,
  items: [{ spec: 'Φ25×9000', weight: 30, costPrice: 3300, costAmount: 99000, settled: true }] };
S.orders = [OUT_A, OUT_B, IN_C];
S.prices = []; S.plans = []; S.counters = []; S.requests = [];

const specOf = (rows, id) => (rows.find(o => o._id === id) || { items: [{}] }).items[0];

(async () => {
  console.log('\n【d55】只读接口的角色隔离');

  console.log('\n══ ① qOrderDoc 行级校验（堵 IDOR）══');
  ok(!(await call('o-cust', { action: 'qOrderDoc', id: 'OUT_A' })).ok, '客户开任意单被拒');
  ok(!(await call('o-wx',   { action: 'qOrderDoc', id: 'OUT_A' })).ok, '闻喜库开任意单被拒');
  ok(!(await call('o-purc', { action: 'qOrderDoc', id: 'OUT_A' })).ok, '物采开出库单被拒（那是业务那段）');
  ok( (await call('o-purc', { action: 'qOrderDoc', id: 'IN_C'  })).ok, '物采能开进货单');
  ok(!(await call('o-s1',   { action: 'qOrderDoc', id: 'OUT_B' })).ok, '业务经理不能开别人的出库单');
  ok(!(await call('o-s1',   { action: 'qOrderDoc', id: 'IN_C'  })).ok, '业务经理不能开入库单');
  const w1 = await call('o-s1', { action: 'markSaleInvoice', id: 'OUT_B', no: 'X1' });
  ok(!w1.ok, '业务经理给别人的单标销项票被拒：' + w1.msg);
  const w2 = await call('o-s1', { action: 'applyRequest', orderId: 'OUT_B', type: 'void', reason: '演练' });
  ok(!w2.ok, '业务经理给别人的单提作废被拒：' + w2.msg);
  const w3 = await call('o-s1', { action: 'applyRequest', orderId: 'IN_C', type: 'void', reason: '演练' });
  ok(!w3.ok, '业务经理给入库单提作废被拒：' + w3.msg);
  const w4 = await call('o-s1', { action: 'carMedia', id: 'OUT_B', field: 'head', files: ['cloud://h.jpg'] });
  ok(!w4.ok, '业务经理给别人的单传车头照被拒：' + w4.msg);
  const w5 = await call('o-s1', { action: 'markSaleInvoice', id: 'OUT_A', no: 'X2' });
  ok(w5.ok, '业务经理给自己的单标销项票可以' + (w5.ok ? '' : '：' + w5.msg));
  const docA = await call('o-s1', { action: 'qOrderDoc', id: 'OUT_A' });
  ok(docA.ok, '业务经理能开自己的出库单');
  ok(docA.ok && docA.data.order.items[0].costPrice === 2750, '  自己单子的采购成本仍在（2026-08-31：报价要用）');
  ok( (await call('o-keep', { action: 'qOrderDoc', id: 'OUT_A' })).ok, '库管两头都能开');

  console.log('\n══ ② qOrders / qLedger / qSettled 拦住客户与闻喜库 ══');
  ok(!(await call('o-cust', { action: 'qOrders' })).ok, '客户读 qOrders 被拒');
  ok(!(await call('o-wx',   { action: 'qOrders' })).ok, '闻喜库读 qOrders 被拒');
  ok(!(await call('o-cust', { action: 'qLedger', start: '2026-09-01', end: '2026-09-30' })).ok, '客户读 qLedger 被拒');
  ok(!(await call('o-cust', { action: 'qSettled' })).ok, '客户读 qSettled 被拒');
  ok(!(await call('o-s1',   { action: 'qSettled' })).ok, '业务经理读 qSettled 被拒（采购结算归物采）');
  ok( (await call('o-purc', { action: 'qSettled' })).ok, '物采能读 qSettled');

  console.log('\n══ ③ 业务经理拿到的单据：只有自己的业务单 ══');
  const q = await call('o-s1', { action: 'qOrders' });
  ok(q.ok, '业务经理能读 qOrders');
  const a = specOf(q.data, 'OUT_A');
  const rowA = q.data.find(o => o._id === 'OUT_A'), rowB = q.data.find(o => o._id === 'OUT_B');
  ok(rowA && rowA.party === '西安五创', '自己单子的客户名保留');
  ok(a.salePrice === 3600, '自己单子的销售价保留');
  ok(!rowB, '别人名下的出库单不下发');
  ok(!q.data.some(o => o._id === 'IN_C'), '进货单不下发给业务经理');
  ok(a.costPrice === 2750, '自己单子的采购成本保留（业务报价要用）');

  console.log('\n══ ④ 物采拿到的单据：出库单的客户/售价擦掉，进货单对方（建龙）保留 ══');
  const qp = await call('o-purc', { action: 'qOrders' });
  const rowAp = qp.data.find(o => o._id === 'OUT_A'), rowCp = qp.data.find(o => o._id === 'IN_C');
  ok(rowAp && rowAp.party === undefined, '出库单客户名对物采擦掉');
  ok(specOf(qp.data, 'OUT_A').salePrice === undefined, '出库单销售价对物采擦掉');
  ok(rowCp && rowCp.party === '山西建龙', '进货单对方（建龙）保留');

  console.log('\n══ ⑤ qLedger 只出吨数，采购成本金额不再随台账下发 ══');
  const L = await call('o-s1', { action: 'qLedger', start: '2026-09-01', end: '2026-09-30' });
  ok(L.ok, '业务经理能看台账（吨数共享）');
  const allRows = [].concat(L.data.pre || [], L.data.cur || []);
  ok(allRows.length > 0 && allRows.every(r => !('inAmt' in r)), 'qLedger 不再带 inAmt（采购成本金额，前端本就没读）');
  const cur = (L.data.cur || []).find(r => r._id === 'Φ25×9000');
  ok(cur && Math.abs(cur.inW - 30) < 1e-6 && Math.abs(cur.outW - 35) < 1e-6, '进出吨数照常聚合（进30 出15+20=35）');

  console.log('\n' + (bad ? ('❌ d55 有 ' + bad + ' 处不对') : '✅ d55 全过'));
  process.exit(bad ? 1 : 0);
})();
