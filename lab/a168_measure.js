// -*- coding: utf-8 -*-
// 问205-33 测量件：自起 headless Chrome 开一张实渲 html（750 宽），回报指定选择器的盒（单位 px；实渲 1rpx＝1px），用完即关。
// 用法：node lab/a168_measure.js <html> [宽]   输出 JSON；或 require('./a168_measure').measure(html, w)
const { spawn } = require('child_process'); const fs = require('fs'), http = require('http');
const get = u => new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej));
const EXPR = `(() => {
  const q = (s, i) => { const a = document.querySelectorAll(s); const e = a[i || 0]; if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height, b: r.bottom + scrollY, r: r.right, ta: c.textAlign, fs: c.fontSize, bd: c.borderRightWidth, wsp: c.whiteSpace }; };
  const all = s => Array.from(document.querySelectorAll(s)).map((e, i) => q(s, i));
  const out = { vw: innerWidth, bubble: q('.mrow.me, .bub.me, .ubub, .umsg') , cells: all('.nlw .oc .grid .gc'), cellsBox: q('.nlw .oc .grid'), gk: all('.nlw .oc .grid .gc .gk'), gv: all('.nlw .oc .grid .gc .gv'), gs: all('.nlw .oc .grid .gc .gs'),
    cb: q('.nlw .cb'), ocp: all('.nlw .ocp'), used: q('.usedc'), tcg: q('.tcg'), tcgTitle: q('.tcg .ttr'), tb: q('.tb'), acts: q('.acts'), actsPl: all('.acts .pl'), actsIc: q('.acts .icg'), actsText: Array.from(document.querySelectorAll('.acts .pl')).map(e => e.textContent.trim()),
    pk: q('.pk'), pkr: all('.pk-r'), foot: q('.foot'), inp: q('.foot .inp'), inbar: q('.foot > view, .foot > .inbar'), sendb: q('.sendb'), usedTxt: (document.querySelector('.usedt') || {}).textContent || '' };
  return JSON.stringify(out);
})()`;
async function measure(html, w, expr) {
  const UD = '/tmp/a168_ud' + process.pid, PORT = 9800 + (process.pid % 150);
  const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { ch.kill('SIGKILL'); } catch (e) {} try { fs.rmSync(UD, { recursive: true, force: true }); } catch (e) {} };
  try {
    let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
    if (!ver) throw new Error('Chrome 没起来');
    const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
    const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const t = await send('Target.createTarget', { url: 'about:blank' }); const a = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true }); const sid = a.result.sessionId;
    await send('Emulation.setDeviceMetricsOverride', { width: w || 750, height: 1600, deviceScaleFactor: 1, mobile: false }, sid);
    await send('Page.enable', {}, sid); await send('Page.navigate', { url: 'file://' + require('path').resolve(html) }, sid);
    await new Promise(r => setTimeout(r, 900));
    const r = await send('Runtime.evaluate', { expression: expr || EXPR, returnByValue: true }, sid);
    ws.close(); return JSON.parse(r.result.result.value);
  } finally { kill(); }
}
module.exports = { measure };
if (require.main === module) measure(process.argv[2], +process.argv[3] || 750).then(o => console.log(JSON.stringify(o, null, 1)), e => { console.error(e.message); process.exit(1); });
