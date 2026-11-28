// d3201 · 问088 L009：库管、业务经理查某规格库存，另有已锁货或未来出库单占着的吨，答完补一句（每答最多一句）
// 取数在 assistant.js 的 stock 意图（data.hold），补句在 guard.js 的 L009 出口钩子。反证：撤掉任一处，正例变红。
const L = require('./lib_d313x');
L.mutate({
  hook: ['cloudfunctions/ai/guard.js', "role !== 'keeper' && role !== 'sales'", "role !== 'nobody'"],
  future: ['cloudfunctions/ai/assistant.js', "String(o.date || '') > today)\n          .reduce", "String(o.date || '') > '9999')\n          .reduce"],
  locked: ['cloudfunctions/ai/assistant.js', '.reduce((a, x) => a + (Number(x.weight) || 0), 0);\n        const fu', '.reduce((a, x) => a + 0, 0);\n        const fu'],
  once: ['cloudfunctions/ai/guard.js', "|| /冻结|锁货|已锁|占用|未来/.test(t)) return t;", ") return t;"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), G = require('../cloudfunctions/ai/guard.js'), D = require('../cloudfunctions/ai/data.js');
D.guestStockStrict = async () => ({ specs: [], locked: [{ spec: 'Φ25×9m', weight: 2 }, { spec: 'Φ20×9m', weight: 9 }] });
const SPEC = 'Φ25×9m';
const orders = [
  { _id: 'i1', mode: 'in', date: '2026-10-01', items: [{ spec: SPEC, weight: 30, pieces: 10, price: 3300 }] },
  { _id: 'o1', mode: 'out', date: '2026-10-25', items: [{ spec: SPEC, weight: 3, pieces: 1 }] },
  { _id: 'o2', mode: 'out', date: '2026-10-25', voided: true, items: [{ spec: SPEC, weight: 7, pieces: 1 }] },
  { _id: 'o3', mode: 'out', date: '2026-10-25', items: [{ spec: 'Φ20×9m', weight: 8, pieces: 1 }] }
];
const env = { orders: async () => orders, prices: async () => [], plans: async () => [] };
(async () => {
  // 2026-11-03 问499 全量新红：没填单位的领导按新口径库存类意图固定句拒，领导夹具改填公司领导单位，仍测「领导不给 hold」
  const run = (role, spec) => A.answer({ role, name: '测', orgUnit: role === 'boss' ? '公司领导' : undefined }, 'stock', spec ? (role === 'keeper' ? { spec, unit: '贸易分公司' } : { spec }) : (role === 'keeper' ? { unit: '贸易分公司' } : {}), '2026-10-19', env);
  const rk = await run('keeper', 'Φ25×9m'), rs = await run('sales', 'Φ25×9m'), rb = await run('boss', 'Φ25×9m'), rn = await run('keeper', '');
  L.ok(rk.data && Math.abs(rk.data.hold - 5) < 0.0006, '1 库管问 Φ25：锁 2 吨＋未来出库 3 吨（作废的 7 吨、别的规格不算）＝5 吨（' + (rk.data && rk.data.hold) + '）');
  L.ok(rs.data && Math.abs(rs.data.hold - 5) < 0.0006, '2 业务经理同样给 5 吨');
  L.ok(rb.data && rb.data.hold === undefined, '3 领导不给 hold（岗位限库管、业务经理）');
  L.ok(rn.data && rn.data.hold === undefined, '4 没点规格不给 hold');
  L.ok(rk.data && rk.data.cells && rk.data.cells.length === 1, '5 原数字格不变');
  const me = r => ({ role: r });
  const t1 = G.outFix('Φ25×9m 在库 30.000 吨。', { me: me('keeper'), q: 'Φ25 还有多少', outs: [{ tool: 'getStock', result: rk }] });
  L.ok(/\n另有 5\.000 吨已被锁货或未来出库单占着，这部分暂不能再卖。$/.test(t1) && (t1.match(/另有/g) || []).length === 1, '6 库管答完补一句（5.000 吨，三位小数，只一句）：' + t1.replace(/\n/g, '／'));
  const t2 = G.outFix('Φ25×9m 在库 30.000 吨。', { me: me('sales'), q: 'Φ25 还有多少', outs: [{ tool: 'getStock', result: rs }] });
  L.ok(/另有 5\.000 吨/.test(t2), '7 业务经理同样补');
  const t3 = G.outFix('在库 30.000 吨，其中 5.000 吨已锁货。', { me: me('keeper'), q: 'x', outs: [{ tool: 'getStock', result: rk }] });
  L.ok(!/另有/.test(t3), '8 回答里已提到锁货：不重复补');
  const t4 = G.outFix('Φ25×9m 在库 30.000 吨。', { me: me('boss'), q: 'x', outs: [{ tool: 'getStock', result: rb }] });
  L.ok(!/暂不能再卖/.test(t4), '9 领导不补');
  const t5 = G.outFix('在库 30.000 吨。', { me: me('keeper'), q: 'x', outs: [{ tool: 'getStock', result: { text: 'x', data: { hold: 0 } } }] });
  L.ok(!/暂不能再卖/.test(t5), '10 占用为 0 不补');
  L.done(__filename, { hook: 1, future: 1, locked: 1, once: 1 });
})();
