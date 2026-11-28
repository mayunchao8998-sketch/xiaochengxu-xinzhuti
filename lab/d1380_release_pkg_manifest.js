'use strict';
// d1380 · 包清单与体积（E2 路）：tools/release_manifest.js 的分组、排除、清点守恒；真仓只读核对＋临时仓夹具＋撤修反证。
// 跑法：node lab/d1380_release_pkg_manifest.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.resolve(__dirname, '..');
const TOOL = process.env.D1380_TOOL || path.join(ROOT, 'tools', 'release_manifest.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = (args, env) => cp.spawnSync(process.execPath, [TOOL].concat(args), { encoding: 'utf8', env: Object.assign({}, process.env, env || {}), maxBuffer: 1 << 28 });
const sh = (cwd, a) => cp.execFileSync('git', a, { cwd, encoding: 'utf8' });

{
  // —— 一、夹具：临时仓 ——
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'd1380-'));
  const put = (p, s) => { const f = path.join(T, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
  sh(T, ['init', '-q']); sh(T, ['config', 'user.email', 'a@b']); sh(T, ['config', 'user.name', 'x']);
  put('miniprogram/app.json', JSON.stringify({ pages: ['pages/a/index'], subpackages: [{ root: 'pages/s1', pages: ['index'] }] }));
  put('miniprogram/app.js', 'App({})'); put('miniprogram/pages/a/index.js', 'Page({})'); put('miniprogram/pages/s1/index.js', 'Page({s:1})');
  put('miniprogram/pages/s1/index.js.bak', 'old'); put('miniprogram/pages/s1/x.bak-0101', 'old'); put('miniprogram/pages/a/y.bak2', 'old'); put('miniprogram/.DS_Store', 'x');
  put('miniprogram/_to_delete_归档/z.js', 'z'); put('cloudfunctions/f1/index.js', 'exports.main=1'); put('cloudfunctions/f1/package.json', '{}');
  put('cloudfunctions/f1/node_modules/m/index.js', 'm'); put('cloudfunctions/f2/index.js', 'exports.main=2'); put('docs/a.md', 'doc'); put('lab/d1.js', 'x');
  sh(T, ['add', '-f', '-A']); sh(T, ['commit', '-q', '-m', 'init']);
  const env = { RM_ROOT: T };
  const j = JSON.parse((() => { const o = path.join(T, '..', 'd1380-out.json'); const r = run(['--out', o], env); ok(r.status === 0, '夹具出清单退出码 0（' + r.status + ' ' + (r.stderr || '').slice(0, 80) + '）'); return fs.readFileSync(o, 'utf8'); })());
  ok(Object.keys(j.packages).join(',') === 'cloud:f1,cloud:f2,main,sub:pages/s1', '分组＝云函数各一、主包、分包各一，不含 docs、lab（实得 ' + Object.keys(j.packages).join(',') + '）');
  ok(j.packages.main.list.map(f => f.p).join(',') === 'miniprogram/app.js,miniprogram/app.json,miniprogram/pages/a/index.js', '主包不含分包文件、.bak、.bak2、.bak-*、.DS_Store、_to_delete_归档');
  ok(j.packages['sub:pages/s1'].files === 1 && j.packages['cloud:f1'].files === 2, '分包 1 个文件；云函数 f1 排掉 node_modules 剩 2 个');
  const why = j.excluded.map(e => e.why).sort().join(',');
  ok(why === '.DS_Store,.bak,.bak-*,.bak2,_to_delete_归档,node_modules', '排除清单带原因（' + why + '）');
  const cnt = Object.values(j.packages).reduce((s, p) => s + p.files, 0);
  ok(cnt + j.excluded.length === 13, '清点守恒：入包 ' + cnt + ' ＋排除 ' + j.excluded.length + ' ＝ miniprogram＋cloudfunctions 下全部 13 个文件');
  ok(j.packages.main.bytes === 'App({})'.length + 'Page({})'.length + fs.statSync(path.join(T, 'miniprogram/app.json')).size, '体积＝入包文件原始字节之和');
  put('cloudfunctions/_to_delete/old.js', 'x'); sh(T, ['add', '-f', '-A']); sh(T, ['commit', '-q', '-m', 'bad']);
  const r2 = run([], env); ok(r2.status === 2, 'cloudfunctions/ 下出现 _to_delete 目录：退出码 2（实得 ' + r2.status + '）');
  fs.rmSync(T, { recursive: true, force: true });
  // —— 二、真仓 HEAD 只读核对 ——
  const r = run(['--rev', 'HEAD']);
  ok(r.status === 0, '真仓 HEAD 出清单退出码 0（' + r.status + '）');
  if (r.status === 0) {
    const m = JSON.parse((() => { const o = path.join(os.tmpdir(), 'd1380-real.json'); run(['--out', o]); return fs.readFileSync(o, 'utf8'); })());
    const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'));
    const subs = (app.subpackages || []).map(s => 'sub:' + s.root.replace(/\/+$/, '')).sort();
    ok(JSON.stringify(Object.keys(m.packages).filter(g => g.startsWith('sub:')).sort()) === JSON.stringify(subs), '分包清单＝app.json subpackages 的 ' + subs.length + ' 个 root 逐个对上');
    const cfs = fs.readdirSync(path.join(ROOT, 'cloudfunctions')).filter(f => fs.statSync(path.join(ROOT, 'cloudfunctions', f)).isDirectory()).map(f => 'cloud:' + f).sort();
    const tracked = new Set(sh(ROOT, ['ls-tree', '-r', '--name-only', 'HEAD', 'cloudfunctions/']).split('\n').filter(Boolean).map(p => 'cloud:' + p.split('/')[1]));
    ok(JSON.stringify(Object.keys(m.packages).filter(g => g.startsWith('cloud:')).sort()) === JSON.stringify(cfs.filter(g => tracked.has(g))), '云函数包＝cloudfunctions/ 下有提交文件的目录 ' + tracked.size + ' 个');
    const total = sh(ROOT, ['ls-tree', '-r', '--name-only', 'HEAD', 'miniprogram/', 'cloudfunctions/']).split('\n').filter(Boolean).length;
    const got = Object.values(m.packages).reduce((s, p) => s + p.files, 0) + m.excluded.length;
    ok(got === total, '清点守恒：入包＋排除＝HEAD 下 miniprogram＋cloudfunctions 全部 ' + total + ' 个（实得 ' + got + '）');
    ok(m.excluded.length === 0 && m.bad.length === 0, '真仓 HEAD 无排除项、无 _to_delete、无软链（排除 ' + m.excluded.length + '，问题 ' + m.bad.length + '）');
    ok(Object.values(m.packages).every(p => p.files > 0 && p.bytes > 0), '每包文件数、字节数都大于 0');
    const kb = o => (o / 1024).toFixed(1);
    console.log('  ·  主包原始 ' + m.packages.main.bytes + ' 字节（' + kb(m.packages.main.bytes) + 'KB，' + m.packages.main.files + ' 个）；分包 ' + subs.length + ' 个；云函数 ' + tracked.size + ' 个；整体摘要 ' + m.digest);
  }
  // —— 三、撤修反证：工具源码在临时副本里被改，对应断言必须红 ——
  if (!process.env.D1380_TOOL) {
  const MUTS = [
    ['M1 不排除 .bak', s => s.replace("[/\\.bak$/, '.bak'], ", ''), '分包 1 个文件'],
    ['M2 不排除 node_modules', s => s.replace(", [/(^|\\/)node_modules(\\/|$)/, 'node_modules']", ''), '排掉 node_modules'],
    ['M3 不识别分包 root', s => s.replace("'sub:' + s.slice", "'main' + s.slice"), '分组＝'],
    ['M4 不报 _to_delete', s => s.replace('bad.push(e.p);', 'void 0;'), '退出码 2'],
  ];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1380m-'));
  const src = fs.readFileSync(TOOL, 'utf8');
  MUTS.forEach(([name, f, key]) => {
    const t = f(src); if (t === src) { ok(false, name + '：替换没生效'); return; }
    const p = path.join(tmp, 'rm.js'); fs.writeFileSync(p, t);
    const r = cp.spawnSync(process.execPath, [__filename], { encoding: 'utf8', env: Object.assign({}, process.env, { D1380_TOOL: p }) });
    ok(r.status !== 0 && r.stdout.includes('❌') && r.stdout.split('\n').some(l => l.includes('❌') && l.includes(key)), name + ' → 红在「' + key + '」');
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('\n' + (bad ? '❌ d1380 有 ' + bad + ' 处不对（共 ' + n + ' 条）' : '✅ d1380 全过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
}
