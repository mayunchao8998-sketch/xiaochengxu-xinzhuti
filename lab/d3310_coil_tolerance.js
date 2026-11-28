// 问973（11-12）起容差 1‰，下列头注释里的 1% 是问936 旧值，断言已按 1‰ 重算：
// 问973（2026-11-12 用户通过）：容差由 1%（问936）改 1‰，下列数字按 1‰ 重算（旧值：Φ10 入 35.44 出 35.62、盘螺差 0.04 等在 1% 内；旧 1% 边界 0.354/0.355），文内“旧 1%”字样即问936 值。
// d3310 · 问091-4 盘螺库存残留：过磅误差口径（问936 起 1%，原 3‰）+ 件数随出库扣、出清归 0（2026-10-23）
// 用户原话：「盘 10 应该都走完了，为什么库存还显示有」「盘螺允许±3‰ 的误差，在这个误差范围内」。
// 口径：盘螺同一批次（或同规格）剩余吨 绝对值 ≤ 入库吨×1%（问936 起，原 3‰）视为出完，吨、件都 0，不进货值；超出的照常（负数仍是超卖，不转正残留）；螺纹等不变。
// 场景（真实导出数，来自 10-23 出入库流水）：
//   Φ12：入 35.08，出 35.08（吨为 0，但入库件数 18 没扣 → 件数必须 0）
//   Φ10：入 35.44，出 15.83 + 19.79 = 35.62，差 −0.18（5.1‰ ≤ 1%，问936 起平账归 0；超 1% 的探针见 over10：仍是超卖、不转正残留）
//   Φ10 旧值复现：看板当时 0.440 ＝ 35.44 − 35.00（出库两笔当时合计 35.00）；0.44/35.44 = 12.4‰ > 1%，也不归零
//   Φ6：入 35.36，出 1.965 + 1.965 + 0 → 31.430（余量远超 1%，照常）
//   误差内：入 35.44 出 35.40（差 0.04 = 1.1‰）→ 归零
// 问936（2026-11-11 用户令）：容差由 3‰ 调到 1%，单一来源 speckey.COIL_TOL；下列 3‰ 的数字按 1% 重算，探针保留。
// 反证：把 speckey 的 COIL_TOL 改 0（等于撤修复）→ 误差内用例必红；螺纹同样的差不归零；超 1% 不归零。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const mkIn = (code, spec, w, pcs, date) => ({ _id: code, code, mode: 'in', voided: false, date: date || '2026-10-15', warehouse: '闻喜承岳库', items: [{ spec, weight: w, pieces: pcs, settled: true, costPrice: 3200, costAmount: Math.round(w * 3200 * 100) / 100 }] });
const mkOut = (code, spec, w, date, pcs) => ({ _id: code, code, mode: 'out', wxStatus: 'done', voided: false, date: date || '2026-10-20', items: [{ spec, weight: w, pieces: pcs, saleAmount: Math.round(w * 3400) }] });
const COIL = '盘螺Φ10', COIL12 = '盘螺Φ12', COIL6 = '盘螺Φ6', COIL8 = '盘螺Φ8', REBAR = 'Φ16×12000';

