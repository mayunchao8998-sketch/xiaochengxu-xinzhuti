// -*- coding: utf-8 -*-
// d3793 问141-06：库存页「挂牌低于成本」条（G15，挂牌价低于在库 FIFO 剩余层加权成本）。
//   反证：把比较方向改反、去掉按合计浮亏取最亏，断言必须变红。
const C = require('./q141_lead_common');
const K = C.counter(), ok = K.ok;
const run = async opts => {
  const api = C.load('cloudfunctions/api/index.js', opts), o = {};
  const at = async (costs, mark, who) => { C.seed(costs.map((p, i) => C.IN('B' + i, C.ago(30 - i), 10, p)), [C.PRICE(C.ago(1), 103, mark)]); return await C.strips(api, who || 'o-b', 'inventory'); };
  o.hit = await at([3600, 3800], 3400); o.eq = await at([3400], 3400); o.up = await at([3000], 3400);
  o.unit = await at([3600], 3400, 'o-be'); o.sales = await at([3600], 3400, 'o-s'); o.adm = await at([3600], 3400, 'o-a');
  return o;
};
(async () => {
  const R = await run(), s = C.strip(R.hit, '141-06');
  ok(!!s && s.rule === 'G15' && s.tone === 'rd' && s.ai === true && s.tight === true, '挂牌 3400 低于加权成本 3700：出条，规则 G15、红调、AI 标记（' + (s && s.title) + '）');
  ok(!!s && C.cellsTxt(s) === '挂牌（元/吨）:3,400.00|成本（元/吨）:3,700.00|每吨浮亏（元）:300.00|合计浮亏（元）:6,000.00', '四数格：标签带单位、元 2 位加千分位：' + C.cellsTxt(s));
  ok(!!s && s.label === '在库 B0 / B1，先进先出', '出处写批号、不带加权（问808）：' + (s && s.label));
  ok(!C.strip(R.eq, '141-06') && !C.strip(R.up, '141-06'), '挂牌等于成本、高于成本：都不出条');
  ok(R.unit.ok === false && R.sales.ok === false, '分公司领导、业务经理：拒');
  ok(!!C.strip(R.adm, '141-06'), '运维：给');
  console.log('— 反证');
  const g = (re) => C.load('cloudfunctions/api/remind_stock.js', re ? { replace: [re] } : undefined).g15;
  const inp = { specs: [{ specKey: 'k', markFen: 300000, layers: [{ leftMilli: 1000, leftFen: 350000, code: 'A' }] }] };
  ok(g()(inp).length === 1 && g({ from: 'if (dFen >= 0) return;', to: 'if (dFen <= 0) return;' })(inp).length === 0, '反证 M1：比较方向改反，低于成本的断言变红');
  const lsM = C.load('cloudfunctions/api/leadstrip.js', { replace: [{ from: 'a.totalFen - b.totalFen', to: 'b.totalFen - a.totalFen' }] });
  const two = { specs: [
    { specKey: 'Φ16×12000', markFen: 300000, layers: [{ leftMilli: 1000, leftFen: 310000, code: 'A' }] },
    { specKey: 'Φ20×12000', markFen: 300000, layers: [{ leftMilli: 10000, leftFen: 400000 * 10, code: 'B' }] }] };
  const real = C.load('cloudfunctions/api/leadstrip.js');
  ok(real.below(two, {})[0].specKey === 'Φ20×12000' && real.below(two, {})[0].more === 1 && lsM.below(two, {})[0].specKey === 'Φ16×12000', '多规格只展示合计浮亏最大的，其余计入 more；反证 M2：排序改反则断言变红');
  K.end('d3793');
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
