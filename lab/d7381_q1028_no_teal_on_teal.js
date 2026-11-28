// -*- coding: utf-8 -*-
'use strict';
// d7381 问1028（＝问992）：浅青底上不许青字。wxss 同一条规则里，背景是青瓷浅底（--cel-1～7、青色系 rgba／十六进制），字色又是青系（--cel-10／11／12／ink、#1F5A5C 等）一律判红；字色一律深灰 #4A4F4E。
//   豁免：pages/aiask（已定稿冻结）、pages/wxtask（闻喜库冻结）。断言只许严：不许加豁免、不许放宽青系名单。
//   自检：探针对「青底青字」样例真能报出、对「青底深灰字」「白底青字」样例不报（防空扫假绿）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
// 问1061：字色名单补绿系变量（--in／--down／--v2-in）与任何偏青绿的十六进制／rgb（g 比 r 高 8 以上且 g 不低于 b 减 8），不许加豁免
const TC = /(?<![-\w])color\s*:\s*(?:var\(--cel-(?:9|11|10|12)\b[^)]*\)|var\(--kink\b[^)]*\)|var\(--(?:in|down|v2-in)\b[^)]*\)|#1F5A5C|#1F5348|#307578|#1F3738)/i;
const COLR = /(?<![-\w])color\s*:\s*([^;}]+)/gi;
function greenText(v) {
  if (/var\(--(?:in|down|v2-in|kink)\b|var\(--cel-(?:8|9|10|11|12)\b/.test(v)) return true;
  return rgbs(v).some(([r, g, b]) => g - r >= 8 && g >= b - 8);
}
const BGR = /(?<![-\w])(?:background(?:-color|-image)?|--pbg)\s*:\s*([^;}]+)/gi;
function rgbs(v) {
  const o = []; let m;
  const r1 = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g; while ((m = r1.exec(v))) o.push([+m[1], +m[2], +m[3]]);
  const r2 = /#([0-9a-fA-F]{6})\b/g; while ((m = r2.exec(v))) o.push([0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)));
  return o;
}
function lightTeal(v) {
  if (/--cel-[1-7]\b|var\(--(?:kbp|kbf|ch|cel-a[1-9])\b/.test(v)) return true;
  return rgbs(v).some(([r, g, b]) => (g - r >= 10 && b - r >= 10 && Math.abs(g - b) <= 25 && r < 235 && g >= 120) || (g - r >= 10 && g >= b - 5 && r < 235 && g >= 100));   // 问1061：绿浅底也算
}
// 问1061-02：底按 alpha 压在页底 #EAE7E2 上算，亮度 ≥150 才算「浅底」（深绿实心钮配浅字另有规矩，不在灰字这条里）
function lightBlend(v) {
  if (/--cel-[1-7]\b|var\(--(?:kbp|kbf|cel-a[1-9])\b/.test(v)) return true;
  const o = []; let m; const r1 = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?/g;
  while ((m = r1.exec(v))) { const a = m[4] === undefined ? 1 : +m[4]; o.push({ raw: [+m[1], +m[2], +m[3]], bl: [+m[1], +m[2], +m[3]].map((x, i) => x * a + [234, 231, 226][i] * (1 - a)) }); }
  const r2 = /#([0-9a-fA-F]{6})\b/g; while ((m = r2.exec(v))) { const c = [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)); o.push({ raw: c, bl: c }); }
  return o.some(({ raw: [r, g, b], bl }) => {   // 与 r1061 判官同口径：本色色相 120～205、饱和度 ≥0.14；底按 alpha 压在页底上亮度 ≥150 才算浅底
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!mx || d / mx < 0.14) return false;
    let h; if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h = (h * 60 + 360) % 360;
    return h >= 120 && h <= 205 && 0.3 * bl[0] + 0.59 * bl[1] + 0.11 * bl[2] >= 150;
  });
}
// 问1061-01（审核裁）：闻喜库员工走 pages/register，冻结区（_chk113lib 的 FROZEN／isFrozen，与 chk_color 等共用同一份，不手写）里的两处旧绿字照旧；
//   只放行「冻结文件＋选择器＋字色值」三者全对得上的这两条，同文件别的选择器、同选择器换了字色（如 var(--in)）一律照红
const FROZEN_LIB = require('./_chk113lib');
const FROZEN_PIN = { '.ap-ok': '#355A45', '.os-r.on': '#3E5A4A' };
function frozenPass(rel, sel, d) {
  if (!FROZEN_LIB.isFrozen(rel) || !(sel in FROZEN_PIN)) return false;
  const cols = []; let c; COLR.lastIndex = 0; while ((c = COLR.exec(d))) cols.push(c[1].trim().toUpperCase());
  return cols.length === 1 && cols[0] === FROZEN_PIN[sel];
}
function bads(css, rel) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const by = {}; const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    m[1].split(',').forEach(function (sel) { sel = sel.trim().replace(/\s+/g, ' '); if (sel) by[sel] = (by[sel] || '') + ';' + m[2]; });   // 同一选择器分写在几条规则里也合并
  }
  const out = [];
  Object.keys(by).forEach(function (sel) {
    const d = by[sel]; let any = false, c, b;
    COLR.lastIndex = 0; let txt = false;
    COLR.lastIndex = 0; let grey = false;
    // 问1061-02 加严：青／绿浅底的规则里，只要写了字色就必须是 var(--cel-ink)／#4A4F4E（inherit／透明除外）；#63635E 这类灰、--cel-11 都抓；冻结文件（_chk113lib isFrozen）不动故不适用这条
    const chkGrey = !(rel && FROZEN_LIB.isFrozen(rel));
    let lastC = null; while ((c = COLR.exec(d))) { if (greenText(c[1])) txt = true; lastC = c[1]; }
    // 灰字只看层叠末位的字色与末位底色（同选择器前面被后面覆盖的旧声明不算）
    if (chkGrey && lastC !== null && !/^\s*(?:var\(--cel-ink\)|#4A4F4E|inherit|transparent|currentcolor)\s*(?:!important)?\s*$/i.test(lastC)) { BGR.lastIndex = 0; let lb = null; while ((b = BGR.exec(d))) lb = b[1]; if (lb !== null && lightTeal(lb) && lightBlend(lb)) grey = true; }
    if (!txt && !grey) return;
    BGR.lastIndex = 0;
    while ((b = BGR.exec(d))) if (lightTeal(b[1])) any = true;
    if (any && !(rel && frozenPass(rel, sel, d))) out.push(sel.slice(-40));
  });
  return out;
}
function walk(d, out) {
  for (const f of fs.readdirSync(d)) {
    if (f === 'node_modules' || f.startsWith('.')) continue;
    const p = path.join(d, f), st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.wxss$/.test(f)) out.push(p);
  }
  return out;
}
console.log('【一】探针自检');
ok(bads('.a{background:var(--cel-3);color:var(--cel-11)}').length === 1, '青底青字（--cel）能报出');
ok(bads('.a{background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(255,255,255,.2));color:#1F5A5C}').length === 1, '青染色渐变底＋#1F5A5C 能报出');
ok(bads('.a{background:#E3F6F7;color:var(--cel-11)}').length === 1, '浅青十六进制底＋--cel-11 能报出');
ok(bads('.a{background:var(--kbp);color:var(--cel-11)}').length === 1, '--kbp 底＋青字能报出');
ok(bads('.a{--pbg:linear-gradient(158deg,rgba(92,170,172,.3),rgba(255,255,255,.2));color:var(--cel-11)}').length === 1, '--pbg 青渐变＋青字能报出');
ok(bads('.a{background:rgba(66,146,150,.16);color:var(--cel-11)}').length === 1, '淡青 rgba 底＋青字能报出');
ok(bads('.tg.ok{color:var(--in);background:rgba(111,140,123,.2)}').length === 1, '问1061 反证：绿字 var(--in)＋灰绿浅底必须报红');
ok(bads('.tg.ok{color:var(--in)} .tg.ok{background:rgba(111,140,123,.2)}').length === 1, '问1061 反证：底色字色分写两条规则同一选择器也能抓');
ok(bads('.a{background:rgba(67,110,77,.12);color:#436E4D}').length === 1, '问1061 反证：绿底＋十六进制绿字能报出');
ok(bads('.a{background:var(--cel-3);color:#4A4F4E}').length === 0, '青底深灰字不报');
ok(bads('.a{background:var(--cel-3);color:var(--cel-ink)}').length === 0, '问1061-02：青底 var(--cel-ink) 不报');
ok(bads('.a{background:var(--cel-3);color:#63635E}', 'pages/x/index.wxss').length === 1, '问1061-02 反证：青底灰字 #63635E 必须报红');
ok(bads('.a{background:var(--cel-3);color:var(--cel-11)}', 'pages/x/index.wxss').length === 1, '问1061-02 反证：青底 --cel-11（#1F5A5C）必须报红');
ok(bads('.a{background:rgba(92,170,172,.34);color:#1F1E1D}', 'pages/x/index.wxss').length === 1, '问1061-02 反证：青染渐变底近黑字 #1F1E1D 必须报红');
ok(bads('.a{background:#fff;color:#63635E}', 'pages/x/index.wxss').length === 0, '问1061-02：白底灰字不报（不在青底范围）');
ok(bads('.a{background:#fff;color:var(--cel-11)}').length === 0, '白底青字不报（不在本条范围）');
ok(bads('.ap-ok{color:#355A45;background:#DCE8DF}', 'pages/register/index.wxss').length === 0, '问1061-01 冻结文件里这条旧样例照放行（只放这一条）');
ok(bads('.ap-ok{color:#355A45;background:#DCE8DF}', 'pages/other/index.wxss').length === 1, '问1061-01 反证①：冻结名单外的文件写同样青底绿字照红');
ok(bads('.ap-ok{color:var(--in);background:#DCE8DF}', 'pages/register/index.wxss').length === 1, '问1061-01 反证②：名单内文件换成 var(--in) 照红');
ok(bads('.ap-new{color:#355A45;background:#DCE8DF}', 'pages/register/index.wxss').length === 1, '问1061-01 反证②：名单内文件别的选择器照红');
console.log('【二】全站 wxss 无青底青字');
const files = walk(ROOT, []).filter(p => { const r = path.relative(ROOT, p).split(path.sep).join('/'); return !r.startsWith('pages/aiask/') && !r.startsWith('pages/wxtask/'); });
ok(files.length > 50, '扫到 ' + files.length + ' 个 wxss');
const found = [];
for (const p of files) { const h = bads(fs.readFileSync(p, 'utf8'), path.relative(ROOT, p).split(path.sep).join('/')); if (h.length) found.push(path.relative(ROOT, p) + '：' + h.slice(0, 2).join('，')); }
ok(found.length === 0, '零条青底青字' + (found.length ? '（命中 ' + found.length + ' 个文件：' + found.slice(0, 99).join('；') + '）' : ''));
ok(/--cel-ink:\s*#4A4F4E\s*;/.test(fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8')), '--cel-ink 令牌值必须是深灰 #4A4F4E（它已不是青字色，探针不再把它当青字）');
console.log('【三】选择器必须对得上真机元素（text 不是 span）');
const spanHits = [];
for (const p of files) { const t = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); const m = t.match(/[^{}]*\bspan\b[^{}]*\{/g); if (m) spanHits.push(path.relative(ROOT, p)); }
ok(spanHits.length === 0, 'wxss 里没有 span 选择器（真机是 text 组件，span 选不中）' + (spanHits.length ? '：' + spanHits.join('，') : ''));
const inv = fs.readFileSync(path.join(ROOT, 'pages/inventory/index.wxss'), 'utf8');
ok(/\.hero \.ht text[^{]*\{[^}]*color:(#4A4F4E|var\(--cel-ink\))/.test(inv) && /\.hero \.sttag[^{]*\{[^}]*color:(#4A4F4E|var\(--cel-ink\))/.test(inv), '库存页在库合计卡：标题 text 与「当前库存」标签字色为 #4A4F4E');
console.log(bad ? '✗ 红 ' + bad + ' 项' : '✓ d7381 全绿');
process.exit(bad ? 1 : 0);
