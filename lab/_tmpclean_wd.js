// 问1090-03：_tmpclean.js 的看门狗子进程（独立进程、脱离父进程、不占标准输入输出）。
// 为什么要它：perl alarm 发 SIGALRM、timeout 发 SIGTERM、kill -9 杀演练时，演练自己的 finally／exit 钩子都不跑；
//   Node 在 spawnSync 里阻塞时 JS 的信号处理也跑不了（装了处理器反而把「到点就死」拖到子进程结束）。
//   所以信号一律不接、让内核照常杀，由本进程在父进程死后收拾：先把父进程活着时见过的后代进程（没正常退出才杀）收掉，再删清单里登记的路径。
// 用法（_tmpclean.js 起它）：node _tmpclean_wd.js <父进程 pid> <清单文件>
const fs = require('fs'), cp = require('child_process');
const ppid = Number(process.argv[2]), mf = process.argv[3];
const alive = (p) => { try { process.kill(p, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const seen = new Set();
const snap = () => {
  let out = '';
  try { out = cp.execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8', timeout: 5000 }); } catch (e) { return; }
  const kids = {};
  for (const l of out.split('\n')) { const m = l.trim().split(/\s+/).map(Number); if (m.length === 2 && m[0]) (kids[m[1]] = kids[m[1]] || []).push(m[0]); }
  const walk = (p) => { for (const c of kids[p] || []) { if (c !== process.pid && !seen.has(c)) { seen.add(c); } walk(c); } };
  walk(ppid);
  for (const p of Array.from(seen)) { if (!alive(p)) seen.delete(p); }
};
const finish = () => {
  let txt = ''; try { txt = fs.readFileSync(mf, 'utf8'); } catch (e) { /* 清单没了 */ }
  const lines = txt.split('\n');
  const clean = lines.indexOf('DONE') >= 0;   // 父进程走了正常退出钩子（含 process.exit、未捕获异常）→ 不动它的后代，只清路径
  const paths = new Set();
  for (const l of lines) { if (l[0] === '+') paths.add(l.slice(1)); else if (l[0] === '-') paths.delete(l.slice(1)); }
  if (!clean) {
    snap();
    // 父进程死后后代已被过继给 1 号进程，快照看不到；再按「工作目录落在登记路径里」捞一遍（例如 d474 里 cwd 在拷出来的仓库里的 preflight）
    try {
      const real = Array.from(paths).map((d) => { try { return fs.realpathSync(d); } catch (e) { return d; } });
      const out = cp.execFileSync('lsof', ['-a', '-d', 'cwd', '-Fpn'], { encoding: 'utf8', timeout: 10000, maxBuffer: 1 << 26 });
      let cur = 0;
      for (const l of out.split('\n')) {
        if (l[0] === 'p') cur = Number(l.slice(1));
        else if (l[0] === 'n' && cur && cur !== process.pid && real.some((d) => l.slice(1) === d || l.slice(1).startsWith(d + '/'))) seen.add(cur);
      }
    } catch (e) { /* lsof 不可用就只靠快照 */ }
    for (const p of seen) { try { process.kill(p, 'SIGTERM'); } catch (e) { /* 已走 */ } }
    const t0 = Date.now(); while (Date.now() - t0 < 1500 && Array.from(seen).some(alive)) cp.spawnSync('sleep', ['0.1']);
    for (const p of seen) { if (alive(p)) { try { process.kill(p, 'SIGKILL'); } catch (e) { /* 已走 */ } } }
    const t1 = Date.now(); while (Date.now() - t1 < 1500 && Array.from(seen).some(alive)) cp.spawnSync('sleep', ['0.1']);
  }
  for (const d of paths) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { /* 清不掉就算了，下次同一路径再说 */ } }
  try { fs.unlinkSync(mf); } catch (e) { /* 无 */ }
  process.exit(0);
};
const tick = () => { if (!alive(ppid)) return finish(); snap(); setTimeout(tick, 700); };
tick();
