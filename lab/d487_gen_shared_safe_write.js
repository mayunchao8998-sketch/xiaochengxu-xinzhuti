// d487 · 2026-10-02 代码：tools/gen_shared.py 写镜像不越界（审核 E1～E3）。
// 在临时目录搭一份迷你仓库（tools/gen_shared.py + shared/ + 六个镜像目录），先把正本 cents.js 改一行，让「正常写」会改 18 份里的 6 份；
// 再造各种坏现场，核：退出 1、临时仓库内外每个文件（类型+内容）一个没变、没有残留临时文件。
//   h0 正常：退出 0，18 份镜像 --check 过，没有残留临时文件
//   h1 E1 一份镜像是硬链（链到仓库外的文件）：拒写，仓库外那份不变；--check 报「硬链」
//   h2 E2 中间一级目录是软链（cloudfunctions/ai → 仓库外）：绕开入口预检、直接调 write_all 也拒
//   h3 E3 一份镜像是 FIFO：拒写、不卡住
//   h4 E3 最后一个目录不可写（建临时文件那一步失败）：前面五个目录一份没换、临时文件清干净
// 反证（临时副本改坏 gen_shared.py，子进程重跑）：N1 不核 st_nlink → h1 红；N2 目录不带 O_NOFOLLOW → h2 红；
//   N3 不核普通文件 → h3 红；N4 换回原来的逐个 O_TRUNC 直写 → h1、h4 红；N5 失败不清临时文件 → h4 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.resolve(__dirname, '..');
const CHILD = process.env.D487_CHILD === '1';
const GS = process.env.D487_GS || path.join(ROOT, 'tools/gen_shared.py');
// 2026-10-03 正本清单随 tools/gen_shared.py 加了 fifo.js（V1-2）、timer_source.js（甲⑤，只给 api / ai）：迷你仓库要带齐，否则生成器找不到正本退出 1。
//   判据（改 6 份 cents.js、各反证）一字未改。
// 2026-10-11 审核（终审修复后判据对齐）：gen_shared.py 的正本表多了 writegate.js（共同停写闸，只发 api、settle、export 三处），迷你仓库照搭；判据一字未改
// 2026-10-26 问140 回补：gen_shared.py 正本表已加 wbmismatch.js（只 api、dailyExportMail），迷你仓库照搭；判据一字未改
// 2026-11-05 问589：迷你仓库的正本表不再手抄——直接读正本 tools/gen_shared.py 的 SOURCES／TARGETS／ONLY（手抄表漏过 oprtext.js，五条反证全红）；判据一字未改
const TBL = (() => {
  const r = cp.spawnSync('python3', ['-c', 'import importlib.util, sys, json\n'
    + 'sp = importlib.util.spec_from_file_location("g", sys.argv[1]); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)\n'
    + 'print(json.dumps({"S": m.SOURCES, "T": m.TARGETS, "O": m.ONLY}))\n', path.join(ROOT, 'tools/gen_shared.py')], { encoding: 'utf8', timeout: 20000 });
  try { return JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { console.log('❌ d487 读不出 tools/gen_shared.py 的正本表：' + ((r.stderr || '') + (r.error ? r.error.code : '')).trim()); process.exit(1); }
})();
const SOURCES = TBL.S, TARGETS = TBL.T, ONLY = TBL.O;
if (!(Array.isArray(SOURCES) && SOURCES.length >= 8 && SOURCES.indexOf('cents.js') >= 0 && Array.isArray(TARGETS) && TARGETS.length === 6)) { console.log('❌ d487 正本表不像样：' + JSON.stringify(TBL)); process.exit(1); }
const tgtOf = n => ONLY[n] || TARGETS;
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 搭迷你仓库：base/repo 是仓库，base/out 是仓库外
function build() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'd487-')), repo = path.join(base, 'repo'), out = path.join(base, 'out');
  fs.mkdirSync(path.join(repo, 'tools'), { recursive: true }); fs.mkdirSync(path.join(repo, 'shared')); fs.mkdirSync(out);
  fs.copyFileSync(GS, path.join(repo, 'tools/gen_shared.py'));
  SOURCES.forEach(n => fs.copyFileSync(path.join(ROOT, 'shared', n), path.join(repo, 'shared', n)));
  TARGETS.forEach(t => { fs.mkdirSync(path.join(repo, t), { recursive: true }); SOURCES.filter(n => tgtOf(n).indexOf(t) >= 0).forEach(n => fs.copyFileSync(path.join(ROOT, t, n), path.join(repo, t, n))); });
  fs.appendFileSync(path.join(repo, 'shared/cents.js'), '// d487 改一行，正常写会改 6 份 cents.js 镜像\n');
  return { base, repo, out };
}
// 快照：相对路径 → 类型+内容 sha（软链记目标，FIFO 只记类型）
function snap(dir) {
  const m = {};
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f), r = path.relative(dir, p), st = fs.lstatSync(p);
      if (st.isSymbolicLink()) m[r] = 'L:' + fs.readlinkSync(p);
      else if (st.isDirectory()) { m[r] = 'D'; walk(p); }
      else if (st.isFIFO()) m[r] = 'F';
      else m[r] = 'R:' + st.nlink + ':' + crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  })(dir);
  return m;
}
const diff = (a, b) => Object.keys(Object.assign({}, a, b)).filter(k => a[k] !== b[k]);
const gen = (repo, args) => cp.spawnSync('python3', [path.join(repo, 'tools/gen_shared.py')].concat(args || []), { encoding: 'utf8', timeout: 20000 });
const direct = repo => cp.spawnSync('python3', ['-c', 'import importlib.util, sys\n'
  + 'sp = importlib.util.spec_from_file_location("g", sys.argv[1]); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)\n'
  + 'e = m.write_all(sys.argv[2]); print(e or "OK"); sys.exit(1 if e else 0)\n', path.join(repo, 'tools/gen_shared.py'), repo], { encoding: 'utf8', timeout: 20000 });
