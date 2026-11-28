#!/usr/bin/env node
// 问092-1 N18 测试提速：演练的「跑法」工具。只管怎么挑、怎么并行、怎么缓存，不碰任何演练的断言和判分。
// 用法（在 lab/ 下）：
//   node fastrun.js --sample 30 [--jobs 4]        抽样：按文件名排序后等距取 N 个
//   node fastrun.js --changed [基准提交]           按改动影响面挑：git diff 改到的文件，被哪些演练点名就跑哪些
//   node fastrun.js --list 文件                    文件里一行一个演练名
//   node fastrun.js --all                          全部演练（不替代 runall.sh，只是更快的跑法；不要和别的整轮并发）
// 通用：--jobs N 并行度（默认 4，上限 6，1 即串行）；--timeout 秒（默认 300，到点只杀自己起的那个子进程）；
//       --out 文件 逐个记「名 TAB 退出码 TAB 末行」，改前改后拿它逐行比；--no-cache 不开编译缓存。
// 守则：
//   1 每个演练仍是独立 node 进程，互不共享内存，缓存不跨断言（编译缓存只存字节码，键是源码内容，源码变了自动失效）。
//   2 并行跑出的失败一律再串行重跑一次，以串行结果为准（防并行抢文件造成的假红）；并行跑出的通过照单收，不会被改成别的。
//   3 不会跳过、不会删减任何演练；drill.js 与 runall.sh 一样永久跳过。
//   4 退出码：有任何失败 / 超时 / 一个都没跑 = 非零。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const HERE = __dirname, ROOT = path.join(HERE, '..');
const argv = process.argv.slice(2);
const opt = n => { const i = argv.indexOf(n); return i < 0 ? null : (argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[i + 1]); };
const sortV = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const allDrills = () => fs.readdirSync(HERE).filter(f => /^d.*\.js$/.test(f) && f !== 'drill.js').sort(sortV);

// 影响面：改到的文件被演练点名（路径或带目录的末两段）就算受影响；改到演练自己就跑它；改到 lab 公共件（load/mpload/stubs/lib_*）就全跑
function pickChanged(base) {
  const names = cp.execFileSync('git', ['-c', 'core.quotepath=false', 'diff', '--name-only', base || 'HEAD'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').concat(cp.execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n')).filter(Boolean);
  const all = allDrills();
  if (names.some(f => /^lab\/(load|mpload|runall_lib|fastrun)\.|^lab\/stubs\/|^lab\/lib_|^lab\/node_modules\//.test(f))) return { all: true, names, list: all, why: '改到 lab 公共件，全跑' };
  const hit = new Set();
  const texts = {};
  for (const d of all) texts[d] = fs.readFileSync(path.join(HERE, d), 'utf8');
  for (const f of names) {
    if (/^lab\/d[^/]*\.js$/.test(f)) { const b = path.basename(f); if (all.includes(b)) hit.add(b); continue; }
    if (!/^(miniprogram|cloudfunctions|shared|lab)\//.test(f)) continue;
    const parts = f.replace(/\.[a-z]+$/, '').split('/');
    const keys = [f.replace(/^lab\//, ''), parts.slice(-2).join('/') + path.extname(f), f];
    const stem = parts.slice(-2).join('/');
    for (const d of all) { const t = texts[d]; if (keys.some(k => t.includes(k)) || t.includes(stem)) hit.add(d); }
  }
  return { all: false, names, list: [...hit].sort(sortV), why: '按点名挑出' };
}

function pickList() {
  const all = allDrills();
  let r;
  if (opt('--all')) r = all;
  else if (opt('--sample')) { const n = Math.max(1, parseInt(opt('--sample'), 10) || 30); const step = all.length / n; r = Array.from({ length: n }, (_, i) => all[Math.floor(i * step)]); }
  else if (opt('--list')) r = fs.readFileSync(opt('--list'), 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
  else if (opt('--changed')) { const c = pickChanged(typeof opt('--changed') === 'string' ? opt('--changed') : 'HEAD'); console.error(`影响面：改动文件 ${c.names.length} 个，${c.why}，演练 ${c.list.length} 个`); r = c.list; }
  else { console.error('用法见文件头：--sample N | --changed [基准] | --list 文件 | --all'); process.exit(2); }
  return r.filter(f => f !== 'drill.js');
}

const env = Object.assign({}, process.env);
if (env.UNITSTOCK_LEGACY_NEW === undefined) env.UNITSTOCK_LEGACY_NEW = '1';
if (!opt('--no-cache')) { env.NODE_COMPILE_CACHE = env.NODE_COMPILE_CACHE || path.join(os.tmpdir(), 'lab-compile-cache-' + process.getuid()); }
const TIMEOUT = (parseInt(opt('--timeout'), 10) || 300) * 1000;
const JOBS = Math.max(1, Math.min(6, parseInt(opt('--jobs'), 10) || 4));
const lastLine = s => { const l = s.split('\n').map(x => x.trimEnd()).filter(Boolean); return l.length ? l[l.length - 1] : ''; };

function runOne(file) {
  return new Promise(res => {
    const t0 = Date.now();
    const c = cp.spawn('node', [file], { cwd: HERE, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', timedOut = false;
    c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { err += d; });
    const timer = setTimeout(() => { timedOut = true; c.kill('SIGKILL'); }, TIMEOUT);
    c.on('close', code => { clearTimeout(timer); res({ file, code: timedOut ? 124 : code, last: timedOut ? '(超时被杀)' : (lastLine(out) || lastLine(err)), ms: Date.now() - t0 }); });
  });
}

async function pool(files, jobs) {
  const results = new Array(files.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, async () => {
    while (next < files.length) { const i = next++; results[i] = await runOne(files[i]); }
  }));
  return results;
}

(async () => {
  const files = pickList();
  if (!files.length) { console.log('没有挑到演练：失败（一个都没跑不算过）'); process.exit(1); }
  const t0 = Date.now();
  let res = await pool(files, JOBS);
  let rechecked = 0;
  if (JOBS > 1) {
    const bad = res.map((r, i) => r.code !== 0 ? i : -1).filter(i => i >= 0);
    for (const i of bad) { res[i] = Object.assign(await runOne(files[i]), { rechecked: true }); rechecked++; }
  }
  const wall = Date.now() - t0;
  const failed = res.filter(r => r.code !== 0);
  if (opt('--out') && opt('--out') !== true) fs.writeFileSync(opt('--out'), res.map(r => `${r.file}\t${r.code}\t${r.last}`).join('\n') + '\n');
  for (const r of failed) console.log(`✗ ${r.file}（退出码 ${r.code}）${r.last}`);
  console.log(`演练 ${res.length} 个，并行 ${JOBS}，总耗时 ${(wall / 1000).toFixed(1)} 秒，并行失败后串行复核 ${rechecked} 个；通过 ${res.length - failed.length}、失败 ${failed.length}`);
  process.exit(failed.length ? 1 : 0);
})();
