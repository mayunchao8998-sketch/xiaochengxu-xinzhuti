'use strict';
// d1381 · SHA256 计算脚本（E2 路）：tools/release_manifest.js 的哈希、摘要、复核（--check）、git 与工作区一致性；撤修反证。
// 跑法：node lab/d1381_release_sha256.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.resolve(__dirname, '..');
const TOOL = process.env.D1381_TOOL || path.join(ROOT, 'tools', 'release_manifest.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const H = b => crypto.createHash('sha256').update(b).digest('hex');
const run = (T, args) => cp.spawnSync(process.execPath, [TOOL].concat(args), { encoding: 'utf8', env: Object.assign({}, process.env, { RM_ROOT: T }), maxBuffer: 1 << 28 });
const sh = (cwd, a) => cp.execFileSync('git', a, { cwd, encoding: 'utf8' });
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'd1381-'));
const put = (p, s) => { const f = path.join(T, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
sh(T, ['init', '-q']); sh(T, ['config', 'user.email', 'a@b']); sh(T, ['config', 'user.name', 'x']);
put('miniprogram/app.json', '{"pages":["pages/a/index"]}'); put('miniprogram/pages/a/index.js', 'Page({})'); put('miniprogram/pages/a/B.js', 'B');
put('miniprogram/pages/a/a.js', 'a'); put('miniprogram/pages/a/中文.js', '汉'); put('miniprogram/pages/a/empty.js', '');
put('miniprogram/pages/a/crlf.js', 'x\r\ny\r\n'); put('cloudfunctions/f1/index.js', 'exports.main=1'); put('cloudfunctions/f2/index.js', 'exports.main=1');
sh(T, ['add', '-A']); sh(T, ['commit', '-q', '-m', 'init']);
const out = p => { const r = run(T, ['--out', p].concat(process.argv.slice(2).filter(a => a === '--worktree'))); return r.status === 0 ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const O = path.join(os.tmpdir(), 'd1381-a.json');
const m = out(O);
ok(!!m, '出清单成功');
if (m) {
  const fl = m.packages.main.list;
  const byP = Object.fromEntries(fl.map(f => [f.p, f]));
  ok(byP['miniprogram/pages/a/empty.js'].sha256 === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', '空文件 SHA256 ＝ 公开值 e3b0c442…b855');
  ok(byP['miniprogram/pages/a/crlf.js'].sha256 === H(Buffer.from('x\r\ny\r\n')) && byP['miniprogram/pages/a/crlf.js'].n === 6, 'CRLF 文件按原字节算（6 字节，不做换行转换）');
  ok(byP['miniprogram/pages/a/中文.js'].sha256 === H(Buffer.from('汉')) && byP['miniprogram/pages/a/中文.js'].n === 3, '中文文件名与内容：按 UTF-8 原字节');
  const order = fl.map(f => f.p);
  const want = order.slice().sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  ok(JSON.stringify(order) === JSON.stringify(want) && order.indexOf('miniprogram/pages/a/B.js') < order.indexOf('miniprogram/pages/a/a.js'), '路径按字节序排（B 在 a 前，中文在后）');
  const indep = H(fl.map(f => f.p + '\t' + H(fs.readFileSync(path.join(T, f.p))) + '\n').join(''));
  ok(indep === m.packages.main.digest, '主包摘要＝本演练独立用磁盘文件复算的值');
  const all = H(Object.keys(m.packages).map(g => g + '\t' + m.packages[g].digest + '\n').join(''));
  ok(all === m.digest && Object.keys(m.packages).join() === 'cloud:f1,cloud:f2,main', '整体摘要＝各包（含包名）摘要复算值；包名按序');
  const O2 = path.join(os.tmpdir(), 'd1381-b.json'); const m2 = out(O2);
  ok(fs.readFileSync(O, 'utf8') === fs.readFileSync(O2, 'utf8'), '同一提交连出两次，清单逐字相同');
  const rw = run(T, ['--worktree', '--out', path.join(os.tmpdir(), 'd1381-w.json')]);
  const mw = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'd1381-w.json'), 'utf8'));
  ok(mw.digest === m.digest && mw.source === 'worktree' && mw.rev === null, '工作区干净时 --worktree 摘要＝ --rev 摘要');
  // 工作区改一字节、未提交：--rev 不变，--worktree 变，--check 指出哪个文件
  put('miniprogram/pages/a/a.js', 'A');
  ok(run(T, ['--rev', 'HEAD', '--check', O]).status === 0, '未提交的改动不影响 --rev HEAD 的复核（读 git 对象）');
  const c1 = run(T, ['--worktree', '--check', O]);
  ok(c1.status === 3 && c1.stdout.includes('变 miniprogram/pages/a/a.js') && !c1.stdout.includes('变 miniprogram/pages/a/B.js'), '--worktree --check：改过的那一个文件报「变」，退出码 3');
  put('miniprogram/pages/a/a.js', 'a');
  fs.unlinkSync(path.join(T, 'miniprogram/pages/a/B.js')); put('miniprogram/pages/a/new.js', 'n');
  const c2 = run(T, ['--worktree', '--check', O]);
  ok(c2.status === 3 && c2.stdout.includes('缺 miniprogram/pages/a/B.js') && c2.stdout.includes('多 miniprogram/pages/a/new.js'), '删一个、加一个：分别报「缺」「多」');
  fs.unlinkSync(path.join(T, 'miniprogram/pages/a/new.js')); put('miniprogram/pages/a/B.js', 'B');
  ok(run(T, ['--worktree', '--check', O]).status === 0, '还原后复核通过，退出码 0');
  fs.symlinkSync('index.js', path.join(T, 'cloudfunctions/f1/link.js'));
  const c3 = run(T, ['--worktree']); ok(c3.status === 2, '工作区里出现软链：退出码 2（实得 ' + c3.status + '）');
  fs.unlinkSync(path.join(T, 'cloudfunctions/f1/link.js'));
  // 已保存清单被人改了摘要字段（文件列表没动）：整体摘要对不上也要红
  const tam = JSON.parse(fs.readFileSync(O, 'utf8')); tam.digest = '0'.repeat(64); fs.writeFileSync(O2, JSON.stringify(tam));
  ok(run(T, ['--check', O2]).status === 3, '清单文件自身的摘要被改：--check 退出码 3');
  ok(run(T, ['--rev', 'nosuchrev']).status === 1, '不存在的提交：退出码 1，不出空清单');
}
fs.rmSync(T, { recursive: true, force: true });
if (!process.env.D1381_TOOL) {
  const r = cp.spawnSync(process.execPath, [TOOL, '--rev', 'HEAD', '--out', path.join(os.tmpdir(), 'd1381-real.json')], { encoding: 'utf8' });
  const real = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'd1381-real.json'), 'utf8'));
  let okAll = true, cnt = 0;
  const pick = [].concat(...Object.values(real.packages).map(p => p.list.filter((f, i) => i % 23 === 0))).slice(0, 40);
  pick.forEach(f => { const g = cp.execFileSync('git', ['-C', ROOT, 'show', 'HEAD:' + f.p]); if (H(g) !== f.sha256) okAll = false; cnt++; });
  ok(okAll && cnt >= 20, '真仓 HEAD 抽 ' + cnt + ' 个文件：清单里的 SHA256 ＝ 本演练对 git show 内容另算的值');
  const sys = pick.slice(0, 5).every(f => cp.execFileSync('shasum', ['-a', '256'], { input: cp.execFileSync('git', ['-C', ROOT, 'show', 'HEAD:' + f.p]) }).toString().split(' ')[0] === f.sha256);
  ok(sys, '其中 5 个再用系统 shasum -a 256 核一遍，同值');
  console.log('  ·  HEAD 整体摘要 ' + real.digest);
  const MUTS = [
    ['M1 路径排序改成本地化排序', s => s.replace('Buffer.compare(Buffer.from(a.p), Buffer.from(b.p))', 'a.p.localeCompare(b.p, "zh")'), '路径按字节序排'],
    ['M2 哈希只算路径不算内容', s => s.replace('sha256: sha(b) }', 'sha256: sha(Buffer.from(e.p)) }'), '独立用磁盘文件复算'],
    ['M3 整体摘要不含包名', s => s.replace("g + '\\t' + pk[g].digest + '\\n'", "pk[g].digest + '\\n'"), '整体摘要＝各包'],
    ['M4 复核不报「变」', s => s.replace("out.push('变 ' + p)", "void 0"), '报「变」'],
    ['M5 工作区不拦软链', s => s.replace("bad.push(e.p + '（软链）'); continue;", ''), '软链'],
  ];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1381m-')); const src = fs.readFileSync(TOOL, 'utf8');
  MUTS.forEach(([name, f, key]) => {
    const t = f(src); if (t === src) { ok(false, name + '：替换没生效'); return; }
    const p = path.join(tmp, 'rm.js'); fs.writeFileSync(p, t);
    const r2 = cp.spawnSync(process.execPath, [__filename], { encoding: 'utf8', env: Object.assign({}, process.env, { D1381_TOOL: p }) });
    ok(r2.status !== 0 && r2.stdout.split('\n').some(l => l.includes('❌') && l.includes(key)), name + ' → 红在「' + key + '」');
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('\n' + (bad ? '❌ d1381 有 ' + bad + ' 处不对（共 ' + n + ' 条）' : '✅ d1381 全过（' + n + ' 条）'));
process.exit(bad ? 1 : 0);
