// -*- coding: utf-8 -*-
// d6510 · 问834 两处窄缺陷：
//   ① 盘螺磅差取「最后一批」时，最后一批被订正冲减到 0 吨 → mulDiv 除零、NaN 进已计成本。旧路径改取最后一个吨数>0 的层；全无层按原无层分支（待核）。booking 路径订正不改原层吨数，不出零吨层，不动。
//   ② 收发存报表（export sfcRows）fifoBuild 的 asOf 没截到今天：选未来期末时借货补还会借到未到货的层，违反「未来单不算在库」。
// 反证：撤掉①旧路径守卫、②截今天，对应断言必须变红（不改磁盘文件）。
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths(); require('./load');
const L = require('./lib_d313x');
const MUTS = {
  old: ['shared/fifo.js', 'const prior = lots.filter(L => L.dayNo <= X.dayNo && L.milli > 0);', 'const prior = lots.filter(L => L.dayNo <= X.dayNo);'],
  cap: ['cloudfunctions/export/index.js', 'return end > cap ? cap : end;', 'return end;']
};
const Mod = require('module'), _ld = Mod._load;
Mod._load = function (r) { if (r === 'xlsx-js-style') return {}; return _ld.apply(this, arguments); };   // 本机没装 xlsx-js-style，sfcRows 不用它，给个空桩
L.mutate(MUTS);
const F = require('../shared/fifo.js');
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: it.settled === true }; };
const C8 = '盘螺Φ8';
const inn = (code, date, w, p, extra) => Object.assign({ _id: code, code, mode: 'in', date, items: [{ spec: C8, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] }, extra || {});
const out = (code, date, w, p) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, items: [{ spec: C8, weight: w, salePrice: p, saleAmount: Math.round(w * p * 100) / 100 }] });
const docs = () => [inn('RK-1', '2026-09-01', 100, 3000), inn('RK-2', '2026-09-02', 5, 3100), inn('RK-2C', '2026-09-03', -5, 3100, { correctsCode: 'RK-2' }), out('O-1', '2026-09-05', 100.08, 3500)];
const ok = L.ok;
[['旧路径', undefined]].forEach(([tag, opt]) => {
  let R, err = '';
  try { R = F.fifoBuild(docs(), costOf, opt); } catch (e) { err = e.message; }
  const x = R && R.outs.filter(o => o.code === 'O-1')[0];
  ok(!!x && Number.isFinite(x.okCogsFen), tag + '：最后一批被订正冲到 0 吨，成本不是 NaN（实得 ' + (x ? x.okCogsFen : err) + '）');
  ok(!!x && x.pendMilli === 0 && x.okMilli === 100080 && Math.abs(x.okCogsFen - Math.round(100.08 * 3000 * 100)) <= 1, tag + '：超出 0.080 吨（0.80‰，问973 容差 1‰）按最后一个有吨数的批（RK-1 @3000）计入，成本 100.08 吨×3000（实得 ' + (x && [x.pendMilli, x.okMilli, x.okCogsFen]) + '）');
});
{
  let x, err = '';
  try { x = F.fifoBuild([inn('RK-2', '2026-09-02', 5, 3100), inn('RK-2C', '2026-09-03', -5, 3100, { correctsCode: 'RK-2' }), out('O-1', '2026-09-05', 1, 3500)], costOf).outs[0]; } catch (e) { err = e.message; }
  ok(!!x && x.okMilli === 0 && x.pendMilli === 1000 && Number.isFinite(x.okCogsFen), '全部入库都冲到 0 吨：1 吨全待核、不出 NaN ' + err);
}
{
  const realNow = Date.now; Date.now = () => Date.parse('2026-11-08T04:00:00Z');
  try {
    const S = require('../cloudfunctions/export/index.js')._t.sfcRows;
    const spec = 'Φ12×9000';
    const o1 = { _id: 'RK-A', code: 'RK-A', mode: 'in', date: '2026-10-01', items: [{ spec, weight: 1, costPrice: 3000, costAmount: 3000, settled: true }] };
    const o2 = { _id: 'CK-1', code: 'CK-1', mode: 'out', wxStatus: 'done', date: '2026-10-10', items: [{ spec, weight: 3, salePrice: 3500, saleAmount: 10500 }] };
    const o3 = { _id: 'RK-F', code: 'RK-F', mode: 'in', date: '2099-01-01', items: [{ spec, weight: 10, costPrice: 3100, costAmount: 31000, settled: true }] };
    const calc = S([o1, o2, o3], [], '2026-10-01', '2099-12-31', '');
    const pend = Object.keys(calc.pend || {}).reduce((t, k) => t + calc.pend[k], 0), over = Object.keys(calc.over || {}).reduce((t, k) => t + calc.over[k], 0);
    ok(Math.abs(pend + over - 2) < 1e-9, '期末选 2099 年：缺的 2 吨仍待核（待核＋超卖 ' + (pend + over) + ' 吨），不借未到货的 2099 层');
  } catch (e) { ok(false, '② 运行失败：' + e.message); }
  Date.now = realNow;
}
L.done(__filename, MUTS);
