// 用小程序真实的 wxml/wxss 生成网页预览：结构、拟物件、字号颜色全照原样，
// 只在上面叠 iOS 27 三层做法（ios27.css）。
const fs = require('fs');
const path = require('path');
const MP = path.resolve(__dirname, '../../../miniprogram');   // 项目内相对路径（2026-09-18 从 scratchpad 搬进项目时改）
const OUT = process.argv[2];
const K = 402 / 750;

const rpx = css => css.replace(/(-?\d*\.?\d+)rpx/g, (m, n) => (parseFloat(n) * K).toFixed(2) + 'px');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const b64 = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

// ── wxml 解析 ──
function parse(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs[\s\S]*?<\/wxs>/g, '').replace(/<wxs[^>]*\/>/g, '');
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*"[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
  const VOID = ['input', 'image', 'import', 'include', 'icon'];
  let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { if (m[5].trim()) stack[stack.length - 1].children.push({ text: m[5] }); continue; }
    const tag = m[2];
    if (m[1]) { if (stack.some((n, i) => i > 0 && n.tag === tag)) { while (stack.length > 1) { const n = stack.pop(); if (n.tag === tag) break; } } continue; }
    const attrs = {};
    const ar = /([^\s=>\/]+)(?:\s*=\s*"([^"]*)")?/g; let a;
    while ((a = ar.exec(m[3]))) attrs[a[1]] = a[2] === undefined ? 'true' : a[2];
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!m[4] && !VOID.includes(tag)) stack.push(node);
  }
  return root;
}

// ── 表达式 ──
function scope(obj) {
  return new Proxy(obj, {
    has: (t, k) => typeof k === 'string' && !(k in globalThis && !(k in t)),
    get: (t, k) => (k === Symbol.unscopables ? undefined : t[k]),
  });
}
function ev(expr, ctx) {
  try { return Function('ctx', 'with(ctx){return (' + expr + ')}')(scope(ctx)); } catch (e) { if (process.env.DBG) console.error('EXPR', expr.slice(0,80), e.message); return undefined; }
}
function interp(s, ctx) {
  const whole = s.match(/^\{\{([\s\S]*?)\}\}$/) || (/\S/.test(s.replace(/\{\{[\s\S]*?\}\}/g, '')) || /^\s/.test(s) || /\s$/.test(s) ? null : s.match(/^\s*\{\{([\s\S]*?)\}\}\s*$/));
  if (whole && s.split('{{').length === 2) return ev(whole[1], ctx);
  return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, ctx); return v == null ? '' : v; });
}
const child = (ctx, extra) => Object.assign(Object.create(ctx), extra);

// ── 渲染 ──
const SKIP = ['brandload', 'opening', 'emptydraw', 'exportsign', 'oksign', 'canvas', 'custom-tab-bar', 'cloudTipModal', 'hero-banner', 'docchain'];
const TAG = { view: 'div', text: 'span', picker: 'div', 'scroll-view': 'div', button: 'div', label: 'div', form: 'div', swiper: 'div', 'swiper-item': 'div' };
let HIDE_SCENES = [];

function attrsOut(a, ctx, extraCls) {
  let cls = a.class ? interp(a.class, ctx) : '';
  if (extraCls) cls = (cls + ' ' + extraCls).trim();
  if (HIDE_SCENES.some(s => cls.split(/\s+/).includes(s))) return null;
  let o = '';
  if (cls) o += ` class="${esc(cls)}"`;
  if (a.style) o += ` style="${esc(rpx(String(interp(a.style, ctx))))}"`;
  if (a.id) o += ` id="${esc(interp(a.id, ctx))}"`;
  const tap = a.bindtap || a.catchtap || a['bind:tap'] || a['catch:tap'];
  if (tap) o += ` data-tap="${esc(tap)}"`;
  return o;
}

function renderNode(n, ctx, H) {
  const a = n.attrs;
  if (a.hidden && interp(a.hidden, ctx)) return '';
  if (SKIP.includes(n.tag)) return '';
  if (n.tag === 'block') return renderChildren(n.children, ctx, H);
  if (H[n.tag]) return H[n.tag](a, ctx);
  if (n.tag === 'switch') return `<span class="x-switch${interp(a.checked || '', ctx) ? ' on' : ''}"></span>`;
  if (n.tag === 'image') {
    const src = interp(a.src || '', ctx);
    const f = path.join(MP, src);
    const at = attrsOut(a, ctx); if (at === null) return '';
    return fs.existsSync(f) ? `<img${at} src="${b64(f)}">` : '';
  }
  if (n.tag === 'input' || n.tag === 'textarea') {
    const v = interp(a.value || '', ctx);
    const ph = interp(a.placeholder || '', ctx);
    const at = attrsOut(a, ctx, 'x-inp' + (v ? '' : ' x-ph')); if (at === null) return '';
    return `<span${at}>${esc(v || ph)}</span>`;
  }
  const t = TAG[n.tag] || 'div';
  const at = attrsOut(a, ctx); if (at === null) return '';
  return `<${t}${at}>${renderChildren(n.children, ctx, H)}</${t}>`;
}

