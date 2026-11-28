// 问973（2026-11-12 用户通过）：COIL_TOL 由 0.01（1%）改 0.001（1‰），本演练全部数字按 1‰ 重算（旧值：出101／101.2／99.5／101.001／99.0／98.5／98.99／100.5+1.2，现依次 100.1／100.12／99.95／100.101／99.9／99.85／99.899／100.05+0.12）；反证改为“改回旧 1%”必红。以下为问936 原头注释：
// d6936 · 问936 盘螺容差 1‰(旧3‰)→1%：全站只认 shared/speckey.js 一个 COIL_TOL（2026-11-11 用户令）
// 用户原话：「一切以闻喜库出库为准，哪怕入库 100 吨、出库出了 101 吨，也是在允许范围内。盘螺是可以有允许误差的……调到 1%，这之内的误差，只要是盘螺，都可以去平账。」
// 覆盖：入100出101 平账为0不报；入100出101.2 报超；螺纹入100出100.5 不平账；入100出99.5（同一常量下一并归 0，后果见交回「拿不准项」）；
//   边界 出101.000 平账 / 101.001 报超；平账留痕（单号、规格、吨、依据）；全站无第二个容差来源（带反证）。
// 反证：把容差改回 0.001、或对螺纹放开 → 必红。
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
let fail = 0, pass = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } }
function load(dir) {
  Object.keys(require.cache).forEach(k => { if (k.indexOf(dir + path.sep) === 0) delete require.cache[k]; });
  return { SK: require(path.join(dir, 'speckey.js')), F: require(path.join(dir, 'fifo.js')) };
}
const mk = (code, date, mode, spec, w) => ({ _id: code, code, date, mode, wxStatus: mode === 'out' ? 'done' : undefined, voided: false, items: [{ spec, weight: w, pieces: 0, costPrice: 3000, salePrice: 3300, saleAmount: Math.round(w * 3300 * 100) / 100 }] });
function run(M, spec, inW, outW) {
  const O = [mk('RK1', '2026-10-01', 'in', spec, inW), mk('CK1', '2026-10-10', 'out', spec, outW)];
  const R = M.F.fifoBuild(O, () => ({ costFen: null }), { attribution: 'booking', asOf: '2026-11-11' });
  const d = M.F.coilDiffs(R, '2026-01-01', '2026-12-31', () => true);
  const pend = (R.outs || []).reduce((n, X) => n + (X.allocs || []).filter(a => a.kind === 'UNMATCHED').reduce((m, a) => m + a.milli, 0), 0);
  return { R, d, pend, net: M.SK.coilNet(spec, inW, outW), exc: M.SK.coilExcess(spec, inW, outW) };
}
function cases(M, tag) {
  const r = {};
  r.a = run(M, '盘螺Φ8', 100, 100.1);        // 平账（旧 101）
  r.b = run(M, '盘螺Φ8', 100, 100.12);      // 报超（旧 101.2）
  r.c = run(M, 'Φ12×9000', 100, 100.5);    // 螺纹不放开
  r.d = run(M, '盘螺Φ8', 100, 99.95);       // 同一常量：归 0（旧 99.5）
  r.e1 = run(M, '盘螺Φ8', 100, 100.100);   // 旧 101.000
  r.e2 = run(M, '盘螺Φ8', 100, 100.101);   // 旧 101.001
  r.f = run(M, '盘螺Φ8', 100, 99.9);   // 旧 99.0
  r.g = run(M, '盘螺Φ8', 100, 99.85);   // 旧 98.5
  return r;
}
function check(M, r) {
  ok(M.SK.COIL_TOL === 0.001, 'COIL_TOL 为 0.001（1‰；问973 旧 0.01）');
  ok(r.a.pend === 0 && r.a.net === 0 && r.a.exc === 0, '入100出100.1：平账，库存0，磅差0，无待核');
  ok(r.a.d.length === 1 && r.a.d[0].pendMilli === 0 && r.a.d[0].excessMilli === 100, '入100出100.1：磅差记账 0.100 吨、未超不待核');
  ok(r.b.pend === 0 && r.b.exc === 0.12 && r.b.d[0].pendMilli === 0 && r.b.d[0].excessMilli === 120, '入100出100.12：问1166 不出待核（待核 ' + r.b.pend + ' 毫吨），出库照填数记账 0.120 吨');
  ok(r.c.d.length === 0 && r.c.exc === 0 && r.c.net < 0, '螺纹入100出100.5：不平账（不进盘螺记账，结存仍为负 ' + r.c.net + '）');
  ok(r.d.net === 0, '入100出99.95：同一常量下归 0');
  ok(r.e1.pend === 0 && r.e1.exc === 0, '边界 出100.100：平账');
  ok(r.e2.pend === 0 && r.e2.exc === 0.101 && r.e2.d[0].pendMilli === 0, '边界 出100.101：问1166 不出待核，照填数记账 0.101 吨');
  ok(r.f.net === 0, '入100出99.9（剩 0.1 恰 1‰）：在库 0（入多于出也走同一常量的后果）'); ok(r.g.net === 0.15, '入100出99.85（剩 0.15 超 1‰）：照旧算在库 0.150');
  const r2 = run(M, '盘螺Φ8', 100, 99.899); ok(r2.net === 0.101, '入100出99.899（剩 0.101 超 1‰）：照旧算在库 0.101');
  const L = r.a.d[0] && M.F.coilBalancedNote(r.a.d[0]);
  ok(L === '' && r.a.d[0].balanced.length === 1 && r.a.d[0].balanced[0].code === 'CK1' && r.a.d[0].balanced[0].spec === '盘螺Φ8' && r.a.d[0].balanced[0].milli === 100, '平账留痕：问1166 不显示说明文字，数据里仍留 单号CK1／规格／0.100 吨');
  ok(r.b.d[0].pendMilli === 0 && r.b.d[0].balanced.length === 1 && r.b.d[0].balanced[0].milli === 120, '超限行：问1166 不另报待核（pendMilli 为 0），0.120 吨记在平账数据里');
  // 口径2：入多于出的余量清零同样留痕（单号、吨数、千分比），并进日报行与导出
  const cf = r.f.d[0];
  ok(cf && cf.cleared && cf.cleared.length === 1 && cf.cleared[0].code === 'RK1' && cf.cleared[0].milli === 100 && Math.abs(cf.cleared[0].permille - 1) < 1e-9 && cf.excessMilli === 0, '余量清零留痕：入100出99.9 → coilDiffs 有单号 RK1、0.100 吨、1.00‰，且不记磅差');
  ok(M.F.coilClearedNote(cf) === '', '余量清零说明：问1166 不显示‰说明文字（数据里清零留痕仍在，见上一条）');
  ok(!r.g.d.length || !(r.g.d[0].cleared || []).length, '入100出99.85（剩 0.15 超 1‰）：不清零、无清零留痕');
  ok(!r.a.d.length || !(r.a.d[0].cleared || []).length, '入100出100.1（出多于入）：无清零留痕');
  // 口径2 日报行：只清零的规格也有一行；窗口外不重复报
  const O2 = [mk('RK1', '2026-10-01', 'in', '盘螺Φ8', 100), mk('CK1', '2026-10-10', 'out', '盘螺Φ8', 99.9)];
  const R2 = M.F.fifoBuild(O2, () => ({ costFen: null }), { attribution: 'booking', asOf: '2026-11-11' });
  ok(M.F.coilDiffs(R2, '2026-10-10', '2026-10-10', () => true).some(d => (d.cleared || []).length === 1), '清零按最后一次出库日算：当日窗口报一次');
  ok(M.F.coilDiffs(R2, '2026-10-11', '2026-11-11', () => true).every(d => !(d.cleared || []).length), '清零日之后的窗口不重复报');
  // 口径 item3：同规格先平账、后又超限，超限那一支文案带上之前平掉的那笔
  const O3 = [mk('RK1', '2026-10-01', 'in', '盘螺Φ8', 100), mk('CK1', '2026-10-10', 'out', '盘螺Φ8', 100.05), mk('CK2', '2026-10-12', 'out', '盘螺Φ8', 0.12)];
  const R3 = M.F.fifoBuild(O3, () => ({ costFen: null }), { attribution: 'booking', asOf: '2026-11-11' });
  const d3 = M.F.coilDiffs(R3, '2026-01-01', '2026-12-31', () => true)[0];
  ok(d3 && d3.pendMilli === 0 && d3.balanced.length === 2 && d3.balanced[0].code === 'CK1' && d3.balanced[0].milli === 50 && d3.balanced[1].code === 'CK2' && d3.balanced[1].milli === 120 && M.F.coilBalancedNote(d3) === '', '先平账（CK1 0.050 吨）后又出（CK2 0.120 吨）：同规格汇总两笔数据都在，不待核、不出说明文字');
  { const KP = require(path.join(ROOT, 'miniprogram/utils/kpi.js')); const L = KP.coilLines(R3, '2026-01-01', '2026-12-31'); ok(Array.isArray(L) && L.length === 0, '日报行：问1166 日报不再出磅差／‰行：' + JSON.stringify(L)); }
}
console.log('=== 正本 shared ===');
const Mshared = load(path.join(ROOT, 'shared'));
check(Mshared, cases(Mshared));

