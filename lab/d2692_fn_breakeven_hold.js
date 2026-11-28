// -*- coding: utf-8 -*-
// d2692 · 问089-2-3／089-2-4：保本价先进先出为主、均价作对照；压 N 天利息
//   种子加一批 Φ18×9000 100 吨 @3200（5 天前入库）：最老批仍是 RK-1（3000，库龄 20 天），在库均价口径保本与它不同
//   b1 保本价主数 3009（最老批 3000＋20×0.45），均价口径对照另列且不等于主数
//   b2 送货运费 100：主数 3109
//   h1 Φ18×9000 压 10 天：在库 198 吨 × 0.45 × 10 ＝ 891.00；给 50 吨压 7 天＝157.50，每吨 3.15
//   h2 天数缺、0、超 3650 不算；没给吨数又没货的规格要吨数
//   h3 权限：业务经理（只算自己范围）、物采给；库管、客户拒
//   反证：D2692_MUT=1 主数偏离先进先出保本、=2 利息少乘天数、=3 利息率写成 0.5，各自必须变红
const { mutate } = require('./d2690_common');
const MUT = process.env.D2692_MUT || '';
const FN = /cloudfunctions\/ai\/finnum\.js$/;
if (MUT === '1') mutate(FN, [['const cost = core.r2(B.even + fr);', 'const cost = core.r2(B.even + 10 + fr);']]);
if (MUT === '2') mutate(FN, [['total = core.r2(core.HOLD * tons * days)', 'total = core.r2(core.HOLD * tons)']]);
if (MUT === '3') mutate(FN, [['per = core.r2(core.HOLD * days), total = core.r2(core.HOLD * tons * days)', 'per = core.r2(0.5 * days), total = core.r2(0.5 * tons * days)']]);
const { run, T, S } = require('./d2690_fn_common');
const d = n => new Date(Date.now() + 8 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const extra = s => s.orders.push({ _id: 'in3', code: 'RK-3', mode: 'in', voided: false, date: d(5), party: '山西建龙实业', truck: '晋M00003', settleStatus: 'settled', verified: true, items: [{ spec: 'Φ18×9000', weight: 100, pieces: 40, settled: true, costPrice: 3200, costAmount: 320000 }], totalWeight: 100 });
(async () => {
  const cell = (r, k) => ((r.table || []).find(x => x.项目 === k) || {});
  let r = await run('o-bT', 'getBreakevenFifo', { spec: 'Φ18×9000' }, extra);
  T.ok(cell(r, '保本价').元每吨 === '3,009.00' && /^Φ18×9000 保本价 3,009\.00 元\/吨（先进先出/.test(r.text || ''), 'b1 先进先出保本 3009 为主数：' + String(r.text).slice(0, 60));
  T.ok(!cell(r, '整仓成本口径对照').元每吨 && !/均价|整仓成本|仅作对照/.test(r.text) && !(r.data && r.data.avgEven), 'b1 问770：只给先进先出一个数，不列均价口径对照：' + String(r.text).slice(0, 60));
  r = await run('o-bT', 'getBreakevenFifo', { spec: 'Φ18×9000', freight: 100 }, extra);
  T.ok(cell(r, '保本价').元每吨 === '3,109.00' && /含运费 100\.00/.test(r.text), 'b2 送货运费 100：主数 3109');
  r = await run('o-bT', 'getHoldInterest', { spec: 'Φ18×9000', days: 10 }, extra);
  T.ok(cell(r, '利息').元 === '891.00' && /198\.000 吨压 10 天，利息 891\.00 元/.test(r.text || ''), 'h1 198 吨 ×0.45×10＝891：' + String(r.text).slice(0, 50));
  r = await run('o-bT', 'getHoldInterest', { tons: 50, days: 7 }, extra);
  T.ok(cell(r, '利息').元 === '157.50' && /每吨 3\.15 元/.test(r.text || ''), 'h1 50 吨压 7 天＝157.50，每吨 3.15');
  for (const bad of [{ spec: 'Φ18×9000' }, { spec: 'Φ18×9000', days: 0 }, { spec: 'Φ18×9000', days: 4000 }]) {
    const q = await run('o-bT', 'getHoldInterest', bad, extra);
    T.ok(!(q.table || []).length && (bad.days === undefined ? /^还差「天数」，补上后我就能接着算/ : /请说清压多少天/).test(q.text || ''), 'h2 天数不合法不算（缺天数先追问，0／超限说清范围）：' + JSON.stringify(bad));
  }
  r = await run('o-bT', 'getHoldInterest', { spec: 'Φ25×9000', days: 5 }, extra);
  T.ok(/没有货，请给个吨数/.test(r.text || ''), 'h2 没货没吨数：要吨数');
  for (const [w, nm, want] of [['o-sA', '业务经理', true], ['o-p', '物采', true], ['o-k', '库管', false], ['o-g', '客户', false]]) {
    const q = await run(w, 'getHoldInterest', { tons: 10, days: 10 }, extra), q2 = await run(w, 'getBreakevenFifo', { spec: 'Φ18×9000' }, extra);
    T.ok(want ? (cell(q, '利息').元 === '45.00' && !!cell(q2, '保本价').元每吨) : (!!q.error && !!q2.error), 'h3 ' + nm + (want ? ' 能看' : ' 拒绝'));
  }
  T.end();
})();