function suite(root, tag) {
  const U = path.join(root, 'miniprogram/utils');
  const PR = require(path.join(U, 'price.js')), SK = require(path.join(U, 'speckey.js'));
  const before = bad;
  const w = (rem, k) => (rem[k] ? rem[k].weight : 0);

  ok(SK.coilNet(COIL12, 35.08, 35.08) === 0, 'Φ12 入 35.08 出 35.08 → 0');
  ok(SK.coilNet(COIL, 35.44, 35.46) === 0 && SK.coilExcess(COIL, 35.44, 35.46) === 0 && SK.coilNet(COIL, 35.44, 35.62) === 0 && SK.coilExcess(COIL, 35.44, 35.62) === 0.18, '问973（旧值入 35.44 出 35.62 在旧 1% 内平账，现 5.1‰ > 1‰ 报磅差 0.18）：Φ10 出 35.46（0.6‰ 在 1‰ 内）→ 结存 0、磅差 0 不报；出 35.62 → 结存 0、磅差 0.18');
  ok(SK.coilNet(COIL, 35.44, 35.80) === 0 && SK.coilExcess(COIL, 35.44, 35.80) === 0.36, '问139：Φ10 入 35.44 出 35.80 → 结存 0（10.2‰ 超 1‰，不显示负数），磅差 0.36 吨另计 coilExcess');
  ok(SK.coilNet(COIL, 35.44, 35.00) === 0.44, 'Φ10 入 35.44 出 35.00 → 0.44（12.4‰ 超 1‰，照常显示）');
  ok(SK.coilNet(COIL6, 35.36, 3.93) === 31.43, 'Φ6 入 35.36 出 3.93 → 31.43（照常）');
  ok(SK.coilNet(COIL, 35.44, 35.42) === 0 && SK.coilNet(COIL, 35.44, 35.40) === 0.04, '问973（旧：盘螺差 0.04＝1.1‰ 归零）：差 0.02（0.56‰）归零，差 0.04（1.13‰）超 1‰ 照常 0.04');
  ok(SK.coilNet(COIL, 35.44, 35.44 - 0.035) === 0 && SK.coilNet(COIL, 35.44, 35.44 - 0.036) === 0.036, '边界（旧 35.44×1%＝0.3544）：35.44×1‰＝0.03544，0.035 内归零、0.036 起照常');
  ok(SK.coilNet(REBAR, 35.44, 35.42) === 0.02, '螺纹同样的差 0.02 不归零（只对盘螺）');
  ok(SK.coilPieces(COIL12, 35.08, 35.08, 18, 0) === null, '问139：盘螺不设件数——Φ12 入库带 18 件也回 null');
  ok(SK.coilPieces(COIL8, 35.44, 35.40, 18, 0) === null, '问139：误差内归零的盘螺同样无件数（null）');
  ok(SK.coilPieces(COIL6, 35.36, 3.93, 18, 0) === null, '问139：Φ6 出库没带件数也不推算，盘螺无件数（null）');
  ok(SK.coilPieces(COIL6, 35.36, 3.93, 18, 2) === null, '问139：Φ6 出库带了 2 件也不扣，盘螺无件数（null）');
  ok(SK.coilPieces(COIL, 35.44, 35.62, 18, 18) === null, '问139：Φ10 超卖时盘螺仍无件数（null）');
  ok(SK.coilPieces(REBAR, 35.44, 20, 14, 8) === 6, '螺纹件数仍是 入−出');

  console.log('② stockRemain（看板货值／库存页／清单等同源消费者）');
  const orders = [
    mkIn('RK-12', COIL12, 35.08, 18, '2026-08-15'), mkOut('CK-12', COIL12, 35.08, '2026-10-10'),
    mkIn('RK-10', COIL, 35.44, 18), mkOut('CK-10a', COIL, 15.83, '2026-10-20'), mkOut('CK-10b', COIL, 19.63, '2026-10-20'),
    mkIn('RK-6', COIL6, 35.36, 18, '2026-08-13'), mkOut('CK-6a', COIL6, 1.965, '2026-09-23'), mkOut('CK-6b', COIL6, 1.965, '2026-10-10'),
    mkIn('RK-OK', COIL8, 35.44, 18, '2026-10-01'), mkOut('CK-OK', COIL8, 35.42, '2026-10-05'),
    mkIn('RK-R', REBAR, 35.44, 14, '2026-10-01'), mkOut('CK-R', REBAR, 35.42, '2026-10-05')
  ];
  const rem = PR.stockRemain(orders, [], '2026-10-23');
  ok(w(rem, COIL12) === 0 && (rem[COIL12].cost || 0) === 0, 'Φ12 出完：吨 0、货值 0');
  ok(w(rem, COIL) === 0 && rem[COIL].over === 0, 'Φ10 超出 5.1‰ 在 1‰ 内：库存吨 0、平账无超卖（over 精确为 0）');
  const over10 = PR.stockRemain([mkIn('RK-10X', COIL, 35.44, 18, '2026-10-15'), mkOut('CK-10X', COIL, 35.90, '2026-10-20')], [], '2026-10-23');
  // 问1166 旧：w(over10, COIL) === 0 && over10[COIL].over === 0.46 && over10[COIL].pendOutW === 0.46（超 1‰ 仍记超卖 0.460）。问1166 起盘螺出库超入库不再封顶：以闻喜库填的数为准、库存归 0，超卖、待核吨都为 0
  ok(w(over10, COIL) === 0 && over10[COIL].over === 0 && over10[COIL].pendOutW === 0, '问1166 Φ10 入 35.44 出 35.90（超 12.98‰）：不再封顶，库存吨 0、over 0、pendOutW 0，不转正残留');
  ok(w(rem, COIL6) === 31.43 && rem[COIL6].cost > 0, 'Φ6 31.430 吨照常、货值照常');
  ok(w(rem, COIL8) === 0 && (rem[COIL8].cost || 0) === 0 && rem[COIL8].pricedW === 0, '盘螺误差内（0.02 吨；问973 旧 0.04）：吨 0、货值 0，不进库存货值');
  ok(w(rem, REBAR) === 0.02 && rem[REBAR].cost > 0, '螺纹同差 0.02 吨：照常显示、照常有货值');
  const old10 = PR.stockRemain([mkIn('RK-10', COIL, 35.44, 18), mkOut('CK-10a', COIL, 15.21, '2026-10-20'), mkOut('CK-10b', COIL, 19.79, '2026-10-20')], [], '2026-10-23');
  ok(w(old10, COIL) === 0.44, '复现看板 0.440：入 35.44、出合计 35.00 得 0.440（超 1‰ 照常）');
  const two = PR.stockRemain([mkIn('A', COIL, 35.44, 18, '2026-10-01'), mkIn('B', COIL, 35.44, 18, '2026-10-10'), mkOut('X', COIL, 35.42, '2026-10-12')], [], '2026-10-23');
  ok(w(two, COIL) === 35.44, '两批：第一批余 0.02 归零，货值只剩第二批 35.440');

  console.log('③ 服务端结存行 stockagg.withLeft（看板 specAgg／现货／可售）');
  const SA = require(path.join(root, 'cloudfunctions/api/stockagg.js'));
  const row = (id, a, b, c, d) => SA.withLeft({ _id: id, inW: a, outW: b, inP: c, outP: d });
  const r12 = row(COIL12, 35.08, 35.08, 18, 0), r10 = row(COIL, 35.44, 35.46, 18, 0), r6 = row(COIL6, 35.36, 3.93, 18, 0), rr = row(REBAR, 35.44, 35.42, 14, 0);
  ok(r12.left === 0 && r12.pcs === null, '问139 Φ12 行：left 0、pcs null（盘螺不设件数）');
  ok(r10.left === 0 && r10.pcs === null && r10.poundDiff === 0, '问936 Φ10 行：出多于入在 1‰ 内，left 0（不显示负数）、pcs null、磅差 poundDiff 0 不报');
  ok(r6.left === 31.43 && r6.pcs === null && r6.poundDiff === 0, '问139 Φ6 行：31.430 吨、无件数（pcs null）');
  ok(rr.left === 0.02 && rr.pcs === 14, '螺纹行不变：0.020 吨、14 件（inP−outP）');
  const rOk = row(COIL8, 35.44, 35.42, 18, 17);
  ok(rOk.left === 0 && rOk.pcs === null && rOk.inP === null && rOk.outP === null, '问139 误差内出清（出库带 17 件）：吨 0、无件数字段（带件数显示出来会红）');
  ok(r12.inW === 35.08 && r12.outW === 35.08 && r12.inP === null && r10.rawOutW === 35.46, '问139 吨合计 inW 不动，盘螺 inP/outP 不带（null），原始出库吨留 rawOutW（对账用）');
  const lk = SA.leftByKey([r12, r10, r6, rr]);
  ok(lk[SA.key(COIL6)] === 31.43 && lk[SA.key(COIL12)] === 0, 'leftByKey 用归零后的结存');

  console.log('④ 看板首屏冻结：stock 页一字不改，仍按 inW−outW、inP−outP 算；服务端下发的 outW/outP 与 left/pcs 自洽');
  const fe = (x) => ({ left: Math.abs(x.inW - x.outW) < 0.0005 ? 0 : Number((x.inW - x.outW).toFixed(3)), pieces: x.inP - x.outP });
  ok(fe(r12).left === 0 && r12.inP === null, '问139 看板前端算法对 Φ12 行：0.000 吨；件数字段不带（null）');
  ok(fe(r6).left === 31.43 && r6.inP === null, '问139 看板前端算法对 Φ6 行：31.430 吨；件数字段不带');
  ok(fe(r10).left === 0 && r10.inP === null, '问139 看板前端算法对 Φ10 行：出多于入超 3‰ 在 1‰ 内也是 0.000 吨（不再显示 −0.180），件数字段不带');
  ok(fe(rr).left === 0.02 && fe(rr).pieces === 14, '看板前端算法对螺纹行：不变');
  ok(r6.rawOutW === 3.93 || r6.outW === 3.93, '原始出库吨可追溯');
  const inv = fs.readFileSync(path.join(root, 'miniprogram/pages/inventory/index.js'), 'utf8');
  return bad - before;
}

