// 问316：自起 headless Chrome 量几何。measure(html字符串数组) → 每份返回 {foot,bar,plus,plusi,inp,send,aigen,resize,...}，单位 px（750 宽时 1px＝1rpx）
const { spawn } = require('child_process'); const fs = require('fs'), http = require('http');
function get(u) { return new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej)); }
const EXPR = `(() => { const R = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }; };
  const inp = document.querySelector('.bar .inp'); const cs = inp ? getComputedStyle(inp) : null;
  return { foot: R('.foot'), bar: R('.bar'), plus: R('.bar .plusb'), plusi: R('.bar .plusi'), inp: R('.bar .inp'), send: R('.bar .sendb'), aigen: R('.aigen'),
    inpPadL: cs ? parseFloat(cs.paddingLeft) : null, resize: cs ? cs.resize : null, vh: innerHeight, cdrow: R('.cdrow'), sbar: R('.sbar'), snap: R('.sbar .snap'), stx: R('.sbar .stx'), ssd: R('.sbar .ssd'), stxPadL: document.querySelector('.sbar .stx') ? parseFloat(getComputedStyle(document.querySelector('.sbar .stx')).paddingLeft) : null }; })()`;
module.exports.measure = async function (htmls, W) {
  const tag = process.pid + '_' + Date.now() % 1e6; const UD = '/tmp/wce5b_mine/g' + tag; const PORT = 9800 + (process.pid % 500);
  fs.mkdirSync('/tmp/wce5b_mine', { recursive: true });
  const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
  const done = () => { try { ch.kill('SIGKILL'); } catch (e) {} try { fs.rmSync(UD, { recursive: true, force: true }); } catch (e) {} };
  let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  if (!ver) { done(); throw new Error('Chrome 没起来'); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
  const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const out = [];
  try {
    for (let k = 0; k < htmls.length; k++) {
      const f = '/tmp/wce5b_mine/g' + tag + '_' + k + '.html'; fs.writeFileSync(f, htmls[k]);
      const t = await send('Target.createTarget', { url: 'about:blank' }); const sid = (await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true })).result.sessionId;
      await send('Emulation.setDeviceMetricsOverride', { width: W || 750, height: 1400, deviceScaleFactor: 1, mobile: false }, sid);
      await send('Page.enable', {}, sid); await send('Page.navigate', { url: 'file://' + f }, sid);
      await new Promise(r => setTimeout(r, 700));
      const v = await send('Runtime.evaluate', { expression: EXPR, returnByValue: true }, sid);
      out.push(v.result.result.value); await send('Target.closeTarget', { targetId: t.result.targetId }); fs.rmSync(f, { force: true });
    }
  } finally { ws.close(); done(); }
  return out;
};
