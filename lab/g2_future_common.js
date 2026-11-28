// G2 路「未来单不算在库」演练共用件（d1505～d1509）：固定时钟、样本、七份 price.js、stockagg 桩库、反证用的内存变异加载。
// 时钟固定在 2026-10-10 12:00 北京（Date.now 被换掉，演练结束不还原也无妨——每个演练是独立进程）。
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const ROOT = path.join(__dirname, '..');
const T = { today: '2026-10-10', set(ymd, hh) { const p = ymd.split('-'); Date.now = () => Date.UTC(+p[0], +p[1] - 1, +p[2], (hh === undefined ? 12 : hh) - 8, 0, 0); } };
T.set(T.today);
const PRICE_FILES = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/aitrade/runtime/price.js',
  'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js'];
const SPEC = 'Φ12×12000';
let SEQ = 0;
const inn = (d, w, p, extra) => Object.assign({ code: 'RK-' + (++SEQ), date: d, mode: 'in', items: [{ spec: SPEC, weight: w, settled: true, costPrice: p, costPriceTax: p, costAmount: w * p }] }, extra || {});
const out = (d, w, extra) => Object.assign({ code: 'CK-' + (++SEQ), date: d, mode: 'out', wxStatus: 'done', items: [{ spec: SPEC, weight: w, salePrice: 3500, saleAmount: w * 3500 }] }, extra || {});
let bad = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0006;
function mutant(rel, from, to) {
  const file = path.join(ROOT, rel), src = fs.readFileSync(file, 'utf8');
  const fs_ = Array.isArray(from) ? from : [from], ts_ = Array.isArray(from) ? to : [to];   // 2026-10-11：from／to 可传数组依次替换（stockLayers 的过滤与引擎截止日是两道保险，要一起拆）
  let out = src;
  fs_.forEach((f, i) => { if (out.indexOf(f) < 0) throw new Error(rel + ' 找不到注入点：' + f); out = out.split(f).join(ts_[i]); });
  const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(out, file);
  return m.exports;
}
function priceOf(f) { return require(path.join(ROOT, f)); }
// stockagg / settle 用演练桩库
function stubDb() { const { S } = require('./load'); return S; }
module.exports = { path, fs, ROOT, T, PRICE_FILES, SPEC, inn, out, ok, near, mutant, priceOf, done() { console.log(bad ? '\n❌ 失败 ' + bad + ' 条' : '\n✅ 全部通过'); process.exit(bad ? 1 : 0); }, bad: () => bad };
