// d7017 问953-B11 getPriceSim 调价影响试算：每吨涨降 X 元，按区间已卖出吨算毛利变化；成本不动、销量不变；只给两类领导和运维。
// 反证：撤掉岗位闸、撤掉按吨乘（算成按 1 吨）、撤掉成本不动（把成本也跟着调）、撤掉 delta 必填，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/pricesim.js', "const ROLES = ['boss', 'admin'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest', 'purchase'];"],
  tons: ['cloudfunctions/ai/pricesim.js', "require('./cents.js').lineCents(w, delta)", "require('./cents.js').lineCents(1, delta)"],
  cost: ['cloudfunctions/ai/pricesim.js', "const sale1 = sale0 + add, gross1 = gross0 + add;", "const sale1 = sale0 + add, gross1 = gross0;"],
  need: ['cloudfunctions/ai/pricesim.js', "if (args.delta === undefined || args.delta === null || args.delta === '' || !Number.isFinite(delta))", "if (false)"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
const R = require('../cloudfunctions/ai/pricesim.js');
const inn = (code, date, spec, w, p) => ({ _id: code, code, mode: 'in', date, items: [{ spec, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] });
const out = (code, date, spec, w, p) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, customerName: '甲客', salesManager: '张三', items: [{ spec, weight: w, saleAmount: Math.round(w * p * 100) / 100 }] });
const docs = [
  inn('RK-1', '2026-10-01', '螺纹Φ18', 100, 3000), out('O-1', '2026-11-05', '螺纹Φ18', 100, 3500),
  inn('RK-2', '2026-10-01', '螺纹Φ25', 50, 3100), out('O-2', '2026-11-06', '螺纹Φ25', 50, 3600)
];
const env = { orders: async () => docs, ownOrders: async () => docs, prices: async () => [], plans: async () => [], staff: async () => [] };
(async () => {
  const q = (me, a, e) => R.answer(me, a || {}, '2026-11-12', e || env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await q(boss, { delta: 20, start: '2026-11-01', end: '2026-11-12' });
  const d = r.data || {};
  L.ok(d.tons === 150 && d.addGross === 3000, '1 涨 20 元 × 150 吨＝毛利多 3000：' + r.text + JSON.stringify(d));
  L.ok(d.grossAfter === d.grossBefore + 3000 && d.saleAfter === d.saleBefore + 3000, '2 成本不动：毛利、销售额同增：' + JSON.stringify(d));
  L.ok(/销量不变/.test(r.text) && /系统没有价格对销量的影响/.test(r.text) && /由领导定/.test(r.text), '3 文字交代前提，不替领导定：' + r.text);
  L.ok(r.table.length === 2 && r.table[0].项 === '调前' && r.table[1].项 === '调后', '4 数格调前调后两行');
  const dn = await q(boss, { delta: -10, start: '2026-11-01', end: '2026-11-12' });
  L.ok(dn.data.addGross === -1500 && /每吨跌 10 元/.test(dn.text) && /少 1,500.00 元/.test(dn.text), '5 跌 10 元毛利少 1500（问1083-12 全站一套词涨／跌）：' + dn.text);
  const sp = await q(boss, { delta: 20, spec: '螺纹Φ25', start: '2026-11-01', end: '2026-11-12' });
  L.ok(sp.data && sp.data.tons === 50 && sp.data.addGross === 1000, '6 限规格只算 Φ25：' + JSON.stringify(sp.data));
  const nd = await q(boss, { start: '2026-11-01', end: '2026-11-12' });
  L.ok(!nd.data && /每吨调多少元/.test(nd.text), '7 没给 delta 先问，不编：' + nd.text);
  const big = await q(boss, { delta: 99999, start: '2026-11-01', end: '2026-11-12' });
  L.ok(!big.data && /超出常见范围/.test(big.text), '8 离谱数目拦住');
  const none = await q(boss, { delta: 20, start: '2026-08-01', end: '2026-08-31' });
  L.ok(!none.data, '9 没有卖出的区间不试算：' + none.text);
  const adm = await q({ role: 'admin', name: '运' }, { delta: 20, start: '2026-11-01', end: '2026-11-12' });
  L.ok(adm.data && adm.data.addGross === 3000, '10 运维可用');
  for (const me of [{ role: 'sales', name: 'x' }, { role: 'keeper', name: 'x' }, { role: 'guest' }, { role: 'purchase', name: 'x' }, { role: 'boss', name: '分', orgUnit: '某分公司' }]) {
    const x = await q(me, { delta: 20, start: '2026-11-01', end: '2026-11-12' });
    L.ok(x.refused === true && !x.data, '11 ' + me.role + (me.orgUnit && me.orgUnit !== '公司领导' ? '（分公司）' : '') + ' 被拒');
  }
  const tool = A.TOOLS.getPriceSim, KW = require('../cloudfunctions/ai/toolsel.js').KW.getPriceSim;
  L.ok(tool && tool.intent === 'priceSim' && /不预测销量/.test(tool.description) && tool.parameters.required.indexOf('delta') >= 0 && ['调价后毛利影响多少', '如果涨20块毛利多多少', '涨30元对毛利的影响'].every(x => KW.test(x)), '12 工具描述、必填 delta、选工具词');
  L.done(__filename, { gate: 1, tons: 1, cost: 1, need: 1 });
})();
