// 无头 Chrome 一批只起一个（独立 user-data-dir、随机调试端口），用完 close() 关掉；被 SIGALRM／SIGTERM／SIGINT 打断也先杀掉自己这一个。
// 用法：const b = await launch(); const pg = await b.page(宽, 高); await pg.load('/绝对路径.html'); await pg.eval('表达式'); await pg.resize(宽, 高); await pg.shot('/x.png'); await pg.close(); await b.close();
const { spawn } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const get = u => new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej));
const KILLERS = new Set(); let hooked = false;
function hook() {
  if (hooked) return; hooked = true;
  const all = () => KILLERS.forEach(k => k());
  ['SIGALRM', 'SIGTERM', 'SIGINT'].forEach(s => process.on(s, () => { all(); process.exit(130); }));
  process.on('exit', all);
}
async function launch() {
  const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp_ud_')); const PORT = 9800 + (process.pid % 900);
  const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--hide-scrollbars', '--force-device-scale-factor=1', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
  let dead = false;
  const kill = () => { if (dead) return; dead = true; KILLERS.delete(kill); try { ch.kill('SIGKILL'); } catch (e) {} try { fs.rmSync(UD, { recursive: true, force: true }); } catch (e) {} };
  KILLERS.add(kill); hook();   // 问1081-38-07：信号／exit 监听全进程只挂一次，按集合逐个杀（原来每次 launch 各挂一组，一批渲十来页就触发 MaxListeners 警告）
  let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  if (!ver) { kill(); throw new Error('Chrome 没起来'); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {};
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
  ws.onclose = () => { Object.keys(pend).forEach(k => { pend[k]({ error: { message: 'Chrome 连接已断开' }, result: {} }); delete pend[k]; }); };
  const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; const tm = setTimeout(() => { if (pend[i]) { delete pend[i]; r({ error: { message: method + ' 超过 30 秒无响应' }, result: {} }); } }, 30000); const r0 = r; r = v => { clearTimeout(tm); r0(v); }; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  return {
    async page(w, h) {
      const t = await send('Target.createTarget', { url: 'about:blank' }); const tid = t.result.targetId;
      const a = await send('Target.attachToTarget', { targetId: tid, flatten: true }); const sid = a.result.sessionId;
      const set = (W, H) => send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }, sid);
      await set(w, h); await send('Page.enable', {}, sid);
      return {
        async load(file, wait) { await send('Page.navigate', { url: 'file://' + file }, sid); await sleep(wait || 600); },
        async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid); if (r.error) throw new Error(r.error.message); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; },
        async resize(W, H) { await set(W, H); await sleep(250); },
        async shot(out) { const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sid); fs.writeFileSync(out, Buffer.from(s.result.data, 'base64')); },
        async close() { await send('Target.closeTarget', { targetId: tid }); }
      };
    },
    async close() { try { ws.close(); } catch (e) {} kill(); }
  };
}
module.exports = { launch };