console.log('=== 全站只有一个容差来源 ===');
function scan(files) {
  const bad = [];
  files.forEach(f => {
    const txt = f.text.split('\n');
    txt.forEach((ln, i) => {
      const code = ln.replace(/\/\/.*$/, '');
      if (/const\s+COIL_TOL[A-Z_]*\s*=/.test(code) && !f.isSource) bad.push(f.name + ':' + (i + 1));
      else if (f.isSource && /COIL_TOL[A-Z_]+\s*=/.test(code)) bad.push(f.name + ':' + (i + 1) + '（第二个常量）');
      else if (f.isSource && /^\s*const COIL_TOL = 0\.\d+;\s*$/.test(code)) { /* 问973：正本里那一行定义本身（值 0.001 会撞下面的硬编码正则），只放过 speckey.js 的这一行 */ }
      else if (/(盘螺|coil|COIL|Coil)/.test(code) && /(\*\s*0\.00[0-9]+|0\.00[13]\b|[<>]=?\s*0\.00[13]\b|3\s*\/\s*1000|1\s*\/\s*1000)/.test(code) && !/toFixed|0\.0005/.test(code)) bad.push(f.name + ':' + (i + 1) + '（硬编码容差）');
    });
  });
  return bad;
}
function walk(dir, out) { fs.readdirSync(dir).forEach(n => { if (n === 'node_modules' || n === '.git') return; const p = path.join(dir, n), st = fs.lstatSync(p); if (st.isSymbolicLink()) return; if (st.isDirectory()) walk(p, out); else if (/\.js$/.test(n)) out.push(p); }); return out; }
const files = walk(path.join(ROOT, 'miniprogram'), []).concat(walk(path.join(ROOT, 'cloudfunctions'), []));
const loaded = files.map(p => { const t = fs.readFileSync(p, 'utf8'); const rel = path.relative(ROOT, p); return { name: rel, text: t, isSource: /(^|\/)speckey\.js$/.test(rel) }; });
const bad = scan(loaded);
ok(bad.length === 0, '全 miniprogram／cloudfunctions 无独立容差常量或硬编码（命中 ' + bad.length + '）' + bad.slice(0, 5).join('、'));
const defs = loaded.filter(f => /const COIL_TOL = /.test(f.text));
const srcSha = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'shared/speckey.js'))).digest('hex');
ok(defs.every(f => /(^|\/)speckey\.js$/.test(f.name)) && defs.length >= 7, 'COIL_TOL 只在 speckey.js（正本＋' + (defs.length) + ' 份生成拷贝）里定义');
ok(defs.every(f => f.text.split('\n')[0].indexOf('生成文件，禁止手改') >= 0 && f.text.indexOf(srcSha.slice(0, 12)) >= 0 || f.text.indexOf('生成文件') < 0 && false), '所有拷贝首行是生成头且 sha 对正本');
const stm = fs.readFileSync(path.join(ROOT, 'cloudfunctions/settle/stmtcheck.js'), 'utf8');
ok(/const \{ COIL_TOL \} = require\('\.\/speckey\.js'\)/.test(stm), 'settle/stmtcheck.js 引 speckey.COIL_TOL，不自留字面量');
console.log('  -- 反证：塞一个独立常量，扫描必须报出 --');
ok(scan([{ name: 'fake.js', text: 'const COIL_TOL = 0.003;', isSource: false }]).length === 1, '反证1：独立 COIL_TOL 被抓');
ok(scan([{ name: 'fake.js', text: 'const ok = isCoil(s) && diff <= base * 0.003;', isSource: false }, { name: 'fake2.js', text: "if (isCoil(s) && d < w * 0.001) return 0;", isSource: false }]).length === 2, '反证2：盘螺行里的 * 0.003／0.001 硬编码被抓');
ok(scan([{ name: 'speckey.js', text: 'const COIL_TOL_REMAIN = 0.003;', isSource: true }]).length === 1, '反证3：speckey 里再加第二个常量被抓');