const tail = r => ((r.stdout || '') + (r.stderr || '') + (r.error ? ' ' + r.error.code : '')).trim().split('\n').pop();
const temps = s => Object.keys(s).filter(k => /\.gen_shared\.\d+\.(tmp|back)$/.test(k));

function main() {
  console.log('\n① h0 正常写');
  { const { base, repo } = build(); const b = snap(repo); const r = gen(repo); const a = snap(repo); const c = gen(repo, ['--check']);
    const ch = diff(b, a);
    ok('h0', r.status === 0 && c.status === 0 && ch.length === 6 && ch.every(k => /cents\.js$/.test(k)) && !temps(a).length, '退出 ' + r.status + '，改了 ' + ch.length + ' 份（应 6 份 cents.js），--check ' + c.status + '，残留临时 ' + temps(a).length);
    fs.rmSync(base, { recursive: true, force: true }); }

  console.log('\n② h1 E1 镜像是硬链（链到仓库外）');
  { const { base, repo, out } = build(); const m = path.join(repo, 'cloudfunctions/export/cents.js'), x = path.join(out, 'victim.js');
    fs.copyFileSync(m, x); fs.unlinkSync(m); fs.linkSync(x, m);
    const b = snap(base); const r = gen(repo); const a = snap(base); const c = gen(repo, ['--check']);
    ok('h1', r.status === 1 && !diff(b, a).length, '退出 ' + r.status + '，仓库内外变动 ' + diff(b, a).length + ' 处（' + diff(b, a).slice(0, 3).join('、') + '）：' + tail(r));
    ok('h1c', c.status === 1 && /硬链/.test(c.stdout), '--check 报硬链：' + tail(c));
    fs.rmSync(base, { recursive: true, force: true }); }

  console.log('\n③ h2 E2 中间目录是软链（绕过入口预检，直接调 write_all）');
  { const { base, repo, out } = build(); const d = path.join(repo, 'cloudfunctions/ai'), o = path.join(out, 'ai');
    fs.renameSync(d, o); fs.symlinkSync(o, d);
    const b = snap(base); const r = direct(repo); const a = snap(base);
    ok('h2', r.status === 1 && !diff(b, a).length, '退出 ' + r.status + '，仓库内外变动 ' + diff(b, a).length + ' 处（' + diff(b, a).slice(0, 3).join('、') + '）：' + tail(r));
    fs.rmSync(base, { recursive: true, force: true }); }

  console.log('\n④ h3 E3 镜像是 FIFO');
  { const { base, repo } = build(); const m = path.join(repo, 'cloudfunctions/settle/speckey.js');
    fs.unlinkSync(m); cp.spawnSync('mkfifo', [m]);
    const b = snap(base); const r = gen(repo); const a = snap(base);
    ok('h3', !r.error && r.status === 1 && !diff(b, a).length, '退出 ' + r.status + (r.error ? '（' + r.error.code + '）' : '') + '，变动 ' + diff(b, a).length + ' 处：' + tail(r));
    fs.rmSync(base, { recursive: true, force: true }); }

  console.log('\n⑤ h4 E3 最后一个目录不可写（写临时文件失败）');
  { const { base, repo } = build(); const d = path.join(repo, 'cloudfunctions/settle');
    fs.chmodSync(d, 0o555);
    const b = snap(base); const r = gen(repo); const a = snap(base);
    fs.chmodSync(d, 0o755);
    ok('h4', r.status === 1 && !diff(b, a).length && !temps(a).length, '退出 ' + r.status + '，变动 ' + diff(b, a).length + ' 处（' + diff(b, a).slice(0, 3).join('、') + '），残留临时 ' + temps(a).length + '：' + tail(r));
    fs.rmSync(base, { recursive: true, force: true }); }
}

