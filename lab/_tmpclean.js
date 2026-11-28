// 问1090-03：演练临时目录统一清理（共享小模块）。
// 用法：演练文件头加 require('./_tmpclean.js')；之后 fs.mkdtempSync / fs.mkdtemp 在系统临时目录（os.tmpdir()）下建的目录自动登记，
//   固定名的临时文件／目录（含子进程写出的）用 tc.track(路径) 登记；有意长期留的缓存用 tc.keep(路径)。
//   正常退出、process.exit、未捕获异常：'exit' 事件里同步清。
//   被信号杀（SIGALRM＝perl alarm、SIGTERM、SIGINT、SIGHUP，连 SIGKILL 也算）：Node 在 spawnSync 阻塞时 JS 信号处理器根本跑不了，
//   装了还会把「到点就死」拖到子进程结束，所以不接信号、让内核照常杀（退出状态仍是被该信号杀，不吞失败），
//   由登记时起的看门狗子进程（lab/_tmpclean_wd.js）在父进程死后约 1 秒内清路径，并先收掉父进程留下的孤儿后代进程（rsync、preflight 之类）。
// 盲区：看门狗本身被一并 kill -9 的话无人收拾；子进程里自己建的目录由子进程里的演练自己 require 本模块清。
const fs = require('fs'), os = require('os'), path = require('path');

const G = '__lab_tmpclean__';
if (!global[G]) {
  const st = { dirs: new Set(), kept: new Set(), done: false };
  global[G] = st;
  const real = (p) => { try { return fs.realpathSync(path.dirname(p)); } catch (e) { return path.resolve(path.dirname(p)); } };
  const TMP = (() => { try { return fs.realpathSync(os.tmpdir()); } catch (e) { return path.resolve(os.tmpdir()); } })();
  st.under = (p) => { const r = path.join(real(p), path.basename(p)); return r !== TMP && r.startsWith(TMP + path.sep); };
  // 信号（SIGALRM／SIGTERM／SIGINT／SIGHUP／SIGKILL）一律不接：Node 在 spawnSync 阻塞时 JS 处理器跑不了，装了反而拖住「到点就死」；
  // 让内核照常杀（退出状态仍是被该信号杀），由登记时起的看门狗进程（_tmpclean_wd.js）在父进程死后收拾，见该文件头。
  const rawAppend = fs.appendFileSync, rawUnlink = fs.unlinkSync;
  st.mf = null;
  st.log = (line) => {
    try {
      if (!st.mf) {
        st.mf = path.join(TMP, '.labtmp-' + process.pid + '-' + Math.random().toString(36).slice(2, 8) + '.list');
        rawAppend.call(fs, st.mf, '');
        const wd = require('child_process').spawn(process.execPath, [path.join(__dirname, '_tmpclean_wd.js'), String(process.pid), st.mf], { detached: true, stdio: 'ignore' });
        wd.unref();
      }
      rawAppend.call(fs, st.mf, line + '\n');
    } catch (e) { /* 看门狗起不来也不影响演练，exit 钩子仍在 */ }
  };
  st.sweep = () => {
    for (const d of Array.from(st.dirs)) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); } catch (e) { /* 清不掉也不抛，别盖住真失败 */ } st.dirs.delete(d); }
    if (st.mf) { st.log('DONE'); }   // 告诉看门狗：正常走完，别动后代进程
  };
  process.on('exit', st.sweep);
  process.on('uncaughtExceptionMonitor', st.sweep);   // 只旁听，不改变未捕获异常的默认行为（照常打印、退出码 1）
  st.add = (p) => { const r = path.resolve(p); if (st.kept.has(r) || st.dirs.has(r)) return; st.dirs.add(r); st.log('+' + r); };
  // 自动登记：系统临时目录下的 mkdtemp 结果
  const mk = fs.mkdtempSync;
  fs.mkdtempSync = function (prefix, opt) { const d = mk.call(fs, prefix, opt); if (typeof d === 'string' && st.under(d)) st.add(d); return d; };
  const mka = fs.mkdtemp;
  fs.mkdtemp = function (prefix, opt, cb) {
    const f = typeof opt === 'function' ? opt : cb, o = typeof opt === 'function' ? undefined : opt;
    return mka.call(fs, prefix, o, (e, d) => { if (!e && typeof d === 'string' && st.under(d)) st.add(d); f(e, d); });
  };
  if (fs.promises && fs.promises.mkdtemp) {
    const mkp = fs.promises.mkdtemp;
    fs.promises.mkdtemp = async function (prefix, opt) { const d = await mkp.call(fs.promises, prefix, opt); if (typeof d === 'string' && st.under(d)) st.add(d); return d; };
  }
  // 自动登记：直接建在系统临时目录第一层的固定名文件／目录（mkdirSync／writeFileSync／copyFileSync 等）。更深层随上层目录一起清。
  const top = (p) => { try { if (typeof p !== 'string' && !(p instanceof URL)) return; p = p instanceof URL ? require('url').fileURLToPath(p) : p; if (path.resolve(path.dirname(path.resolve(p))) === path.resolve(os.tmpdir()) || (st.under(p) && fs.realpathSync(path.dirname(path.resolve(p))) === TMP)) { const r = path.resolve(p); if (!st.kept.has(r)) st.add(r); } } catch (e) { /* 登记失败不影响演练 */ } };
  st.top = top;
  for (const [name, idx] of [['mkdirSync', 0], ['writeFileSync', 0], ['appendFileSync', 0], ['copyFileSync', 1], ['cpSync', 1], ['createWriteStream', 0]]) {
    const o = fs[name];
    if (typeof o !== 'function') continue;
    fs[name] = function () { top(arguments[idx]); return o.apply(fs, arguments); };
  }
  const wf = fs.writeFile;
  fs.writeFile = function () { top(arguments[0]); return wf.apply(fs, arguments); };
}
const S = global[G];
module.exports = {
  // 登记固定名的临时文件／目录（须在系统临时目录下，否则不登记也不清，防误删）。返回原路径。
  track(p) { if (S.under(p)) S.add(p); return p; },
  // 声明某路径是有意长期保留的缓存，不清。
  keep(p) { const r = path.resolve(p); S.kept.add(r); S.dirs.delete(r); S.log('-' + r); return p; },
  mkdtemp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); },
  sweep: S.sweep,
  pending() { return Array.from(S.dirs); },
};