console.log('=== 反证：改回旧 1%（问973 前）／对螺纹放开必红 ===');
const tmp = path.join('/Volumes/尿袋/草稿/问936', 'mut_' + process.pid);
fs.mkdirSync(tmp, { recursive: true });
['speckey.js', 'fifo.js', 'cents.js', 'bjday.js'].forEach(n => fs.copyFileSync(path.join(ROOT, 'shared', n), path.join(tmp, n)));
function mutate(from, to, file) { const f = path.join(tmp, file || 'speckey.js'); const s = fs.readFileSync(f, 'utf8'); if (s.indexOf(from) < 0) throw new Error('变异锚点没找到：' + from); fs.writeFileSync(f, s.replace(from, to)); }
function redOf(label, fn) {
  const before = fail, bp = pass; const log = console.log; console.log = () => {};
  try { const M = load(tmp); check(M, cases(M)); } catch (e) { fail++; } finally { console.log = log; }
  const red = fail > before; fail = before; pass = bp; ok(red, '反证：' + label + ' → 断言变红');
  ['speckey.js'].forEach(n => fs.copyFileSync(path.join(ROOT, 'shared', n), path.join(tmp, n)));
}
mutate('const COIL_TOL = 0.001;', 'const COIL_TOL = 0.01;'); redOf('容差改回旧 1%（问973 前）');
mutate('function isCoil(spec) { return String(spec === null || spec === undefined ? \'\' : spec).indexOf(\'盘螺\') >= 0; }', 'function isCoil(spec) { return true; }'); redOf('对螺纹放开');
mutate('const COIL_TOL = 0.001;', 'const COIL_TOL = 0.002;'); redOf('容差放到 2‰');
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? '\n❌ d6936 失败 ' + fail + ' 项' : '\n✅ d6936 全绿（通过 ' + pass + '）');
process.exit(fail ? 1 : 0);
