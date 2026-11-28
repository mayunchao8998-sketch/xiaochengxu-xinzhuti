// AI 贸易 T01 · 运行副本生成器 tools/build_aitrade_runtime.py 的行为测试（2026-10-03）
// 在 lab/_tmp 下拼一个最小仓库（正本＋生成器），逐条造坏：缺目录、手改正文、手改生成头、多出文件、硬链、软链 → --check 必须红；生成后必须绿。
// 用法：node lab/aitrade/runtime.test.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const TMP = path.join(ROOT, 'lab', '_tmp', 'aitrade-runtime-' + process.pid);
// 2026-10-11 审核（终审修复后判据对齐）期望值改（口径变化）：运行副本 12 份 → 13 份（加 writegate 共同停写闸），夹具与期望份数同步；2026-10-16 13 → 14（加 remind_stock，G15～G20 推送生产者）；10-16 14 → 20（加 custcredit、custname、remind_trend、permtable、planpl、remind_order，跟上 build 脚本事实）
// 2026-10-03 甲⑤ 期望值改（口径变化）：运行副本 11 份 → 12 份（加 timer_source），夹具与期望份数 11→12 同步
// 2026-10-03 审核返修⑤ 期望值改（口径变化）：a81483c 起运行副本 6 份 → 11 份（加 fifo、price、specs、holiday、ai/api），夹具随之补齐
const SRC = ['shared/bjday.js', 'shared/speckey.js', 'shared/cents.js', 'miniprogram/utils/pii.js', 'miniprogram/utils/orgunits.js',
  'miniprogram/utils/state12.js', 'shared/fifo.js', 'miniprogram/utils/price.js', 'miniprogram/utils/specs.js', 'miniprogram/utils/fundbatch.js', 'miniprogram/utils/holiday.js',
  'cloudfunctions/ai/api.js', 'cloudfunctions/ai/remind_stock.js', 'cloudfunctions/ai/remind_trend.js', 'cloudfunctions/ai/custname.js', 'cloudfunctions/ai/custcredit.js', 'cloudfunctions/ai/remind_order.js', 'miniprogram/utils/planpl.js', 'miniprogram/utils/permtable.js', 'cloudfunctions/api/planscope.js', 'shared/timer_source.js', 'shared/writegate.js', 'tools/build_aitrade_runtime.py', 'tools/gen_shared.py'];
let fail = 0, n = 0;
function ok(id, c, m) { n++; if (c) console.log('✅', id, m); else { fail++; console.log('❌', id, m); } }
function py(args) {
  const o = cp.spawnSync('python3', [path.join(TMP, 'tools', 'build_aitrade_runtime.py')].concat(args || []), { cwd: TMP, encoding: 'utf8' });
  return { rc: o.status, out: (o.stdout || '') + (o.stderr || '') };
}
function fresh() {
  fs.rmSync(TMP, { recursive: true, force: true });
  SRC.forEach(function (s) { fs.mkdirSync(path.dirname(path.join(TMP, s)), { recursive: true }); fs.copyFileSync(path.join(ROOT, s), path.join(TMP, s)); });
  fs.mkdirSync(path.join(TMP, 'cloudfunctions', 'aitrade'), { recursive: true });
}
const RT = function (f) { return path.join(TMP, 'cloudfunctions', 'aitrade', 'runtime', f); };

