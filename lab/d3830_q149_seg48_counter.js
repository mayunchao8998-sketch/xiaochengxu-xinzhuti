// d3830 问149 页边 48 例外的反证（10-27 口径审核员存疑 2 补）
//   aipage_scan.py B 项对 pages/aiask/index.wxss 里 .seg-today／.seg-mine／.seg-ask 选择器写 48rpx 放行；
//   本演练在临时副本里注入四种写法，证明例外没有外溢：
//   ① 正样：index.wxss 里 .page.v8.seg-mine 写 48 → B 不增
//   ② 非 seg 选择器写 48 → B 必增
//   ③ seg 选择器写 40（不是 48）→ B 必增
//   ④ 同目录别的 wxss 里 seg 选择器写 48 → B 必增
// 临时副本建在系统临时目录，跑完只删本演练自建的目录。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const SCOPE = ['pages/aiask', 'pages/aiask/components/ai-orb', 'components/ai-today', 'components/ai-mine', 'components/ai-snap'];
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };

function mkCopy() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'd3830-'));
  for (const s of SCOPE) { const src = path.join(MP, s); if (fs.existsSync(src)) fs.cpSync(src, path.join(t, s), { recursive: true }); }
  return t;
}
function countB(root) {
  const py = `import sys,json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'lab'))}); import aipage_scan as a; a.ROOT=${JSON.stringify(root)}; print(len(a.scan()[1]))`;
  return +cp.execFileSync('python3', ['-c', py], { encoding: 'utf8', timeout: 120000 }).trim();
}
function trial(name, file, css) {
  const t = mkCopy();
  try { fs.appendFileSync(path.join(t, file), '\n' + css + '\n'); return countB(t); }
  finally { fs.rmSync(t, { recursive: true, force: true }); }
}

const t0 = mkCopy(); let base;
try { base = countB(t0); } finally { fs.rmSync(t0, { recursive: true, force: true }); }
ok(base === 0, `基线 B=0（实 ${base}）`);
const IDX = 'pages/aiask/index.wxss';
ok(trial('①', IDX, '.page.v8.seg-mine{ padding-left:48rpx; padding-right:48rpx; }') === base, '① seg-mine 写 48 放行');
ok(trial('②', IDX, '.page.v8.zz{ padding-left:48rpx; }') > base, '② 非 seg 选择器写 48 判红');
ok(trial('③', IDX, '.page.v8.seg-today{ padding-left:40rpx; }') > base, '③ seg 选择器写 40 判红');
ok(trial('④', 'pages/aiask/x3830.wxss', '.page.v8.seg-ask{ padding-left:48rpx; }') > base, '④ 别的 wxss 里 seg 写 48 判红');

console.log(fail ? `❌ d3830 有 ${fail} 处失败` : `✅ d3830 全过（${pass} 项）`);
process.exit(fail ? 1 : 0);
