// 用小程序真实的 wxml/wxss 生成网页预览：结构、拟物件、字号颜色全照原样，
// 只在上面叠 iOS 27 三层做法（ios27.css）。
const fs = require('fs');
const path = require('path');
const MP = process.env.MP_ROOT || path.resolve(__dirname, '../../../miniprogram');   // 2026-09-24 设计：可指到快照目录出「改前」帧   // 项目内相对路径（2026-09-18 从 scratchpad 搬进项目时改）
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
const SKIP = ['opening', 'exportsign', 'oksign', 'canvas', 'custom-tab-bar', 'cloudTipModal', 'hero-banner', 'docchain'];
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
  if (n.tag === 'brandload') {   // 2026-09-18：加载组件同理，塔和描光画不了，画「虚线塔位 + tip 文案」占位，让加载态能验位置和文案
    if (!interp(a.show || '', ctx)) return '';
    return `<div data-t="brandload" class="bl on" style="display:flex;flex-direction:column;align-items:center;padding:30px 0 34px"><div style="width:64px;height:88px;border:2px dashed rgba(118,112,104,.35);border-radius:8px"></div><div style="margin-top:12px;font-size:12px;color:#766F65">${esc(interp(a.tip || '加载中', ctx))}</div></div>`;
  }
  if (n.tag === 'emptydraw') {   // 2026-09-18：空态组件原来在 SKIP 里整个不画，导致只有空态插画的页在四态图里成空壳。文案是静态的，画出来；描线是 js 逐帧拼的 SVG，用虚线圆占位
    if (!interp(a.show || '', ctx)) return '';
    return `<div class="ed"><div class="edcv" style="border:2px dashed rgba(118,112,104,.35);border-radius:50%;background:none;width:96px;height:96px;margin:0 auto 12px"></div><div class="edt">${esc(interp(a.text || '', ctx))}</div></div>`;
  }
  if (SKIP.includes(n.tag)) return '';
  if (n.tag === 'block') return renderChildren(n.children, ctx, H);
  if (H[n.tag]) return H[n.tag](a, ctx);
  // 具名 slot：<slot name="foot"> 要取 __slots.foot，不能和默认 slot 取同一份内容
  // （2026-09-20 设计 1 修：原来任何 <slot> 都返回 __slot，于是 has-foot=true 的弹层
  //   把整段内容在滚动区和底栏里各画了一遍，图上看着像"排版崩了"——是渲染器的错，不是组件的。）
  if (n.tag === 'slot') return a.name ? ((ctx.__slots || {})[a.name] || '') : (ctx.__slot || '');
  if (COMP[n.tag]) return comp(n, ctx, H);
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
  return `<${t}${at}${process.env.ISO_SPOT ? ` data-t="${n.tag}"` : ''}>${renderChildren(n.children, ctx, H)}</${t}>`;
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
const readCss = f => !fs.existsSync(path.join(MP, f)) ? '' : rpx(fs.readFileSync(path.join(MP, f), 'utf8').replace(/^@import[^;]*;/m, ''));  // 镜像补：@import 在渲染器里已由 .mp 下的 app.wxss 提供