const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('没找到：' + a.slice(0, 50)); return s.replace(a, b); };
const MUTS = {
  N1: { want: ['h1'], f: rep("    if st.st_nlink != 1:\n        raise OSError('是硬链", "    if False:\n        raise OSError('是硬链") },
  N2: { want: ['h2'], f: rep("DIRFL = os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0) | NOFOLLOW", "DIRFL = os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0)") },
  N3: { want: ['h3'], f: rep("    if not stat.S_ISREG(st.st_mode):\n        raise OSError('不是普通文件", "    if False:\n        raise OSError('不是普通文件") },
  N4: { want: ['h1', 'h4'], f: rep("    err = write_all()\n", "    for name in SOURCES:\n        w = want(name)\n        for t in TARGETS:\n            fd = os.open(os.path.join(ROOT, t, name), os.O_WRONLY | os.O_CREAT | os.O_TRUNC | NOFOLLOW, 0o644)\n            with os.fdopen(fd, 'wb') as f:\n                f.write(w)\n    err = None\n") },
  N5: { want: ['h4'], f: rep("        for t, tmp in temps:\n            try:\n                os.unlink(tmp, dir_fd=dirs[t])", "        for t, tmp in []:\n            try:\n                os.unlink(tmp, dir_fd=dirs[t])") }
};
function mutate(k) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd487m-'));
  let found = 1, src = fs.readFileSync(GS, 'utf8');
  try { src = MUTS[k].f(src); } catch (e) { found = 0; }
  fs.writeFileSync(path.join(tmp, 'gen_shared.py'), src);
  const r = found ? cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D487_CHILD: '1', D487_GS: path.join(tmp, 'gen_shared.py') }), encoding: 'utf8' }) : { stdout: '' };
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { found, red: MUTS[k].want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

console.log('\n【d487】gen_shared.py 写镜像：硬链、软链目录、FIFO、半路失败一律拒写，仓库内外零改动');
try { main(); } catch (e) { console.error(e); bad++; }
if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
console.log('\n══ 反证：改坏后目标项必须报红 ══');
Object.keys(MUTS).forEach(k => {
  const x = mutate(k);
  ok('m' + k, x.found && x.red.length === MUTS[k].want.length, k + (x.found ? '' : '（没找到要改的行）') + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length === MUTS[k].want.length ? '' : ' 子进程末行：' + x.tail));
});
console.log(bad ? `\n❌ d487 有 ${bad} 处不对` : '\n✅ d487 全部通过');
process.exit(bad ? 1 : 0);
