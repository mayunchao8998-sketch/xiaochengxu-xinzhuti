// -*- coding: utf-8 -*-
// d3210 · 问088 L025：库存吨数出数前「流水汇总」与「收发存 期末−期初」互算，差超 0.001 吨就不发数。
// 反证：撤掉拦截、放宽容差、收发存一路算错、不比工具数，对应断言变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
L.mutate({
  nogate: ['cloudfunctions/ai/assistant.js', 'if (!xc.ok) return', 'if (false) return'],
  loose: ['cloudfunctions/ai/stockxcheck.js', 'const TOL = 0.001;', 'const TOL = 50;'],
  sfcBad: ['cloudfunctions/ai/stockxcheck.js', 'close = open + x.s - x.f;', 'close = open + x.s;'],
  onlyB: ['cloudfunctions/ai/stockxcheck.js', 'Math.max(Math.abs(x - a), ', 'Math.max(0 * ']
});
const { S, as } = require('./load');
const { seed } = require('./aieval/seed');
const core = require('../cloudfunctions/ai/core.js'), XC = require('../cloudfunctions/ai/stockxcheck.js'), P = require('../cloudfunctions/ai/price.js');
const day = '2026-10-01', cut = P.stockCutDay(day);
const o = (id, mode, date, items, x) => Object.assign({ _id: id, code: id, mode, date, items }, mode === 'out' ? { wxStatus: 'done' } : {}, x || {});   // 问1081-18／问1081-05：出库以闻喜库填数为准，夹具的出库单补闻喜库已确认，断言不动
const it = (spec, weight) => ({ spec, weight, price: 3000 });
const os = [o('a', 'in', '2026-09-05', [it('Φ25×12000', 30), it('Φ20×12000', 10)]), o('b', 'out', '2026-09-10', [it('Φ25×12000', 12.5)]),
  o('c', 'in', '2026-09-12', [it('Ф25х12000', -2)]), o('d', 'in', '2026-09-13', [it('Φ25×12000', 99)], { voided: true }), o('e', 'in', '2026-09-14', [it('Φ25×12000', 99)], { stockOwner: '某单位' }),
  o('f', 'in', '2026-10-09', [it('Φ25×12000', 77)])];
const st = core.stockBySpec(os, [], day);
L.ok(Math.abs(XC.flowSum(os, cut)['Φ25×12000'] - 15.5) < 1e-9, '1 流水汇总：30 − 12.5 − 订正 2 ＝ 15.5，作废、寄存、未来单不进');
L.ok(Math.abs(XC.sfcRoll(os, cut)['Φ25×12000'] - 15.5) < 1e-9, '2 收发存期末−期初：同为 15.5');
L.ok(XC.verify(os, cut, st, '').ok === true, '3 两种算法与工具数一致：放行');
const bad = JSON.parse(JSON.stringify(st)); bad['Φ25×12000'].bal += 0.5;
const v = XC.verify(os, cut, bad, '');
L.ok(v.ok === false && v.bad.indexOf('Φ25×12000') >= 0 && v.diff >= 0.5, '4 工具数偏 0.5 吨：判不一致 ' + JSON.stringify(v));
const tiny = JSON.parse(JSON.stringify(st)); tiny['Φ25×12000'].bal += 0.0004;
L.ok(XC.verify(os, cut, tiny, '').ok === true, '5 差 0.0004 吨在容差内：放行');
L.ok(XC.verify(os, cut, bad, 'Φ20×12000').ok === true && XC.verify(os, cut, bad, 'Φ25×12000').ok === false, '6 只看问到的规格');
const sh = JSON.parse(JSON.stringify(st)); sh['Φ25×12000'].bal -= 3; sh['Φ25×12000'].over = 3;
L.ok(XC.verify(os, cut, sh, '').ok === false, '7 在库减超卖算出的数是比对对象（bal−over）');
// 超卖：出多于进，两种算法都给负数，等于 −over
const ov = [o('g', 'in', '2026-09-01', [it('Φ12', 5)]), o('h', 'out', '2026-09-02', [it('Φ12', 8)])];
L.ok(XC.verify(ov, cut, core.stockBySpec(ov, [], day), '').ok === true, '8 超卖规格（出多于进）：在库 0、超卖 3，互算一致放行');
// 随机：只含入库订正（常见数据）时，工具数与两种算法永远一致
let seedN = 11; const r = () => { seedN = (seedN * 1103515245 + 12345) & 0x7fffffff; return seedN / 0x7fffffff; };
const specs = ['Φ25×12000', 'Ф25х12000', 'Φ20×12000', 'Φ16×9000', 'Φ12']; let bads = 0;
for (let t = 0; t < 300; t++) {
  const arr = []; const m = 1 + Math.floor(r() * 10);
  for (let i = 0; i < m; i++) { const mode = r() < 0.5 ? 'in' : 'out', its = [];
    for (let j = 0; j < 1 + Math.floor(r() * 2); j++) { let w = Math.round(r() * 30000) / 1000; if (mode === 'in' && r() < 0.1) w = -w; its.push(it(specs[Math.floor(r() * 5)], w)); }
    arr.push(o('x' + i, mode, '2026-09-' + String(1 + Math.floor(r() * 28)).padStart(2, '0'), its, { voided: r() < 0.05, stockOwner: r() < 0.05 ? '某单位' : undefined })); }
  if (!XC.verify(arr, cut, core.stockBySpec(arr, [], day), '').ok) bads++;
}
L.ok(bads === 0, '9 随机 300 组（含订正、作废、寄存、超卖）：误拦 ' + bads + ' 组');
// 端到端：「库存」快问
const ai = require('./load').load('cloudfunctions/ai/index.js');
const llm = require('../cloudfunctions/ai/llm.js'), FAST = require('../cloudfunctions/ai/fastpath.js');
llm._setModel(async p => ({ text: '好的。', messages: (p.messages || []).concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 1 } }));
(async () => {
  const ask = async () => { seed(S); FAST.clear(); as('o-bT'); const r2 = await ai.main({ action: 'assistant', question: '库存' }); return (r2 && r2.data) || r2 || {}; };
  const good = await ask();
  L.ok(!/对不上/.test(String(good.text)) && /吨/.test(String(good.text)), '10 种子数据正常：照常发数 ' + String(good.text).slice(0, 30));
  const orig = core.stockBySpec;
  core.stockBySpec = function () { const x = orig.apply(this, arguments); Object.keys(x).forEach(k => { x[k] = Object.assign({}, x[k], { bal: x[k].bal + 1 }); }); return x; };
  const bd = await ask(); core.stockBySpec = orig;
  L.ok(/对不上/.test(String(bd.text)) && !/\d+\.\d{3}\s*吨/.test(String(bd.text)), '11 工具数被改偏：不发数、说对不上先核流水 ' + String(bd.text).slice(0, 40));
  L.done(__filename, { nogate: 1, loose: 1, sfcBad: 1, onlyB: 1 });
})();
