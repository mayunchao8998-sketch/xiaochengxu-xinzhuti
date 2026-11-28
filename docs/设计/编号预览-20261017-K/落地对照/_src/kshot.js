// 自起一个 headless Chrome（独立 user-data-dir 与随机调试端口），批量截图后只关自己这一个。
// 用法：node lab/e5b_cdp.js in1.html out1.png [in2.html out2.png ...]   宽 750，整页高（上限 3200）
const { spawn } = require('child_process'); const fs = require('fs'), path = require('path'), http = require('http');
const UD = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/_kud/ud' + process.pid; const PORT = 9300 + (process.pid % 500);
const args = process.argv.slice(2);
function get(u) { return new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej)); }
(async () => {
  const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  if (!ver) { ch.kill(); console.error('Chrome 没起来'); process.exit(2); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; const evs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } else evs.push(d); };
  const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  try {
    for (let k = 0; k + 1 < args.length; k += 2) {
      const html = path.resolve(args[k]), png = args[k + 1];
      try {
      const t = await send('Target.createTarget', { url: 'about:blank' }); const tid = t.result.targetId;
      const a = await send('Target.attachToTarget', { targetId: tid, flatten: true }); const sid = a.result.sessionId;
      await send('Emulation.setDeviceMetricsOverride', { width: +(process.env.E5C_W||750), height: +(process.env.E5C_H||1200), deviceScaleFactor: +(process.env.E5C_SCALE||1), mobile: false }, sid);
      await send('Page.enable', {}, sid);
      await send('Page.navigate', { url: 'file://' + html }, sid);
      await new Promise(r => setTimeout(r, 700));
      const h = await send('Runtime.evaluate', { expression: 'Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)', returnByValue: true }, sid);
      const H = Math.min(+(process.env.E5C_MAX||3200), Math.max(+(process.env.E5C_H||400), Math.ceil(h.result.result.value || 1200)));
      await send('Emulation.setDeviceMetricsOverride', { width: +(process.env.E5C_W||750), height: H, deviceScaleFactor: +(process.env.E5C_SCALE||1), mobile: false }, sid);
      await new Promise(r => setTimeout(r, 250));
      if (process.env.E5C_RECTS) { const rr = await send('Runtime.evaluate', { expression: '(' + function (sels) { var o = {}; sels.split('|').forEach(function (q) { o[q] = Array.prototype.map.call(document.querySelectorAll(q), function (e) { var r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top + window.scrollY), Math.round(r.width), Math.round(r.height)]; }); }); return JSON.stringify(o); }.toString() + ')(' + JSON.stringify(process.env.E5C_RECTS) + ')', returnByValue: true }, sid); fs.writeFileSync(png + '.json', rr.result.result.value || '{}'); }

      if (process.env.E5C_CSS) { const cs = await send('Runtime.evaluate', { expression: 'var SELX=' + JSON.stringify(process.env.E5C_KSEL || '') + ';(' + function () { return JSON.stringify(Array.prototype.map.call(document.querySelectorAll('[data-k]' + (SELX ? ',' + SELX : '')), function (e) { var c = getComputedStyle(e); var r = e.getBoundingClientRect(); return { cls: e.className, bi: c.backgroundImage, bc: c.backgroundColor, bs: c.boxShadow, co: c.color, bt: c.borderTopWidth + ' ' + c.borderTopColor, op: c.opacity, an: c.animationName, bf: c.backdropFilter || c.webkitBackdropFilter, h: Math.round(r.height) }; })); }.toString() + ')()', returnByValue: true }, sid); fs.writeFileSync(png + '.css.json', cs.result.result.value || '[]'); }
      if (process.env.E5C_STYLES) { const st = await send('Runtime.evaluate', { expression: '(' + function () { var o = []; document.querySelectorAll('*').forEach(function (e) { if (e.tagName === 'STYLE' || e.tagName === 'SCRIPT') return; for (var i = 0; i < e.childNodes.length; i++) { var n = e.childNodes[i]; if (n.nodeType === 3 && /\S/.test(n.nodeValue)) { var c = getComputedStyle(e); o.push([n.nodeValue.trim(), c.fontSize, c.fontWeight, (e.className && e.className.baseVal === undefined ? e.className : '')]); } } }); return JSON.stringify(o); }.toString() + ')()', returnByValue: true }, sid); fs.writeFileSync(png + '.sty.json', st.result.result.value || '[]'); }
      if (process.env.E5C_CHECK) { const cc = await send('Runtime.evaluate', { expression: '(' + function () {
        var W = window.innerWidth, out = { checked: 0, wrap: [], over: [], overlap: [], covered: [], undef: [], align: [], alignChecked: 0 }, nodes = [];
        var re = /^[^一-龥]*\d[^一-龥]*[一-龥]?\s*$/;
        document.querySelectorAll('*').forEach(function (e) {
          var tn = null; for (var i = 0; i < e.childNodes.length; i++) { if (e.childNodes[i].nodeType === 3 && /\S/.test(e.childNodes[i].nodeValue)) { tn = e.childNodes[i]; break; } }
          if (!tn) return; var t = tn.nodeValue.trim(); if (/undefined|NaN/.test(t)) out.undef.push(t);
          if (t.length > 24 || !/\d/.test(t) || !re.test(t)) return;
          var rg = document.createRange(); rg.selectNodeContents(tn); var rs = rg.getClientRects(); if (!rs.length || rs[0].width === 0) return;
          var tops = {}; Array.prototype.forEach.call(rs, function (r) { tops[Math.round(r.top / 4)] = 1; });
          out.checked++; var b = rg.getBoundingClientRect(), p = e.getBoundingClientRect(), pp = e.parentElement ? e.parentElement.getBoundingClientRect() : p;
          if (Object.keys(tops).length > 1) out.wrap.push(t);
          if (b.right > pp.right + 1.5 || b.left < pp.left - 1.5 || b.right > W + 1 || b.left < -1) out.over.push(t + ' [' + Math.round(b.left) + ',' + Math.round(b.right) + '] 父 [' + Math.round(pp.left) + ',' + Math.round(pp.right) + ']');
          var cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2, hit = document.elementFromPoint(cx, cy); if (hit && !(e.contains(hit) || hit.contains(e))) out.covered.push(t + ' 被 ' + (hit.className || hit.tagName) + ' 盖住');
          nodes.push({ t: t, b: b });
        });
        // 问029 追加：按钮文字对齐——文字中心与按钮中心水平偏差 ≤4px、文字到左右边 ≥16px（按钮＝有自有文字、圆角≥14px、高 40～130、有底或阴影或边）
        document.querySelectorAll('*').forEach(function (e) {
          var tn = null; for (var i = 0; i < e.childNodes.length; i++) { if (e.childNodes[i].nodeType === 3 && /\S/.test(e.childNodes[i].nodeValue)) { tn = e.childNodes[i]; break; } }
          if (!tn) return; var cs = getComputedStyle(e), p = e.getBoundingClientRect();
          if (p.height < 40 || p.height > 130 || p.width < 56 || cs.display === 'inline') return;
          var rad = parseFloat(cs.borderTopLeftRadius) || 0; if (rad < 14) return;
          var hasBg = (cs.backgroundImage && cs.backgroundImage !== 'none') || (cs.backgroundColor && !/rgba\(\d+, \d+, \d+, 0\)/.test(cs.backgroundColor) && cs.backgroundColor !== 'transparent'); var hasBd = parseFloat(cs.borderTopWidth) > 0 || (cs.boxShadow && cs.boxShadow !== 'none');
          if (!hasBg && !hasBd) return; if (e.className && /\bsc\b|\bq\b|\bpick\b|import-dock/.test(String(e.className))) return;
          var rg = document.createRange(); rg.selectNodeContents(e); var b = rg.getBoundingClientRect(); if (!b.width) return;   // 含按钮内的箭头、小标等子文字：按整体内容量
          out.alignChecked++; var dx = (b.left + b.right) / 2 - (p.left + p.right) / 2, gl = b.left - p.left, gr = p.right - b.right;
          if (Math.abs(dx) > 4 || gl < 16 || gr < 16) out.align.push(tn.nodeValue.trim().slice(0, 20) + ' ｜' + (e.className || e.tagName) + '｜偏差 ' + dx.toFixed(1) + ' 左 ' + gl.toFixed(1) + ' 右 ' + gr.toFixed(1));
        });
        for (var i = 0; i < nodes.length; i++) for (var j = i + 1; j < nodes.length; j++) { var a = nodes[i].b, c = nodes[j].b; var ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (ox > 2 && oy > 2) out.overlap.push(nodes[i].t + ' × ' + nodes[j].t); }
        return JSON.stringify(out); }.toString() + ')()', returnByValue: true }, sid); fs.writeFileSync(png + '.chk.json', cc.result.result.value || '{}'); }
      const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sid);
      fs.writeFileSync(png, Buffer.from(s.result.data, 'base64'));
      await send('Target.closeTarget', { targetId: tid });
      } catch (e) { console.error('截图失败', html, e.message); }
    }
  } finally { ws.close(); ch.kill('SIGTERM'); setTimeout(() => { try { ch.kill('SIGKILL'); } catch (e) {} fs.rmSync(UD, { recursive: true, force: true }); process.exit(0); }, 800); }
})();
