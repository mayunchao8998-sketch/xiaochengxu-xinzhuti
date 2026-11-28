#!/usr/bin/env node
// 发布包清单、体积与 SHA256（E2 路，d1380～d1381）。只读：只读 git 对象或工作区文件，不联网、不写仓库。
// 用法：
//   node tools/release_manifest.js [--rev <提交>] [--out <文件.json>] [--text]   默认 HEAD，从 git 对象读（工作区脏不影响）
//   node tools/release_manifest.js --worktree [--out …]                          从磁盘读（和 --rev 的结果比对，查有没有没提交的改动）
//   node tools/release_manifest.js --check <文件.json> [--rev …|--worktree]       按保存的清单复算，逐包逐文件对，缺、多、变都列
// 分组：小程序主包（miniprogram/ 去掉各分包根）、每个分包（app.json subpackages.root）、每个云函数目录。
// 不进清单（与 project.config.json packOptions.ignore 同，另加云函数装依赖目录）：*.bak、*.bak2、*.bak-*、_to_delete_归档、.DS_Store、node_modules。
// cloudfunctions/ 下出现名含 _to_delete 的目录：退出码 2（preflight【七十五】同一条）。
// 摘要：每包 sha256( 按路径字节序排好的「相对路径\tSHA256\n」)；整包 sha256( 「包名\t包摘要\n」)。
// 体积为未压缩原始字节；主包体积上限判定仍用 lab/preflight.py【七十四】的估算，本脚本不拿原始字节去比上限。
// 退出码：0 正常（--check 全对）；1 用法或读取错；2 有 _to_delete 目录；3 --check 有差。
'use strict';
const cp = require('child_process'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const argv = process.argv.slice(2);
const arg = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
const has = n => argv.includes('--' + n);
const ROOT = process.env.RM_ROOT || path.resolve(__dirname, '..');
const git = (a, o) => cp.execFileSync('git', ['-C', ROOT].concat(a), Object.assign({ maxBuffer: 1 << 30 }, o || {}));
const EXCL = [[/(^|\/)\.DS_Store$/, '.DS_Store'], [/\.bak$/, '.bak'], [/\.bak2$/, '.bak2'], [/\.bak-[^/]*$/, '.bak-*'],
  [/(^|\/)_to_delete_归档(\/|$)/, '_to_delete_归档'], [/(^|\/)node_modules(\/|$)/, 'node_modules']];
const excl = p => { for (const [re, why] of EXCL) if (re.test(p)) return why; return null; };

function listRev(rev) {
  const out = git(['ls-tree', '-r', '-z', '--full-tree', rev]).toString('utf8').split('\0').filter(Boolean);
  return out.map(l => { const m = /^(\d+) (\w+) (\w+)\t([\s\S]+)$/.exec(l); return { mode: m[1], type: m[2], oid: m[3], p: m[4] }; }).filter(e => e.type === 'blob');
}
function listWork() {
  const res = [];
  const walk = (rel) => { const d = path.join(ROOT, rel); for (const f of fs.readdirSync(d).sort()) {
    const r = rel ? rel + '/' + f : f; if (f === '.git') continue;
    const st = fs.lstatSync(path.join(ROOT, r));
    if (st.isDirectory()) { if (!rel && !['miniprogram', 'cloudfunctions'].includes(f)) continue; walk(r); }
    else res.push({ p: r, mode: st.isSymbolicLink() ? '120000' : '100644' }); } };
  walk('');
  return res;
}
function blobs(rev, ents) {
  const m = new Map();
  if (!ents.length) return m;
  const r = cp.spawnSync('git', ['-C', ROOT, 'cat-file', '--batch'], { input: ents.map(e => e.oid).join('\n') + '\n', maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('git cat-file 失败');
  const buf = r.stdout; let o = 0;
  for (const e of ents) {
    const nl = buf.indexOf(10, o); const h = buf.slice(o, nl).toString().split(' ');
    if (h[1] !== 'blob') throw new Error('不是 blob：' + e.p);
    const n = Number(h[2]); m.set(e.oid, buf.slice(nl + 1, nl + 1 + n)); o = nl + 1 + n + 1;
  }
  return m;
}
function build(mode, rev) {
  let ents = mode === 'work' ? listWork() : listRev(rev);
  ents = ents.filter(e => e.p.startsWith('miniprogram/') || e.p.startsWith('cloudfunctions/'));
  const app = ents.find(e => e.p === 'miniprogram/app.json');
  const readOf = mode === 'work' ? (e => fs.readFileSync(path.join(ROOT, e.p))) : null;
  let bl = null; if (mode !== 'work') bl = blobs(rev, ents.filter(e => !excl(e.p) && e.mode !== '160000'));
  const get = e => mode === 'work' ? readOf(e) : bl.get(e.oid);
  const subRoots = app ? ((JSON.parse(get(app).toString('utf8')).subpackages) || []).map(s => 'miniprogram/' + String(s.root).replace(/\/+$/, '') + '/') : [];
  const groups = {}, excluded = [], bad = [];
  for (const e of ents) {
    if (/(^|\/)_to_delete[^/]*(\/|$)/.test(e.p) && e.p.startsWith('cloudfunctions/') && !excl(e.p)) bad.push(e.p);
    const why = excl(e.p); if (why) { excluded.push({ p: e.p, why }); continue; }
    if (e.mode === '120000') { bad.push(e.p + '（软链）'); continue; }
    let g;
    if (e.p.startsWith('cloudfunctions/')) g = 'cloud:' + e.p.split('/')[1];
    else { const s = subRoots.find(r => e.p.startsWith(r)); g = s ? 'sub:' + s.slice('miniprogram/'.length, -1) : 'main'; }
    const b = get(e); (groups[g] = groups[g] || []).push({ p: e.p, n: b.length, sha256: sha(b) });
  }
  const pk = {};
  for (const g of Object.keys(groups).sort()) {
    const fl = groups[g].sort((a, b) => Buffer.compare(Buffer.from(a.p), Buffer.from(b.p)));
    pk[g] = { files: fl.length, bytes: fl.reduce((s, f) => s + f.n, 0), digest: sha(fl.map(f => f.p + '\t' + f.sha256 + '\n').join('')), list: fl };
  }
  const digest = sha(Object.keys(pk).map(g => g + '\t' + pk[g].digest + '\n').join(''));
  return { tool: 'release_manifest/1', source: mode === 'work' ? 'worktree' : 'git', rev: mode === 'work' ? null : git(['rev-parse', rev]).toString().trim(),
    digest, packages: pk, excluded: excluded.sort((a, b) => a.p < b.p ? -1 : 1), bad };
}
function text(m) {
  const L = ['来源 ' + m.source + (m.rev ? ' ' + m.rev : ''), '整体摘要 ' + m.digest, '包\t文件数\t字节\t摘要'];
  for (const g of Object.keys(m.packages)) { const p = m.packages[g]; L.push(g + '\t' + p.files + '\t' + p.bytes + '\t' + p.digest); }
  L.push('排除 ' + m.excluded.length + ' 个' + (m.bad.length ? '；有问题：' + m.bad.join('、') : '')); return L.join('\n');
}
function diff(a, b) {
  const out = [];
  for (const g of new Set(Object.keys(a.packages).concat(Object.keys(b.packages)))) {
    const x = a.packages[g], y = b.packages[g];
    if (!x) { out.push('多出包 ' + g); continue; } if (!y) { out.push('缺包 ' + g); continue; }
    const mx = new Map(x.list.map(f => [f.p, f.sha256])), my = new Map(y.list.map(f => [f.p, f.sha256]));
    for (const [p, h] of mx) { if (!my.has(p)) out.push('缺 ' + p); else if (my.get(p) !== h) out.push('变 ' + p); }
    for (const p of my.keys()) if (!mx.has(p)) out.push('多 ' + p);
  }
  return out;
}
module.exports = { build, diff, text };
if (require.main === module) {
  try {
    const mode = has('worktree') ? 'work' : 'rev', rev = arg('rev') || 'HEAD';
    const cur = build(mode, rev);
    if (cur.bad.length) { console.error('不合格路径：' + cur.bad.join('、')); if (!has('check')) { console.log(text(cur)); } process.exit(2); }
    if (has('check')) {
      const base = JSON.parse(fs.readFileSync(arg('check'), 'utf8'));
      const d = diff(base, cur);
      if (base.digest !== cur.digest || d.length) { console.log('不一致：整体摘要 ' + base.digest + ' ≠ ' + cur.digest + '\n' + d.join('\n')); process.exit(3); }
      console.log('一致：整体摘要 ' + cur.digest); process.exit(0);
    }
    if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(cur, null, 1) + '\n');
    console.log(has('text') || !arg('out') ? text(cur) : '已写 ' + arg('out') + '，整体摘要 ' + cur.digest);
  } catch (e) { console.error(String(e && e.message || e)); process.exit(1); }
}
