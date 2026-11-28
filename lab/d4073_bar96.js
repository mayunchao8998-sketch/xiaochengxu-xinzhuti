// -*- coding: utf-8 -*-
// d4073 · 问205-69 输入条单行外高 96rpx 实渲核（用户 10-31 三次追问「输入条为什么还是没改」）
// 真 wxml/wxss 经 lab/render_aipage.js 展开成 html（NOPNG=1 不截图），headless Chrome 量 getBoundingClientRect（实渲 1rpx＝1px）。
// 判据：单行 .bar 高 =96；placeholder 所在 textarea 的竖向中线与 .bar 中线差 ≤2；＋、话筒、发送钮中线同 .bar 中线差 ≤2；
// 单行 .inp 计算高 48、行高 48、内距 0；三行 .bar 向上长高（>96）、钮贴底；无 .prevb（问205-79 用户 10-31 令）。只加严。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const OUT = '/private/tmp/claude-501/d4073_' + process.pid; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FR = (process.env.D4073_FRAMES || 'ask,ask-lite,ask-3lines').split(',');
cp.spawnSync('node', [path.join(__dirname, 'render_aipage.js'), OUT], { env: Object.assign({}, process.env, { FRAMES: FR.join(','), NOPNG: '1' }), timeout: 120000, stdio: 'ignore' });
const EXPR = '(function(){function R(s){var e=document.querySelector(s);if(!e)return null;var r=e.getBoundingClientRect();return {t:r.top,b:r.bottom,h:r.height,c:(r.top+r.bottom)/2}}var i=document.querySelector(".bar .inp"),cs=i?getComputedStyle(i):null;return {bar:R(".bar"),inp:R(".bar .inp"),plus:R(".bar .plusb"),mic:R(".bar .mic"),send:R(".bar .sendb"),prev:!!document.querySelector(".prevb"),lh:cs&&cs.lineHeight,pt:cs&&cs.paddingTop,pb:cs&&cs.paddingBottom,maxh:cs&&cs.maxHeight}})()';
// 同 lab/e5b_cdp.js：自起一个 headless Chrome，CDP 里 Runtime.evaluate 量尺，量完关掉
const http = require('http'), UD = OUT + '/ud', PORT = 9800 + (process.pid % 500);
const get = u => new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej));
async function measureAll(frames) {
  const ch = cp.spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
  const res = {};
  try {
    let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
    if (!ver) return res;
    const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
    const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    for (const f of frames) {
      const t = await send('Target.createTarget', { url: 'about:blank' }); const a = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true }); const sid = a.result.sessionId;
      await send('Emulation.setDeviceMetricsOverride', { width: 750, height: 1200, deviceScaleFactor: 1, mobile: false }, sid);
      await send('Page.enable', {}, sid); await send('Page.navigate', { url: 'file://' + path.join(OUT, f + '.html') }, sid);
      await new Promise(r => setTimeout(r, 1500));
      const v = await send('Runtime.evaluate', { expression: EXPR, returnByValue: true }, sid); res[f] = v.result && v.result.result && v.result.result.value;
      await send('Target.closeTarget', { targetId: t.result.targetId });
    }
    ws.close();
  } finally { ch.kill('SIGKILL'); }
  return res;
}
(async () => {
const M = await measureAll(FR);
for (const f of FR) {
  console.log('帧 ' + f);
  const m = M[f]; ok(!!m && !!m.bar, f + '：量到 .bar'); if (!m || !m.bar) continue;
  ok(!m.prev, f + '：输入条无 .prevb（问205-79 用户 10-31 令）');
  if (f !== 'ask-3lines') {
    ok(Math.abs(m.bar.h - 96) < 0.51, f + '：单行 .bar 外高 =96（实 ' + m.bar.h.toFixed(2) + '）');
    ok(m.bar.h <= 96.01, f + '：单行 .bar 外高 ≤96');
    ok(m.inp && Math.abs(m.inp.h - 48) < 0.51 && parseFloat(m.lh) === 48 && parseFloat(m.pt) === 0 && parseFloat(m.pb) === 0, f + '：单行 .inp 高 48、行高 48、内距 0（实 ' + (m.inp && m.inp.h) + '／' + m.lh + '／' + m.pt + '）');
    ok(m.inp && Math.abs(m.inp.c - m.bar.c) <= 2, f + '：placeholder 中线与 .bar 中线差 ≤2（差 ' + (m.inp ? Math.abs(m.inp.c - m.bar.c).toFixed(2) : '?') + '）');
    ['plus', 'mic', 'send'].forEach(k => ok(m[k] && Math.abs(m[k].c - m.bar.c) <= 2, f + '：' + k + ' 中线与 .bar 中线差 ≤2（差 ' + (m[k] ? Math.abs(m[k].c - m.bar.c).toFixed(2) : '?') + '）'));
  } else {
    ok(m.bar.h > 96 + 40, f + '：三行 .bar 向上长高（实 ' + m.bar.h.toFixed(2) + '）');
    ['plus', 'mic', 'send'].forEach(k => ok(m[k] && m.bar.b - m[k].b <= 8, f + '：' + k + ' 贴底（距底 ' + (m[k] ? (m.bar.b - m[k].b).toFixed(2) : '?') + '）'));
    ok(parseFloat(m.maxh) === 240, f + '：.inp 最高 240（5 行）后内部滚');
  }
}
try { fs.rmSync(OUT, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
console.log(bad ? '✗ d4073 红 ' + bad + ' 项' : '✓ d4073 全过。');
process.exit(bad ? 1 : 0);
})();