// ── 组件 ──
const COMP = {
  'ai-card': { title: '', tag: 'AI 建议', status: 'ready', date: '', note: 'AI 建议，需人工确认' },
  'ai-status': { state: 'checking', text: '', small: false },
  'ai-note': { text: '', level: 'warn', tight: false },
  'ai-tag': { text: '' },
  // 问113-H：今天要处理卡（components/todaycard），默认值照其 properties；渲染器原来没登记，领导审批、业务经理计划首屏的数格整块画不出
  'todaycard': { greet: '', cells: [], row: null, seg: [], on: 0, ok: true },
  // 2026-09-24 设计 6.3 第二轮：我的页 / 我的计划的工牌卡组件（原来没登记，渲染器只画出 slot，卡本身整块没了）
  'usercard': { name: '', roleText: '', org: '', phone: '', title: '', stats: [], tight: false, initial: '' },
  'pg-spot': { gx: 0, gy: 0 },
  'ai-rig': { w: '128rpx', lw: '1.5rpx', live: true },
  'ai-confirm': { show: false, title: '核对 AI 识别结果', fields: [], fallback: false, rows: [], checking: false, unseen: 0 },
  // 2026-09-20 弹层化建的业务组件：wxml 读的是组件自己的 data，渲染器只能从 props 灌，
  // 所以在这里摆一份 mock（同 ai-confirm 的做法）。**改组件字段时这里要跟着改。**
  // 每帧的实际值由配置里的 d.comp 覆盖（见 CUR_COMP）。
  // ★ 默认值必须和组件 properties 的默认值一模一样（sheet/index.js：hasFoot 默认 true）。
  // 这里原来写的是 hasFoot:false —— 凡是不显式传 has-foot 的弹层（arrival-sheet、verify-sheet）
  // 底部按钮区就整个不渲，图上看着像"这个弹层没有按钮"。**mock 的默认值写错 = 整类元素在图上消失。**
  'sheet': { show: false, title: '', sub: '', maskClose: true, hasFoot: true },
  'verify-sheet': { show: false, loading: false, code: '', party: '', date: '', truck: '',
    rows: [], left: 0, photo: '', busy: false, err: '' },
  'arrival-sheet': { show: false, from: '', to: '', busy: false, err: '' },
  'saleinvoice-sheet': { show: false, canWrite: false, step: 'pick', busy: false, error: '',
    invoices: [], cur: null, orders: [], selN: 0, selAmt: '0.00', diff: '', diffBad: false,
    narrowed: false, doneN: 0, doneNo: '', cfShow: false, cfFields: [], cfFile: '' },
  'invoice-sheet': { show: false, canWrite: false, fileName: '', loading: false, error: '',
    head: null, checks: null, invoices: [], rows: [], showRows: false,
    noSettleData: false, unsettled: 0, verdict: '', applying: false, applied: null },
  'settle-sheet': { show: false, canWrite: false, inline: false, fileId: '', fileLabel: '',
    fileName: '', loading: false, applying: false, stat: null, error: '',
    okList: [], okGroups: [], diffGroups: [], missGroups: [], redGroups: [], redPairedGroups: [],
    extraList: [], showOk: false },
};
const ST = { ok: '一致', bad: '不一致', manual: '待人工看', checking: '核对中' };
const compTree = {};
let CUR_COMP = null;   // 本帧的组件内部 data 覆盖（由配置里的 d.comp 提供）
const camel = k => k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
function comp(n, ctx, H) {
  const t = n.tag;
  if (!compTree[t] && !fs.existsSync(path.join(MP, `components/${t}/index.wxml`))) return '';   // 问113-H：组件已挪出 components/（如 saleinvoice-sheet）时不整页崩，按空画
  if (!compTree[t]) compTree[t] = parse(fs.readFileSync(path.join(MP, `components/${t}/index.wxml`), 'utf8'));
  const p = Object.assign({}, COMP[t], (CUR_COMP && CUR_COMP[t]) || {});
  for (const [k, v] of Object.entries(n.attrs)) { if (/^(wx:|bind|catch|class$|style$)/.test(k)) continue; p[camel(k)] = interp(v, ctx); }
  if (t === 'todaycard' && p.card) {   // 问1004-69：渲染器不跑观察者，这里照组件 js 的 build 现算 cs
    let comp0 = null; global.Component = function (o) { comp0 = o; };
    delete require.cache[require.resolve(path.join(MP, 'components/todaycard/index.js'))];
    require(path.join(MP, 'components/todaycard/index.js'));
    const self = { setData: d => Object.assign(p, d) }; comp0.methods.build.call(self, p.cells);
  }
  if (t === 'ai-status') p.label = p.text || ST[p.state] || '';
  if (t === 'usercard' && !p.initial) p.initial = String(p.name || '').slice(0, 1);
  if (t === 'sheet') { p.vis = !!p.show; p.out = false; }   // 10-09：照 sheet/index.js attached()/show 观察者——show 为真才挂节点（V2 丙 07 起 wxml 用 vis 判挂不挂，渲染器原来不设 vis，弹层整块不出）
  if (t === 'ai-confirm' && p.fields && !Array.isArray(p.fields)) Object.assign(p, p.fields);
  // 按 slot 属性把宿主传进来的子节点分成「默认」和「具名」两堆
  const dflt = [], named = {};
  (n.children || []).forEach(c => {
    const sn = c.attrs && c.attrs.slot;
    if (sn) { (named[sn] = named[sn] || []).push(c); } else { dflt.push(c); }
  });
  p.__slot = renderChildren(dflt, ctx, H);
  p.__slots = {};
  for (const k of Object.keys(named)) p.__slots[k] = renderChildren(named[k], ctx, H);
  let h = renderChildren(compTree[t].children, p, H);
  if (p.extClass) h = h.replace('ext-class', p.extClass);
  // 组件样式隔离（2026-09-20 设计 1 补）：微信里组件样式默认是隔离的，
  // 而这个渲染器原来把所有组件的 wxss 都挂在 `.mp` 下 —— **一个组件里的 `.rd` 会打到别的页面上**。
  // 实测：`components/settle-sheet` 的 `.rd{width:140rpx}` 把注册页岗位描述挤成 75px 宽的一条，
  // **图上看着像一个真的排版 bug，而真机上根本不会这样**（差点照这张图去修一个没坏的东西）。
  // 用 display:contents 包一层：**不生成盒子、不影响任何 flex/grid 布局**，只给 CSS 一个作用域钩子。
  return `<div data-t="${t}" class="cmp-${t}" style="display:${t === 'pg-spot' && process.env.ISO_SPOT ? 'inline' : 'contents'}">${h}</div>`;
}
function nodecard(a, ctx) {
  const steps = interp(a.steps || '', ctx) || [];
  const action = interp(a.action || '', ctx);
  if (!steps.length) return '';
  let h = '<div class="nc"><div class="ncrow">';
  steps.forEach((s, i) => {
    h += `<div class="ncstep ${s.s}"><div class="ncdot"></div><span class="nclbl">${esc(s.k)}</span></div>`;
    // 连线的 class 照组件 wxml 原样透传 item.s（`<view class="ncline {{item.s}}">`）。
    // 2026-09-20 修：原来写死成 `s.s === 'done' ? 'done' : ''`，**第四态 error 的虚线画不出来**
    // —— 而「停住之后的线要不要还像会往下走」正是那一态要验的四件之一。
    if (i < steps.length - 1) h += `<div class="ncline ${s.s}"></div>`;
  });
  h += '</div>' + (action ? `<div class="ncbtn">${esc(action)}</div>` : '') + '</div>';
  return h;
}

