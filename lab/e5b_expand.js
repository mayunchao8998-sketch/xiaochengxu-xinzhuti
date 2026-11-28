// E5b：按页面 data 展开 wxml（wx:for / wx:if·elif·else / {{}} / 自定义组件内联 / slot）→ HTML，供 headless Chrome 截图
// 用法：node lab/e5b_expand.js <data.json> <out.html> [页面覆盖 JSON 路径，可选]
// 局限见 比图结果-补.md 的「方法与局限」
const fs = require('fs'), path = require('path'), cp = require('child_process'), vm = require('vm');
const { mkPage, ROOT } = require('./mpload');
const MAPB = new Set(['view','scroll-view','swiper','swiper-item','block','cover-view','movable-area','movable-view','form','label','picker','picker-view','checkbox-group','radio-group','navigator','slot','page-container','button']);
const INL = new Set(['text','cover-image','icon','checkbox','radio','rich-text','progress']);
const cssCache = {};
function css(rel, name) {
  const k = rel + '|' + (name || '');
  if (cssCache[k] === undefined) { const r = cp.spawnSync('python3', [path.join(__dirname, 'e5b_css.py'), rel, name || ''].filter((x, i) => i < 2 || x), { encoding: 'utf8', maxBuffer: 1 << 26 }); cssCache[k] = r.stdout || ''; }
  return cssCache[k];
}
// ---- wxml 解析 ----
function parse(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const root = { tag: '#root', attrs: {}, children: [] }; const stack = [root];
  const wxs = [];
  let pos = 0; const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*?)?)(\/?)>/g; let m;
  const attrRe = /([:\w.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  while ((m = re.exec(src))) {
    const txt = src.slice(pos, m.index); if (txt.trim() || /\{\{/.test(txt)) stack[stack.length - 1].children.push({ text: txt });
    pos = re.lastIndex;
    if (m[2] === 'wxs' && !m[1]) { // 取到 </wxs>
      const end = src.indexOf('</wxs>', pos); const body = end >= 0 ? src.slice(pos, end) : '';
      const at = {}; let a; attrRe.lastIndex = 0; while ((a = attrRe.exec(m[3]))) at[a[1]] = a[2] !== undefined ? a[2] : a[3];
      wxs.push({ module: at.module, src: at.src, body }); pos = end >= 0 ? end + 6 : pos; re.lastIndex = pos; continue;
    }
    if (m[1]) { // close
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === m[2]) { stack.length = i; break; }
      continue;
    }
    const at = {}; let a; attrRe.lastIndex = 0; const as = m[3] || '';
    while ((a = attrRe.exec(as))) at[a[1]] = a[2] !== undefined ? a[2] : (a[3] !== undefined ? a[3] : true);
    const node = { tag: m[2], attrs: at, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!m[4] && !['image', 'input', 'import', 'include', 'icon', 'progress'].includes(m[2])) stack.push(node);
  }
  const tail = src.slice(pos); if (tail.trim()) root.children.push({ text: tail });
  root.wxs = wxs; return root;
}
// ---- 表达式 ----
const GL = globalThis;
function mkScope(data, parent) {
  const own = Object.assign(Object.create(parent || null), data);
  return own;
}
const evalCache = {};
function ev(expr, scope, wxsMods) {
  let f = evalCache[expr];
  if (!f) {
    const mk = e => { try { return new Function('__s', '__w', 'with(__w){with(__s){return (' + e + ');}}'); } catch (x) { return null; } };
    f = mk(expr) || mk('{' + expr + '}') ;
    if (!f) { const g = mk('{' + expr + '}'); f = g; }
    evalCache[expr] = f || (() => undefined);
    if (!f) f = evalCache[expr];
  }
  const prox = new Proxy(scope, { has: (t, k) => (wxsMods && typeof k === 'string' && k in wxsMods && !(k in t)) ? false : typeof k === 'string' && !(k in GL && !(k in t)) && k !== '__s' && k !== '__w' ? true : (k in t), get: (t, k) => (k === Symbol.unscopables ? undefined : t[k]) });
  try { return f(prox, wxsMods || {}); } catch (e) { return undefined; }
}
function mustache(str, scope, wx) {
  const only = /^\s*\{\{([\s\S]*)\}\}\s*$/.exec(str);
  if (only && !/\}\}[\s\S]*\{\{/.test(str)) return { raw: ev(only[1], scope, wx), single: true };
  return { raw: str.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, scope, wx); return v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v)); }), single: false };
}
const esc = s => String(s).replace(/&(?!(nbsp|lt|gt|amp|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escA = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// ---- wxs ----
function loadWxs(list, dir) {
  const mods = {};
  for (const w of list || []) {
    try {
      let body = w.body; if (w.src) body = fs.readFileSync(path.resolve(dir, w.src), 'utf8');
      const m = { exports: {} };
      const ctx = { module: m, getRegExp: (p, f) => new RegExp(p, f), getDate: (...a) => new Date(...a), console, Math, JSON, parseInt, parseFloat, Date, String, Number, Array, Object, isNaN };
      vm.runInNewContext('(function(module){' + body + '\n})(module)', ctx);
      mods[w.module] = m.exports;
    } catch (e) { mods[w.module] = {}; }
  }
  return mods;
}
// ---- 组件 ----
function compInst(rel, props) {
  const dir = path.join(ROOT, rel);
  let inst;
  try { inst = mkPage(rel + '/index.js', { call: async () => ({}) }); } catch (e) { return { err: e.message }; }
  const defs = {}; const P = inst.properties || {};
  Object.keys(P).forEach(k => { const d = P[k]; defs[k] = (d && typeof d === 'object' && 'value' in d) ? d.value : (d && d.type === Boolean ? false : (d && d.type === String ? '' : (d && d.type === Number ? 0 : (d && d.type === Array ? [] : (d && d.type === Object ? {} : null)))));  });
  const data = Object.assign({}, inst.data, defs);
  Object.keys(props).forEach(k => { data[k] = props[k]; });
  // e5c5：组件内部状态（如 exportsign 的 show/cells）页面数据够不着，case.cov = { '组件路径片段': {字段} } 由 e5c_render 放进 globalThis.__COMPOV
  { const ov = globalThis.__COMPOV || {}; Object.keys(ov).forEach(k => { if (rel.indexOf(k) >= 0) Object.assign(data, ov[k]); }); }
  inst.data = data; inst.properties = data;
  const methods = inst.methods || {};
  Object.keys(methods).forEach(k => { inst[k] = methods[k]; });
  inst.triggerEvent = () => {}; inst.getTabBar = () => null; inst.route = '';
  const lt = Object.assign({}, inst.lifetimes || {}); ['created', 'attached', 'ready'].forEach(h => { const f = lt[h] || inst[h]; if (typeof f === 'function') { try { f.call(inst); } catch (e) {} } });
  const obs = inst.observers || {};
  Object.keys(obs).forEach(k => { try { const ks = k.split(',').map(s => s.trim()); const vals = ks.map(x => x.split('.').reduce((o, p) => (o == null ? o : o[p]), inst.data)); obs[k].apply(inst, vals); } catch (e) {} });
  try { const pl = inst.pageLifetimes || {}; if (pl.show) pl.show.call(inst); } catch (e) {}
  return { data: inst.data };
}
const usedCss = new Map();
let LENIENT = false;
function ph(k) {
  if (/(list|rows|items|cars|groups|logs|lines|cells|tabs|opts|options|units|trucks|pieces|specs)$/i.test(k)) return phList();
  if (/(price|amount|money|total|sum|weight|ton|qty|num|cnt|count|w)$/i.test(k)) return '1,234.56';
  if (/(date|time|day|at)$/i.test(k)) return '10-10 09:00';
  if (/(name|title|label|text|tag|desc|hint)$/i.test(k)) return '示例名称';
  if (/spec/i.test(k)) return 'Φ14×9000';
  if (/(code|no|id)$/i.test(k)) return 'JH-202610-001';
  if (/(truck|plate)/i.test(k)) return '晋LC4355';
  return '示例文字';
}
function phItem() { return new Proxy({}, { get: (t, k) => k === Symbol.toPrimitive ? () => '示例文字' : (typeof k === 'string' ? (k === 'length' ? 2 : ph(k)) : undefined) }); }
function phList() { return [phItem(), phItem()]; }
function R(ctxRoot) { return ctxRoot; }
function render(nodes, scope, C) {
  let out = ''; const arr = nodes;
  for (let i = 0; i < arr.length; i++) {
    const n = arr[i];
    if (n.text !== undefined) { out += esc(mustache(n.text, scope, C.wxs).raw === undefined ? '' : (mustache(n.text, scope, C.wxs).single ? (v => v == null ? '' : String(v))(mustache(n.text, scope, C.wxs).raw) : mustache(n.text, scope, C.wxs).raw)); continue; }
    // wx:if 链
    const a = n.attrs;
    if ('wx:elif' in a || 'wx:else' in a) continue; // 由 if 链处理
    let chain = [n];
    // 2026-11-01 续合并3：同一元素既有 wx:for 又有 wx:if（且后面没接 elif／else）时，按小程序先展开 for、再对每一项判 if，交给 forExpand
    const nextIsBranch = (() => { for (let j = i + 1; j < arr.length; j++) { const t = arr[j]; if (t.text !== undefined) { if (!t.text.trim()) continue; return false; } return 'wx:elif' in t.attrs || 'wx:else' in t.attrs; } return false; })();
    if ('wx:for' in a && 'wx:if' in a && !nextIsBranch && !process.env.E5B_OLD_ORDER) { out += forExpand(n, scope, C); continue; }
    if ('wx:if' in a) { for (let j = i + 1; j < arr.length; j++) { const t = arr[j]; if (t.text !== undefined) { if (!t.text.trim()) continue; break; } if ('wx:elif' in t.attrs || 'wx:else' in t.attrs) { chain.push(t); i = j; } else break; } 
      let pick = null;
      for (const c of chain) { if ('wx:else' in c.attrs) { pick = c; break; } const cond = mustache(String(c.attrs['wx:if'] !== undefined ? c.attrs['wx:if'] : c.attrs['wx:elif']), scope, C.wxs); const v = cond.single ? cond.raw : cond.raw; if (v) { pick = c; break; } }
      if (pick) out += forExpand(pick, scope, C);
    } else out += forExpand(n, scope, C);
  }
  return out;
}
function forExpand(n, scope, C) {
  const a = n.attrs;
  if ('wx:for' in a) {
    let list = mustache(String(a['wx:for']), scope, C.wxs).raw;
    const item = a['wx:for-item'] || 'item', idx = a['wx:for-index'] || 'index';
    if (typeof list === 'number') list = Array.from({ length: list }, (_, i) => i);
    if (typeof list === 'string') list = list.split('');
    if (LENIENT && (list === undefined || list === null || (Array.isArray(list) && !list.length))) list = phList();
    let ents = Array.isArray(list) ? list.map((v, i) => [i, v]) : (list && typeof list === 'object' ? Object.keys(list).map(k => [k, list[k]]) : []);
    if (ents.length > 60) ents = ents.slice(0, 60);
    let s = '';
    for (const [k, v] of ents) { const sc = mkScope({ [item]: v, [idx]: k }, scope); if ('wx:if' in a && !mustache(String(a['wx:if']), sc, C.wxs).raw) continue; s += element(n, sc, C); }
    return s;
  }
  return element(n, scope, C);
}
function element(n, scope, C) {
  const tag = n.tag; const a = n.attrs;
  if (tag === 'block') return render(n.children, scope, C);
  if (tag === 'template' && C.tpls) {   // 2026-10-17 P83 实渲：<template name> 只登记不画；<template is data> 用 data 对象当作用域真展开（仅 pageHtml 第 4 参 {tpl:true} 时开）
    if (a.name) return '';
    const tp = C.tpls[typeof a.is === 'string' ? mustache(a.is, scope, C.wxs).raw : ''];
    if (!tp) return '';
    const dsh = (C.tplSh || C.tplObj) && a.data !== undefined ? /^\s*\{\{([\s\S]*)\}\}\s*$/.exec(String(a.data)) : null;   // 问310 tplSh／问205-69 tplObj：opts 开时 data="{{a, b}}" 按小程序简写当对象（默认仍旧口径，不动别的渲染）
    const dv = dsh ? ev('{' + dsh[1] + '}', scope, C.wxs) : (a.data !== undefined ? mustache(String(a.data), scope, C.wxs).raw : {});
    return render(tp.children, mkScope(dv && typeof dv === 'object' ? dv : {}, null), C);
  }
  if (tag === 'slot') { const nm = typeof a.name === 'string' ? a.name : ''; return (C.slots && C.slots[nm]) || ''; }
  const comp = C.comps && C.comps[tag];
  const evalAttr = (k) => { const v = a[k]; if (v === true) return true; return mustache(String(v), scope, C.wxs); };
  if (comp) return component(n, scope, C, comp);
  const html = MAPB.has(tag) ? 'div' : INL.has(tag) ? 'span' : (tag === 'image' ? 'img' : tag === 'input' ? 'input' : tag === 'textarea' ? 'textarea' : tag === 'canvas' ? 'canvas' : 'div');
  const at = [];
  let cls = a.class !== undefined ? String(mustache(String(a.class), scope, C.wxs).raw == null ? '' : mustache(String(a.class), scope, C.wxs).raw).replace(/\s+/g, ' ').trim() : '';
  if (cls) at.push('class="' + escA(cls) + '"');
  let st = a.style !== undefined ? mustache(String(a.style), scope, C.wxs).raw : '';
  if (st == null) st = '';
  if ('hidden' in a) { const h = a.hidden === true ? true : mustache(String(a.hidden), scope, C.wxs).raw; if (h) st = 'display:none;' + st; }
  if (st) at.push('style="' + escA(st) + '"');
  at.push('data-wx="' + tag + '"');
  if (Object.keys(a).some(k => /^(bind|catch|mut-bind)(:)?tap$/.test(k) || k === 'bindlongpress')) at.push('data-tap="1"');   // 问571：可点元素打标，实渲自检据此查「可点／文字框两两相交」
  if (C.cname) at.push('data-c="' + C.cname + '"');
  if (tag === 'image') { let src = a.src !== undefined ? mustache(String(a.src), scope, C.wxs).raw : ''; src = typeof src === 'string' ? src : ''; const lp = require('path').join(__dirname, '..', 'miniprogram', src); const okf = /^\/(images|pages\/aiask\/rig)\//.test(src) && require('fs').existsSync(lp); const isData = /^data:image\//.test(src); at.push(isData ? 'src="' + escA(src) + '" style="object-fit:contain;background:transparent"' : okf ? 'src="file://' + lp + '" style="object-fit:contain;background:transparent' + (a.mode === 'widthFix' ? ';height:auto' : '') + '"' : 'src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="'); }
  if (tag === 'input' || tag === 'textarea') { const v = a.value !== undefined ? mustache(String(a.value), scope, C.wxs).raw : ''; const ph = a.placeholder !== undefined ? mustache(String(a.placeholder), scope, C.wxs).raw : ''; if (v != null && v !== '') at.push('value="' + escA(v) + '"'); if (ph) at.push('placeholder="' + escA(ph) + '"'); if (a.disabled !== undefined && a.disabled !== false) { const d = a.disabled === true ? true : mustache(String(a.disabled), scope, C.wxs).raw; if (d) at.push('disabled'); } }
  if (tag === 'checkbox' || tag === 'radio') { const c = a.checked !== undefined ? mustache(String(a.checked), scope, C.wxs).raw : false; if (c) at.push('data-checked="1"'); }
  if (tag === 'icon' ) { at.push('data-icon="' + escA(a.type || '') + '"'); }
  if (tag === 'switch') { const c = a.checked !== undefined ? mustache(String(a.checked), scope, C.wxs).raw : false; if (c) at.push('data-checked="1"'); }
  if (tag === 'canvas') return '<canvas ' + at.join(' ') + '></canvas>';
  if (tag === 'image' || tag === 'input') return '<' + html + ' ' + at.join(' ') + '>';
  let inner;
  if (tag === 'picker') { inner = render(n.children, scope, C); }
  else inner = render(n.children, scope, C);
  return '<' + html + ' ' + at.join(' ') + '>' + inner + '</' + html + '>';
}
function camel(s) { return s.replace(/-([a-z])/g, (_, x) => x.toUpperCase()); }
function component(n, scope, C, comp) {
  const a = n.attrs; const props = {};
  for (const k of Object.keys(a)) {
    if (/^(wx:|bind|catch|mut-bind|capture|data-|class$|style$|id$|slot$|hidden$)/.test(k)) continue;
    const v = a[k]; let val;
    if (v === true) val = true; else { const m = mustache(String(v), scope, C.wxs); val = m.raw; if (!m.single) { if (val === 'true') val = true; else if (val === 'false') val = false; } }
    props[camel(k)] = val;
  }
  // 静态数字
  const ci = compInst(comp.rel, props);
  if (ci.err) return '<div data-comp-err="' + escA(comp.rel + ':' + ci.err) + '"></div>';
  // 取 Number 类型的字符串转数字
  const wxmlP = path.join(ROOT, comp.rel, 'index.wxml');
  if (!fs.existsSync(wxmlP)) return '';
  const tree = parse(fs.readFileSync(wxmlP, 'utf8'));
  let jj = {}; try { jj = JSON.parse(fs.readFileSync(path.join(ROOT, comp.rel, 'index.json'), 'utf8')); } catch (e) {}
  const comps2 = resolveComps(jj.usingComponents || {}, comp.rel);
  // slot：子节点在宿主 scope 展开
  const slots = {};
  const dflt = []; const named = {};
  for (const ch of n.children) { if (ch.text !== undefined) { dflt.push(ch); continue; } const sn = ch.attrs.slot; if (sn && sn !== true) (named[sn] = named[sn] || []).push(ch); else dflt.push(ch); }
  slots[''] = render(dflt, scope, C); Object.keys(named).forEach(k => { slots[k] = render(named[k], scope, C); });
  const wx = loadWxs(tree.wxs, path.join(ROOT, comp.rel));
  const cn = comp.rel.replace(/[^\w]/g, '_');
  addCss(comp.rel + '/index.wxss', cn);
  const sc = mkScope(ci.data, null);
  const inner = render(tree.children, sc, { wxs: wx, comps: comps2, slots, cname: cn });
  const cls = a.class !== undefined ? mustache(String(a.class), scope, C.wxs).raw : '';
  let st = a.style !== undefined ? mustache(String(a.style), scope, C.wxs).raw : '';
  if ('hidden' in a && (a.hidden === true || mustache(String(a.hidden), scope, C.wxs).raw)) st = 'display:none;' + st;
  return '<div data-host="' + cn + '" data-wx="' + n.tag + '" class="' + escA(cls || '') + '"' + (st ? ' style="' + escA(st) + '"' : '') + (C.cname ? ' data-c="' + C.cname + '"' : '') + '>' + inner + '</div>';
}
function addCss(rel, cn) { if (!usedCss.has(rel)) usedCss.set(rel, css(rel, cn)); }
function resolveComps(uc, fromRel) {
  const o = {};
  for (const k of Object.keys(uc)) { let p = uc[k]; p = p.replace(/^\//, ''); if (!/^(components|pages|miniprogram)\//.test(p) && fromRel) p = path.normalize(path.join(fromRel, p)); o[k] = { rel: p.replace(/\/index$/, '') }; if (/index$/.test(uc[k]) === false) o[k].rel = p; }
  return o;
}
// 问1081-38-38：展开页面时组件生命周期会真起 setInterval（如 fade-blur 的 400ms 轮询），离线展开无人 detached，定时器一直占着事件循环，d7394 扫完 106 页进程不退出（rc=130）。展开期间新起的定时器，展开完一律清掉，不改小程序代码。
function pageHtml(route, data, lenient, opts) {
  const made = [], oSI = global.setInterval, oST = global.setTimeout;
  global.setInterval = function () { const t = oSI.apply(this, arguments); made.push(t); return t; };
  global.setTimeout = function () { const t = oST.apply(this, arguments); made.push(t); return t; };
  try { return pageHtml0(route, data, lenient, opts); }
  finally { global.setInterval = oSI; global.setTimeout = oST; made.forEach(t => { try { clearInterval(t); } catch (e) {} }); }
}
function pageHtml0(route, data, lenient, opts) {
  usedCss.clear(); LENIENT = !!lenient;
  // 问571：顶栏高度是运行时 setData 进来的（sbH／navH／capR，单位 px）。离线出图没代入就占位 0、固定顶栏压住内容。
  //   缺省按常见 iPhone 真机值（状态栏 47、胶囊 32 高 top 51 → navH 87、右让 102）代入，画布 750＝设备 375 的 2 倍，故数值×2；传了就用传的。
  try { if (/\{\{\s*navH\s*\}\}/.test(fs.readFileSync(path.join(ROOT, route + '.wxml'), 'utf8'))) data = Object.assign({ sbH: 94, navH: 174, capR: 204 }, data); } catch (e) {}
  const dirRel = route.replace(/\/index$/, '').replace(/\/[^/]+$/, '') ;
  const wxmlRel = route + '.wxml';
  const tree = parse(fs.readFileSync(path.join(ROOT, wxmlRel), 'utf8'));
  let jj = {}; try { jj = JSON.parse(fs.readFileSync(path.join(ROOT, route + '.json'), 'utf8')); } catch (e) {}
  let aj = {}; try { aj = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')); } catch (e) {}
  const comps = resolveComps(Object.assign({}, aj.usingComponents || {}, jj.usingComponents || {}));
  const wx = loadWxs(tree.wxs, path.dirname(path.join(ROOT, route)));
  const tpls = {};
  if (opts && opts.tpl) { (function walk(ns) { ns.forEach(x => { if (x.tag === 'template' && x.attrs && typeof x.attrs.name === 'string') tpls[x.attrs.name] = x; if (x.children) walk(x.children); }); })(tree.children); }
  const body = render(tree.children, mkScope(data, null), { wxs: wx, comps, tpls: opts && opts.tpl ? tpls : null, tplSh: !!(opts && opts.tplSh), tplObj: !!(opts && opts.tplObj) });
  const base = 'html,body{margin:0;padding:0;width:750px}*{box-sizing:border-box}div{display:block}span{display:inline}\n' +
    'body{font:28px/1.6 -apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif}\n' +
    '[data-host]{display:inline}\n' +
    '[data-wx="button"]{position:relative;display:block;margin-left:auto;margin-right:auto;padding-left:28px;padding-right:28px;font-size:36px;text-align:center;line-height:2.5555;border-radius:10px;overflow:hidden;color:#000;background-color:#f8f8f8;cursor:pointer}\n' +
    '[data-wx="button"]::after{content:" ";width:200%;height:200%;position:absolute;top:0;left:0;border:2px solid rgba(0,0,0,.2);transform:scale(.5);transform-origin:0 0;box-sizing:border-box;border-radius:20px}\n' +
    '[data-wx="image"]{width:640px;height:480px;display:inline-block;background:#e8e8e8}\n[data-wx="input"]{padding:0;border:0;outline:0;background:transparent;font:inherit}\n[data-wx="textarea"]{border:0;outline:0;background:transparent;font:inherit}\n' +
    '[data-wx="scroll-view"]{overflow:auto}[data-wx="text"]{white-space:pre-wrap}\n' +
    '[data-wx="icon"]{display:inline-block;width:46px;height:46px;border-radius:50%;background:#09bb07;vertical-align:middle}\n';
  const app = css('app.wxss');
  const pg = css(route + '.wxss');
  let cc = ''; usedCss.forEach(v => { cc += v + '\n'; });
  return '<!doctype html><meta charset="utf-8"><style>\n' + base + app + '\n/*page*/\n' + pg + '\n/*comps*/\n' + cc + '\n</style>\n' + body;
}
module.exports = { pageHtml };
if (require.main === module) {
  const j = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const data = j.data; if (process.argv[4]) Object.assign(data, JSON.parse(fs.readFileSync(process.argv[4], 'utf8')));
  fs.writeFileSync(process.argv[3], pageHtml(j.page, data));
}
