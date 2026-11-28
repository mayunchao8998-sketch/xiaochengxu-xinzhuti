// 问973（2026-11-12 用户通过）：磅差阈值取 1‰（旧 1%＝0.01，问936；更早 3‰）。
// 覆盖：出库比入库多 ≤1‰ 平账不待核、>1‰ 报超待核；入库比出库多 ≤1‰ 余量清零、>1‰ 照算在库；
//   边界三点（恰 1‰／略超／略低）；全站所有拷贝与正本同值；闻喜库页面不引用阈值。
// 只改阈值，拦／记语义不动：本演练只断言阈值落点，不断言任何拦截行为变化。
// 反证（mut 风格：复制正本到临时目录改一处，断言必须由绿转红，崩溃不算红）：
//   “超”类断言：容差改回旧 1%／放到 2‰ → 必红；“平账／略低”类断言：容差收紧到 0.4‰ → 必红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fail = 0, pass = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } }
function load(dir) {
  Object.keys(require.cache).forEach(k => { if (k.indexOf(dir + path.sep) === 0) delete require.cache[k]; });
  return { SK: require(path.join(dir, 'speckey.js')), F: require(path.join(dir, 'fifo.js')) };
}
const mk = (code, date, mode, spec, w) => ({ _id: code, code, date, mode, wxStatus: (mode === 'out' ? 'done' : undefined),  voided: false, items: [{ spec, weight: w, pieces: 0, costPrice: 3000, salePrice: 3300, saleAmount: Math.round(w * 3300 * 100) / 100 }] });
function run(M, inW, outW) {
  const O = [mk('RK1', '2026-10-01', 'in', '盘螺Φ8', inW), mk('CK1', '2026-10-10', 'out', '盘螺Φ8', outW)];
  const R = M.F.fifoBuild(O, () => ({ costFen: null }), { attribution: 'booking', asOf: '2026-11-12' });
  const d = M.F.coilDiffs(R, '2026-01-01', '2026-12-31', () => true);
  const pend = (R.outs || []).reduce((n, X) => n + (X.allocs || []).filter(a => a.kind === 'UNMATCHED').reduce((m, a) => m + a.milli, 0), 0);
  return { d, pend, net: M.SK.coilNet('盘螺Φ8', inW, outW), exc: M.SK.coilExcess('盘螺Φ8', inW, outW) };
}
// 断言表：kind='over' 用旧值／放宽必红；kind='within' 用收紧必红。每条返回布尔。
const A = [
  ['over', '出库多 1.1‰（入100出100.11）：问1166 不出待核，照填数记磅差 0.110', M => { const r = run(M, 100, 100.11); return r.pend === 0 && r.exc === 0.11 && r.d.length === 1 && r.d[0].pendMilli === 0 && r.d[0].excessMilli === 110; }],
  ['over', '出库略超 1‰（入100出100.101）：问1166 不出待核，照填数记磅差 0.101', M => { const r = run(M, 100, 100.101); return r.pend === 0 && r.exc === 0.101 && r.d.length === 1 && r.d[0].pendMilli === 0 && r.d[0].excessMilli === 101; }],
  ['over', '出库多 1.5‰（入100出100.15）：问1166 不出待核，照填数记磅差 0.150', M => { const r = run(M, 100, 100.15); return r.pend === 0 && r.exc === 0.15 && r.d.length === 1 && r.d[0].pendMilli === 0 && r.d[0].excessMilli === 150; }],
  ['over', '入库多略超 1‰（入100出99.899）：不清零，在库 0.101', M => { const r = run(M, 100, 99.899); return r.net === 0.101; }],
  ['over', '入库多 1.5‰（入100出99.85）：不清零，在库 0.150', M => { const r = run(M, 100, 99.85); return r.net === 0.15; }],
  ['within', '出库恰 1‰（入100出100.100）：平账，不待核，记磅差 0.100', M => { const r = run(M, 100, 100.1); return r.pend === 0 && r.exc === 0 && r.d.length === 1 && r.d[0].excessMilli === 100; }],
  ['within', '出库略低于 1‰（入100出100.099）：平账，不待核', M => { const r = run(M, 100, 100.099); return r.pend === 0 && r.exc === 0; }],
  ['within', '出库 0.5‰（入100出100.05）：平账，不待核', M => { const r = run(M, 100, 100.05); return r.pend === 0 && r.exc === 0; }],
  ['within', '入库多恰 1‰（入100出99.900）：余量清零，在库 0', M => { const r = run(M, 100, 99.9); return r.net === 0; }],
  ['within', '入库多略低于 1‰（入100出99.901）：余量清零，在库 0', M => { const r = run(M, 100, 99.901); return r.net === 0; }],
];
function evalAll(M) { return A.map(a => { try { return !!a[2](M); } catch (e) { return null; } }); }  // null＝崩溃，不算红
console.log('=== 正本 shared ===');
const Ms = load(path.join(ROOT, 'shared'));
ok(Ms.SK.COIL_TOL === 0.001, 'COIL_TOL 为 0.001（1‰；问973 前 0.01）');
evalAll(Ms).forEach((v, i) => ok(v === true, A[i][1]));

