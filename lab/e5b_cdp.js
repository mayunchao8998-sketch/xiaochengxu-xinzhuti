// 自起一个 headless Chrome（独立 user-data-dir 与随机调试端口），批量截图后只关自己这一个。
// 用法：node lab/e5b_cdp.js in1.html out1.png [in2.html out2.png ...]   宽 750，整页高（上限 3200）
const { spawn } = require('child_process'); const fs = require('fs'), path = require('path'), http = require('http');
const UD = '/tmp/wce5b_mine/ud' + process.pid; const PORT = 9300 + (process.pid % 500);
const args = process.argv.slice(2);
const { fit } = require('./_rpxfit.js');   // 问1049：宽 <750（320pt＝640）按 1rpx＝宽÷750 px 缩，不当 640rpx 宽
function get(u) { return new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej)); }
(async () => {
  const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  ['SIGTERM', 'SIGINT', 'SIGALRM'].forEach(g => process.on(g, () => { try { ch.kill('SIGKILL'); } catch (e) {} fs.rmSync(UD, { recursive: true, force: true }); process.exit(130); }));
  let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  if (!ver) { ch.kill(); console.error('Chrome 没起来'); process.exit(2); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; const evs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } else evs.push(d); };
  const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  try {
    for (let k = 0; k + 1 < args.length; k += 2) {
      const [hp0, w0] = args[k].split('@'); const html = path.resolve(hp0), png = args[k + 1], CW = +(w0 || process.env.E5C_W || 750);
      try {
      const t = await send('Target.createTarget', { url: 'about:blank' }); const tid = t.result.targetId;
      const a = await send('Target.attachToTarget', { targetId: tid, flatten: true }); const sid = a.result.sessionId;
      await send('Emulation.setDeviceMetricsOverride', { width: CW, height: +(process.env.E5C_H||1200), deviceScaleFactor: 1, mobile: false }, sid);
      await send('Page.enable', {}, sid);
      let navFile = html;
      if (CW < 750) { const src = fs.readFileSync(html, 'utf8'); const fh = fit(src, CW, true); if (fh !== src) { navFile = html + '.fit' + process.pid + '.html'; fs.writeFileSync(navFile, fh); } }
      await send('Page.navigate', { url: 'file://' + navFile }, sid);
      await new Promise(r => setTimeout(r, 700));
      const h = await send('Runtime.evaluate', { expression: 'Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)', returnByValue: true }, sid);
      const H = Math.min(+(process.env.E5C_MAX||3200), Math.max(+(process.env.E5C_H||400), Math.ceil(h.result.result.value || 1200)));
      await send('Emulation.setDeviceMetricsOverride', { width: CW, height: H, deviceScaleFactor: 1, mobile: false }, sid);
      await new Promise(r => setTimeout(r, 250));
      const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sid);
      fs.writeFileSync(png, Buffer.from(s.result.data, 'base64'));
      await send('Target.closeTarget', { targetId: tid });
      if (navFile !== html) fs.rmSync(navFile, { force: true });
      } catch (e) { console.error('截图失败', html, e.message); }
    }
  } finally { ws.close(); ch.kill('SIGTERM'); setTimeout(() => { try { ch.kill('SIGKILL'); } catch (e) {} fs.rmSync(UD, { recursive: true, force: true }); process.exit(0); }, 800); }
})();