const TABS = {
  keeper: [['board', '看板', 'stock'], ['pickup', '提货', 'planexport'], ['add', '入库', 'add'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  boss: [['approve', '审批', 'planapprove'], ['board', '看板', 'stock'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  purchase: [['board', '看板', 'stock'], ['settle', '结算', 'settle'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  sales: [['board', '看板', 'stock'], ['plan', '计划', 'salesplan'], ['list', '流水', 'list'], ['mine', '我的', 'mine']],
  guest: [['spot', '现货', 'customer'], ['plan', '提计划', 'plan'], ['myplan', '我的计划', 'myplan']],
  wenxi: [['wxtask', '提货任务', 'wxtask']],
};
const tabTree = parse(fs.readFileSync(path.join(MP, 'custom-tab-bar/index.wxml'), 'utf8'));
function tabbar(role, page, todo, ai) {
  const list = (TABS[role] || TABS.wenxi).map(([icon, text, p]) => ({ icon, text, path: `/pages/${p}/index` }));
  const selected = (TABS[role] || TABS.wenxi).findIndex(t => t[2] === page);
  const ctx = { list, selected, todo, pillW: 100 / list.length, moving: false, aiShow: !!ai, aiDown: ai === 'down', aiAnim: false };
  return `<div class="tb">${renderChildren(tabTree.children, ctx, {})}</div>`;
}

// ── 页面 ──
const trees = {};
const pageCss = {};
const SHELLED = process.env.RT_NO_SHELL ? {} : { planapprove: 'components/pg-approve' };
function page(name) {
  if (!trees[name]) {
    const real = SHELLED[name] || `pages/${name}`;   // 问1009 壳化：审批页签页只是壳，模板和样式的真本在组件里
    trees[name] = parse(fs.readFileSync(path.join(MP, `${real}/index.wxml`), 'utf8'));
    pageCss[name] = scopeCss(readCss(`${real}/index.wxss`), `.pg-${name}`);
    if (process.env.ISO_SPOT) pageCss[name] = pageCss[name].replace(/(^|[\s>+~(,])(view|brandload|opening|emptydraw|sheet|pg-spot|text|scroll-view)(?![-\w])/gm, '$1[data-t="$2"]');
    if (process.env.ISO_SPOT) pageCss[name] = pageCss[name].replace(/^([^@{}\n][^{}\n]*)\{/gm, (m, sel) => sel.split(',').map(x => x.trim().replace(/(::?(after|before|placeholder|selection|-webkit-[\w-]+)[^,]*)?$/, ':not(.cmp-pg-spot *)$1')).join(',') + '{');
  }
  return trees[name];
}

const CFG = require(process.argv[3] || './data.js');
const DATA = CFG;
const SB = `<div class="x-sbar"><span>9:41</span><i><svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="6" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#2A251C" opacity=".4"/><rect x="2" y="2" width="18" height="9" rx="2"/></svg></i></div>`;
function phone(role, name, cap) {
  const key = name;
  const d = DATA[role][key]; name = name.split('#')[0];
  CUR_COMP = d.comp || null;   // 本帧的组件内部 data（弹层类组件必须给，否则只画出空壳）
  HIDE_SCENES = (name === 'stock' || name === 'customer') ? ['sjh-s4', 'sjh-s5'] : [];
  let body = renderChildren(page(name).children, d.data, { nodecard });
  // d.sheetScroll：让弹层内部滚动区停在指定位置。
  // 弹层里「可提交/可核销/可回填」那颗按钮常常在折线以下，不滚就拍不到它，
  // 而「拍不到」在图上和「没有这颗按钮」长得一模一样（skill：图上看不见的不许标合格）。
  if (d.sheetScroll) body = body.replace('class="sheet-sc"', 'class="sheet-sc" data-scroll="' + d.sheetScroll + '"');
  const todo = DATA[role].todo || 0;
  return `<div><div class="x-phone">${SB}<div class="x-island"></div>
<div class="x-edge"></div><div class="x-wxnav">${d.back ? '<div class="x-navback"></div>' : ''}${d.nav || '山晋国贸'}<div class="x-capsule"><b><i></i><i></i><i></i></b><s></s><u></u></div></div>
<div class="x-scroll mp pg-${name}" data-scroll="${d.scroll || 0}">${body}<div class="x-tabpad"></div></div>
<div class="mp">${(!d.tabHide && ((TABS[role]||[]).some(t => t[2] === name) || d.ai)) ? tabbar(role, name, todo, d.ai) : ''}</div>${d.extra || ''}<div class="x-homebar"></div></div>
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
for (const t of Object.keys(COMP)) { if (!fs.existsSync(path.join(MP, `components/${t}/index.wxss`))) continue; css += scopeCss(readCss(`components/${t}/index.wxss`), `.cmp-${t}`); }   // 10-09：verify-sheet 已在 e37bb643 删除，组件不存在就跳过（页面里不会再用到它）
css += scopeCss(readCss('components/emptydraw/index.wxss'), '.mp');   // 空态组件排版（2026-09-18）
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