console.log('=== 全站拷贝与正本同值（单一来源） ===');
const dirs = ['miniprogram/utils', 'cloudfunctions/ai', 'cloudfunctions/api', 'cloudfunctions/dailyExportMail', 'cloudfunctions/export', 'cloudfunctions/settle', 'cloudfunctions/aitrade/runtime'];
dirs.forEach(d => {
  const t = fs.readFileSync(path.join(ROOT, d, 'speckey.js'), 'utf8');
  const m = t.match(/const COIL_TOL = ([0-9.]+);/);
  ok(m && Number(m[1]) === 0.001, d + '/speckey.js COIL_TOL = 0.001');
  const M = load(path.join(ROOT, d));
  ok(evalAll(M).every(v => v === true), d + ' 十条边界断言全绿');
});

console.log('=== 闻喜库页面不引用阈值（冻结区） ===');
const wx = [];
(function walk(p) { fs.readdirSync(p).forEach(n => { const f = path.join(p, n); const st = fs.lstatSync(f); if (st.isDirectory()) walk(f); else if (/\.js$/.test(n)) wx.push(f); }); })(path.join(ROOT, 'miniprogram/pages/wxtask'));
ok(wx.length > 0 && wx.every(f => !/COIL_TOL|coilDone|coilNet|coilExcess|speckey/.test(fs.readFileSync(f, 'utf8'))), 'pages/wxtask 下 ' + wx.length + ' 个 js 均不引用 COIL_TOL／speckey');

console.log('=== 反证：每条断言配至少一个变异必红（崩溃不算） ===');
const tmp = path.join('/Volumes/尿袋/草稿/问973', 'mut_' + process.pid);
fs.mkdirSync(tmp, { recursive: true });
['speckey.js', 'fifo.js', 'cents.js', 'bjday.js'].forEach(n => fs.copyFileSync(path.join(ROOT, 'shared', n), path.join(tmp, n)));
function mutated(to) {
  const f = path.join(tmp, 'speckey.js'); const s = fs.readFileSync(path.join(ROOT, 'shared/speckey.js'), 'utf8');
  if (s.indexOf('const COIL_TOL = 0.001;') < 0) throw new Error('变异锚点没找到');
  fs.writeFileSync(f, s.replace('const COIL_TOL = 0.001;', 'const COIL_TOL = ' + to + ';'));
  return evalAll(load(tmp));
}
const muts = { over: [['0.01', '改回旧 1%'], ['0.002', '放宽到 2‰']], within: [['0.0004', '收紧到 0.4‰']] };
Object.keys(muts).forEach(kind => muts[kind].forEach(([val, name]) => {
  const res = mutated(val);
  A.forEach((a, i) => { if (a[0] !== kind) return; ok(res[i] === false, '反证（' + name + '）→ 变红：' + a[1]); });
}));
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? '\n❌ d7050 失败 ' + fail + ' 项' : '\n✅ d7050 全绿（通过 ' + pass + '）');
process.exit(fail ? 1 : 0);