function renderChildren(nodes, ctx, H) {
  let out = '', chain = false;
  for (const n of nodes) {
    if (n.text !== undefined) { const v = interp(n.text, ctx); out += v == null ? '' : esc(v); continue; }
    const a = n.attrs;
    if ('wx:for' in a) {
      chain = false;
      const list = interp(a['wx:for'], ctx) || [];
      const it = a['wx:for-item'] || 'item', ix = a['wx:for-index'] || 'index';
      list.forEach((v, i) => {
        const c = child(ctx, { [it]: v, [ix]: i });
        if ('wx:if' in a && !interp(a['wx:if'], c)) return;
        out += renderNode(n, c, H);
      });
      continue;
    }
    if ('wx:if' in a) { chain = !!interp(a['wx:if'], ctx); if (!chain) continue; }
    else if ('wx:elif' in a) { if (chain) continue; chain = !!interp(a['wx:elif'], ctx); if (!chain) continue; }
    else if ('wx:else' in a) { if (chain) continue; }
    out += renderNode(n, ctx, H);
  }
  return out;
}

// ── wxss 限定作用域 ──
function scopeCss(css, sc) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let out = '', i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const body = css.slice(open + 1, j - 1);
    if (/^@(keyframes|-webkit-keyframes|font-face)/.test(head)) out += `${head}{${body}}\n`;
    else if (/^@(media|supports)/.test(head)) out += `${head}{${scopeCss(body, sc)}}\n`;
    else if (head && !head.startsWith('@')) {
      const sel = head.split(',').map(s => {
        s = s.trim();
        if (/^page\b/.test(s)) return sc + s.replace(/^page/, '');
        return `${sc} ${s}`;
      }).join(',');
      out += `${sel}{${body}}\n`;
    }
    i = j;
  }
  return out;
}
const readCss = f => rpx(fs.readFileSync(path.join(MP, f), 'utf8'));

// ── 组件 ──
function nodecard(a, ctx) {
  const steps = interp(a.steps || '', ctx) || [];
  const action = interp(a.action || '', ctx);
  if (!steps.length) return '';
  let h = '<div class="nc"><div class="ncrow">';
  steps.forEach((s, i) => {
    h += `<div class="ncstep ${s.s}"><div class="ncdot"></div><span class="nclbl">${esc(s.k)}</span></div>`;
    if (i < steps.length - 1) h += `<div class="ncline ${s.s === 'done' ? 'done' : ''}"></div>`;
  });
  h += '</div>' + (action ? `<div class="ncbtn">${esc(action)}</div>` : '') + '</div>';
  return h;
}