try {
  // 真仓库
  const real = cp.spawnSync('python3', [path.join(ROOT, 'tools', 'build_aitrade_runtime.py'), '--check'], { cwd: ROOT, encoding: 'utf8' });
  ok('r0', real.status === 0, '本仓库 --check：' + (real.stdout || real.stderr).trim());

  fresh();
  let c = py(['--check']);
  ok('r1', c.rc === 1 && /副本目录缺/.test(c.out), '没生成 → --check 红（' + c.out.trim() + '）');
  const b = py([]);
  c = py(['--check']);
  ok('r2', b.rc === 0 && c.rc === 0 && /22 份/.test(c.out), '生成后 --check 绿（' + c.out.trim() + '）');
  const head = fs.readFileSync(RT('cents.js'), 'utf8').split('\n')[0];
  ok('r3', /^\/\/ 生成文件，禁止手改：正本 shared\/cents\.js，由 tools\/build_aitrade_runtime\.py 生成。正本 sha256 [0-9a-f]{64}$/.test(head), '生成头：' + head);
  const body = fs.readFileSync(RT('cents.js'), 'utf8').split('\n').slice(1).join('\n');
  ok('r4', body === fs.readFileSync(path.join(TMP, 'shared', 'cents.js'), 'utf8'), '副本正文＝正本逐字');

  fs.appendFileSync(RT('cents.js'), '// 手改\n');
  c = py(['--check']);
  ok('r5', c.rc === 1 && /正文 SHA ≠ 正本/.test(c.out), '手改副本正文 → 红（' + c.out.trim() + '）');

  py([]);
  fs.appendFileSync(path.join(TMP, 'shared', 'bjday.js'), '// 正本改了\n');
  c = py(['--check']);
  ok('r6', c.rc === 1 && /生成头 SHA 对不上/.test(c.out), '正本改了没重生成 → 红（' + c.out.trim() + '）');
  py([]);
  c = py(['--check']);
  ok('r7', c.rc === 0, '重生成后绿（' + c.out.trim() + '）');

  fs.writeFileSync(RT('extra.js'), '1');
  c = py(['--check']);
  ok('r8', c.rc === 1 && /未登记文件/.test(c.out), '副本目录多出文件 → 红（' + c.out.trim() + '）');
  fs.unlinkSync(RT('extra.js'));

  fs.linkSync(RT('pii.js'), path.join(TMP, 'pii-hard.js'));
  c = py(['--check']);
  ok('r9', c.rc === 1 && /硬链/.test(c.out), '副本是硬链 → 红（' + c.out.trim() + '）');
  fs.unlinkSync(path.join(TMP, 'pii-hard.js'));

  fs.unlinkSync(RT('state12.js'));
  fs.symlinkSync(path.join(TMP, 'miniprogram', 'utils', 'state12.js'), RT('state12.js'));
  c = py(['--check']);
  ok('r10', c.rc === 1 && /软链/.test(c.out), '副本是软链 → 红（' + c.out.trim() + '）');
  const w = py([]);
  ok('r11', w.rc === 1 && fs.lstatSync(RT('state12.js')).isSymbolicLink(), '副本是软链时生成拒写、一处不动（' + w.out.trim() + '）');
  // F04：新云函数目录自包含——每个 require('./…') 都落在目录内且文件存在（部署单个云函数目录时不缺文件）
  const FN = path.join(__dirname, '..', '..', 'cloudfunctions', 'aitrade');
  const bad = [];
  (function walk(d) { fs.readdirSync(d).forEach(function (e) {
    const p = path.join(d, e), st = fs.lstatSync(p);
    if (st.isDirectory()) { if (e !== 'node_modules') walk(p); return; }
    if (!/\.js$/.test(e)) return;
    (fs.readFileSync(p, 'utf8').match(/require\((['"])\.{1,2}\/[^'"]*\1\)/g) || []).forEach(function (m) {
      const rel = m.slice(9, -2), t = path.resolve(path.dirname(p), rel);
      if (t.indexOf(FN + path.sep) !== 0 || !(fs.existsSync(t) || fs.existsSync(t + '.js') || fs.existsSync(path.join(t, 'index.js')))) bad.push(path.relative(FN, p) + ' → ' + rel);
    });
  }); })(FN);
  ok('r12', bad.length === 0, '相对 require 都在 aitrade 目录内且文件存在（' + (bad.join('; ') || '无越界') + '）');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log('AI贸易运行副本：通过 ' + (n - fail) + '、失败 ' + fail + '；退出码 ' + (fail ? 1 : 0));
process.exit(fail ? 1 : 0);
