// d6941 · 问941-A 收发存期末余量：盘螺 COIL_TOL(1‰；问973 起，问936 时 1%) 内清零并留痕，与库存台账 stockLayers 同数
// 问973：数字按 1‰ 重算（旧值：出99.5／99.0／98.99／98.5，余 0.5／1.0／1.01／1.5 吨；现 出99.95／99.9／99.899／99.85，余 0.05／0.1／0.101／0.15 吨）。以下为原用例说明：
// 用例：入100出99.5→期末0＋留痕；入100出99.0 恰好1%边界→清零；入100出98.99 超1%→期末照常显示 1.010；入100出98.5 超1%反例；
//   跨期：上期已清零的层，下期期初不再出现；螺纹入100出99.5 不清零；与 price.stockLayers 重量一致；shared 与镜像 fifo 一致。
// 反证：把 sfcRows 里 cz 清零去掉 → 用例 1、2 必红。
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
process.env.NODE_PATH = [path.join(ROOT, 'lab/node_modules'), '/Volumes/尿袋/克隆/m1105-int/lab/node_modules'].join(path.delimiter);
require('module').Module._initPaths(); require(path.join(ROOT, 'lab/load'));
const exp = require(path.join(ROOT, 'cloudfunctions/export/index.js'))._t;
const PR = require(path.join(ROOT, 'cloudfunctions/export/price.js'));
let fail = 0, pass = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } }
const mk = (code, date, mode, w, spec, wx) => Object.assign({ _id: code, code, date, mode, voided: false, party: '甲', items: [{ spec: spec || '盘螺Φ8', cat: '盘螺', name: '盘螺', weight: w, pieces: 0, settled: true, costAmount: Math.round(w * 3000 * 100) / 100, costPrice: 3000, salePrice: 3300, saleAmount: Math.round(w * 3300 * 100) / 100 }] }, mode === 'out' && wx !== null ? { wxStatus: wx || 'done' } : {});   // 问1081-05：出库以闻喜库填数为准，夹具出库单带已填状态；wx===null 表示不带该字段
const near = (a, b) => Math.abs(a - b) < 1e-9;
function run(inW, outW, spec, s, e, wx) {
  const docs = [mk('RK1', '2026-10-01', 'in', inW, spec), mk('CK1', '2026-10-05', 'out', outW, spec, wx)];
  const r = exp.sfcRows(docs, [], s || '2026-10-01', e || '2026-10-31');
  const pool = PR.stockLayers(docs, [], e || '2026-10-31');
  const stock = Object.keys(pool.specs).reduce((n, k) => n + pool.specs[k].weightM, 0);
  return { r, stock };
}
console.log('1) 入100出99.95：期末 0 并留痕（旧 99.5）');
let x = run(100, 99.95);
ok(x.r.rows.length === 1 && x.r.rows[0].closeW === 0 && x.r.rows[0].closeAmt === 0, '期末吨与金额都 0');
ok(near(x.r.rows[0].inW, 100) && near(x.r.rows[0].outW, 99.95), '入库、出库列照实');
ok(x.r.coil.length === 1 && x.r.coil[0].cleared && x.r.coil[0].cleared.length === 1 && x.r.coil[0].cleared[0].milli === 50 && x.r.coil[0].cleared[0].code === 'RK1', '留痕：RK1 清零 0.050 吨');
ok(x.stock === 0, '与库存台账 stockLayers 一致（0）');
console.log('2) 恰好 1‰ 边界：入100出99.9 → 余 0.100 吨 ＝ 1‰，清零（旧 99.0／1%）');
x = run(100, 99.9);
ok(x.r.rows[0].closeW === 0 && x.stock === 0 && x.r.coil[0].cleared[0].milli === 100, '余 0.100 吨清零，台账同');
console.log('3) 超 1‰ 反例：入100出99.85 → 余 0.15 吨，期末照常显示（旧 98.5）');
x = run(100, 99.85);
ok(near(x.r.rows[0].closeW, 0.15) && x.r.rows[0].closeAmt > 0, '期末 0.150 吨、金额不为 0');
ok(!(x.r.coil[0] && x.r.coil[0].cleared), '无清零留痕');
ok(x.stock > 0, '台账仍有货（同口径）');
x = run(100, 99.899);
ok(near(x.r.rows[0].closeW, 0.101), '入100出99.899：余 0.101 吨超 1‰，期末照常');
console.log('4) 螺纹不适用');
x = run(100, 99.95, '螺纹钢Φ25×9000');
ok(near(x.r.rows[0].closeW, 0.05), '螺纹余 0.050 吨不清零');
console.log('5) 跨期：10 月已清零，11 月期初不再出现这批');
x = run(100, 99.95, '盘螺Φ8', '2026-11-01', '2026-11-30');
ok(x.r.rows.length === 0, '11 月收发存无此批（期初 0）');
x = run(100, 99.85, '盘螺Φ8', '2026-11-01', '2026-11-30');
ok(x.r.rows.length === 1 && near(x.r.rows[0].openW, 0.15), '超 1‰ 的 11 月期初照常 0.150 吨');
console.log('5b) 出库以闻喜库填数为准（问1081-05）：未填不核减，已填各档都核减');
x = run(100, 99.95, '盘螺Φ8', null, null, null);
ok(x.r.rows.length === 1 && near(x.r.rows[0].closeW, 100) && !near(x.r.rows[0].outW || 0, 99.95) && !(x.r.coil[0] && x.r.coil[0].cleared), '出库单无 wxStatus：不核减，期末仍 100 吨、无清零留痕');
ok(x.stock > 99.9, '无 wxStatus 时台账 stockLayers 同样不核减');
x = run(100, 99.95, '盘螺Φ8', null, null, 'pending');
ok(x.r.rows.length === 1 && near(x.r.rows[0].closeW, 100) && !(x.r.coil[0] && x.r.coil[0].cleared), 'wxStatus 未填（pending）：不核减，期末仍 100 吨');
['kconfirm', 'done', 'recheck'].forEach(st => { x = run(100, 99.95, '盘螺Φ8', null, null, st); ok(x.r.rows.length === 1 && x.r.rows[0].closeW === 0 && x.stock === 0, 'wxStatus=' + st + '：已填，核减并按盘螺容差清零'); });
console.log('6) 镜像一致');
const sh = fs.readFileSync(path.join(ROOT, 'shared/fifo.js'), 'utf8');
ok(fs.readFileSync(path.join(ROOT, 'cloudfunctions/export/fifo.js'), 'utf8').indexOf(sh) >= 0, 'export/fifo.js 含正本全文');
console.log('结果：通过 ' + pass + ' 失败 ' + fail);
process.exit(fail ? 1 : 0);