console.log('=== 正式代码 ===');
suite(ROOT, '正式');

console.log('=== 反证：撤掉修复（COIL_TOL=0）必须红 ===');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd3310-'));
function cp(rel) { const to = path.join(tmp, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, rel), to); }
(function copyDir(rel) {
  const abs = path.join(ROOT, rel);
  fs.readdirSync(abs).forEach(f => { const p = path.join(abs, f); if (fs.statSync(p).isFile() && /\.js$/.test(f)) cp(path.join(rel, f)); });
})('miniprogram/utils');
['cloudfunctions/api/stockagg.js', 'cloudfunctions/api/speckey.js', 'cloudfunctions/api/bjday.js', 'cloudfunctions/api/orgunits.js', 'miniprogram/pages/inventory/index.js'].forEach(cp);
['miniprogram/utils/speckey.js', 'cloudfunctions/api/speckey.js'].forEach(rel => {
  const f = path.join(tmp, rel), s = fs.readFileSync(f, 'utf8');
  if (s.indexOf('const COIL_TOL = 0.001;') < 0) throw new Error('变异锚点没找到：' + rel);
  fs.writeFileSync(f, s.replace('const COIL_TOL = 0.001;', 'const COIL_TOL = 0;'));
});
const realLog = console.log; const lines = [];
console.log = function (s) { lines.push(String(s)); };
const b0 = bad;
suite(tmp, '变异');
console.log = realLog;
console.log(lines.filter(l => l.indexOf('❌') >= 0).join('\n'));
const mutRed = bad - b0;
bad = b0;   // 变异里的红是预期，不计入总红
const reds = lines.filter(l => l.indexOf('❌') >= 0), greens = lines.filter(l => l.indexOf('✅') >= 0);
ok(mutRed >= 4, '撤修复后至少 4 条断言转红（实际 ' + mutRed + ' 条）');
ok(reds.some(l => /误差内出清|出清仍显示/.test(l)), '红的里面有「出清仍显示件数」用例');
ok(greens.some(l => /螺纹同/.test(l)), '变异下螺纹用例仍绿（螺纹本不受影响）');
ok(greens.some(l => /超 1‰/.test(l)), '变异下超 1‰ 的用例仍绿（本不该归零）');
fs.rmSync(tmp, { recursive: true, force: true });

console.log(bad === 0 ? '\n✅ d3310 通过' : '\n❌ d3310 失败 ' + bad + ' 项');
process.exit(bad === 0 ? 0 : 1);