const TABS = {
  keeper: [['board', '看板', 'stock'], ['pickup', '提货', 'planexport'], ['add', '入库', 'add'], ['mine', '我的', 'mine']],
  boss: [['approve', '审批', 'planapprove'], ['board', '看板', 'stock'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  purchase: [['board', '看板', 'stock'], ['settle', '结算', 'settle'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  sales: [['board', '看板', 'stock'], ['plan', '计划', 'salesplan'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  guest: [['spot', '现货', 'customer'], ['plan', '提计划', 'plan'], ['myplan', '我的计划', 'myplan']],
  wenxi: [['wxtask', '提货任务', 'wxtask']],
};
const tabTree = parse(fs.readFileSync(path.join(MP, 'custom-tab-bar/index.wxml'), 'utf8'));
function tabbar(role, page, todo) {
  const list = (TABS[role] || TABS.wenxi).map(([icon, text, p]) => ({ icon, text, path: `/pages/${p}/index` }));
  const selected = (TABS[role] || TABS.wenxi).findIndex(t => t[2] === page);
  const ctx = { list, selected, todo, pillW: 100 / list.length, moving: false };
  return `<div class="tb">${renderChildren(tabTree.children, ctx, {})}</div>`;
}

// ── 页面 ──
const trees = {};
const pageCss = {};
function page(name) {
  if (!trees[name]) {
    trees[name] = parse(fs.readFileSync(path.join(MP, `pages/${name}/index.wxml`), 'utf8'));
    pageCss[name] = scopeCss(readCss(`pages/${name}/index.wxss`), `.pg-${name}`);
  }
  return trees[name];
}

const CFG = require(process.argv[3] || './data.js');
const DATA = CFG;
const SB = `<div class="x-sbar"><span>9:41</span><i><svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="6" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#2A251C" opacity=".4"/><rect x="2" y="2" width="18" height="9" rx="2"/></svg></i></div>`;
function phone(role, name, cap) {
  const d = DATA[role][name];
  HIDE_SCENES = (name === 'stock' || name === 'customer') ? ['sjh-s4', 'sjh-s5'] : [];
  const body = renderChildren(page(name).children, d.data, { nodecard });
  const todo = DATA[role].todo || 0;
  return `<div><div class="x-phone">${SB}<div class="x-island"></div>
<div class="x-edge"></div><div class="x-wxnav">山晋国贸<div class="x-capsule"><b><i></i><i></i><i></i></b><s></s><u></u></div></div>
<div class="x-scroll mp pg-${name}" data-scroll="${d.scroll || 0}">${body}<div class="x-tabpad"></div></div>
<div class="mp">${tabbar(role, name, todo)}</div><div class="x-homebar"></div></div>
<div class="x-cap">${cap}</div></div>`;
}

const rows = CFG.rows || [];
let html = '';
for (const [title, sub, role, pages, desc] of rows) {
  if (process.env.ROLE && process.env.ROLE !== role) continue;
  html += title ? `<div class="x-rolehd"><h2>${title}</h2><span>${sub}</span></div>${desc ? `<div class="x-roledesc">${desc}</div>` : ''}<div class="x-row">` : `<div class="x-row" style="display:inline-flex;vertical-align:top;margin-right:32px">`;
  for (const [p, cap] of pages) html += phone(role, p, cap);
  html += '</div>';
}

let css = scopeCss(readCss('app.wxss'), '.mp');
css += scopeCss(readCss('custom-tab-bar/index.wxss'), '.tb');
css += scopeCss(readCss('components/nodecard/index.wxss'), '.mp');
for (const k in pageCss) css += pageCss[k];
// 页签图标
for (const f of fs.readdirSync(path.join(MP, 'images/tab'))) {
  const n = f.replace('.png', '');
  css += `.tb .ic[data-i="${n}"]{}\n`;
}
const frame = fs.readFileSync(path.join(__dirname, 'frame.css'), 'utf8');
const ios = fs.readFileSync(process.env.OVERLAY || path.join(__dirname, 'ios27.css'), 'utf8');
const intro = process.env.INTRO ? fs.readFileSync(process.env.INTRO, 'utf8') : (CFG.intro || fs.readFileSync(path.join(__dirname, 'intro.html'), 'utf8'));
const lensSvg = `<svg width="0" height="0" style="position:absolute"><defs><filter id="lg" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage result="mx" preserveAspectRatio="none" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' preserveAspectRatio='none'%3E%3ClinearGradient id='g'%3E%3Cstop offset='0' stop-color='%23ff0000'/%3E%3Cstop offset='.1' stop-color='%23800000'/%3E%3Cstop offset='.9' stop-color='%23800000'/%3E%3Cstop offset='1' stop-color='%23000000'/%3E%3C/linearGradient%3E%3Crect width='100' height='100' fill='url(%23g)'/%3E%3C/svg%3E"/><feImage result="my" preserveAspectRatio="none" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' preserveAspectRatio='none'%3E%3ClinearGradient id='g' x2='0' y2='1'%3E%3Cstop offset='0' stop-color='%2300ff00'/%3E%3Cstop offset='.14' stop-color='%23008000'/%3E%3Cstop offset='.86' stop-color='%23008000'/%3E%3Cstop offset='1' stop-color='%23000000'/%3E%3C/linearGradient%3E%3Crect width='100' height='100' fill='url(%23g)'/%3E%3C/svg%3E"/><feComposite in="mx" in2="my" operator="arithmetic" k2="1" k3="1" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="36" xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>`;
const script = `<script>document.querySelectorAll('[data-scroll]').forEach(e=>e.scrollTop=+e.dataset.scroll)</script>`;

const doc = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${CFG.title || '角色预览'}</title>
<style>${frame}\n${css}\n${ios}</style></head><body>${lensSvg}${intro}${html}${script}</body></html>`;
fs.writeFileSync(OUT, doc);
console.log('ok', OUT, doc.length);
