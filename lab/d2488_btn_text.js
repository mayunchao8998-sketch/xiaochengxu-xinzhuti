// 问077（含原问075-6）按钮文字不顶边、不切字：全站页面在 375pt／320pt 两宽实渲，量所有按钮与按钮类（胶囊）的文字。
// 判据（渲染 1px＝1rpx）：
//   切   文字被硬切——元素或其文字叶子 scrollWidth>clientWidth、文字盒出按钮盒、纵向被 overflow 切、整字省略号截断（text-overflow:ellipsis 且实际被截）
//   贴边 按钮（button 标签与 btn/save/submit/go/fb/ok 等）文字左右到按钮边缘 <24rpx；胶囊/标签类（chip/pill/cap 等）<16rpx
// 渲染方法：lab/e5b_expand.js 展开 wxml（造数沿用 d2430 压测的长数据）＋ headless Chrome（lab/cdp_lib.js）。
// 覆盖：四种变体——A 压测默认长数据；B 在 A 上把按钮文案里的三元换成最长分支；C 在 B 上把造数里的布尔值整体翻转（走 wx:if 的另一侧）；D 把 wx:if 里被 ! 取反的字段置假（渲出「没有时显示」的整块）；E0～E2 把所有 wx:if 条件逐项满足（X === '字面量' 取该字面量，同字段多个字面量分档各取一个）。
// 反证：把 detail 页还原到问075-6 之前（718b5dc3^）的 wxml／wxss，detail 的上传按钮必须被测出贴边或被切（脚本必须变红）。
// 用法：node lab/d2488_btn_text.js            全站整批检查（含反证），有未清项则非 0 退出
//       node lab/d2488_btn_text.js --list <输出目录> [页面过滤...]   只列清单、写 JSON，不判红（出改前改后图用）
const { scaleOf } = require('./_rpxfit.js');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os'), Module = require('module');
const REAL = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(REAL, f), 'utf8');
let bad = 0;
const ok = (m, v) => { if (!v) { bad++; console.log('✗', m); } };

// ---- 页内量测 ----
const MEASURE = `
function btnCheck() {
  var BTN = /(^|-)(btn|pbtn|sbtn|dbtn|abtn|xbtn|fbtn|qbtn|kbtn|cbtn|bbtn|tbtn|hbtn|save|submit|go|go2|fb|golink|fbsi|fbt|fbare|ok)$|btn$/;   // 单独的 .ok 是状态色修饰、不是按钮：下面按 ok 单列规则
  var CAP = /(^|-)(cap|pill|pill2|chip|lchip|ctag|exchip|carchip|fchip|rb-chip|c8chip|scap|bcap|excap|qd-cap|shcap|cashchip|losspill|npill|ap-pill|mp-pill)$/;
  var SKIP = /(^| )(bglow|bgin)( |$)/;
  var out = [], W = document.documentElement.clientWidth, K = window.__K || 1;   // K＝1rpx 折多少 px（320pt 屏 0.8533）：下面凡拿 rpx 门槛比的量值先除 K
  function cls(e) { return String(e.className && e.className.baseVal === undefined ? e.className : e.tagName); }
  function kind(e) {
    if (e.getAttribute('data-wx') === 'button') return 'btn';
    var t = cls(e).split(/\\s+/), k = '';
    t.forEach(function (c) { if (c === 'ok') return; if (BTN.test(c)) k = 'btn'; else if (!k && CAP.test(c)) k = 'cap'; });
    if (!k && window.TAPCLS && t.some(function (c) { return TAPCLS[c]; })) k = 'tap';   // 类名不叫 btn 但在 wxml 里绑了点按的（可点的文字块）也按按钮量
    return k;
  }
  function sel(e) { var c = cls(e).trim().split(/\\s+/).filter(Boolean).slice(0, 3).join('.'); return (e.getAttribute('data-wx') || e.tagName.toLowerCase()) + (c && c !== e.tagName ? '.' + c : ''); }
  [].slice.call(document.querySelectorAll('body *')).forEach(function (e) {
    var k = kind(e); if (!k) return;
    var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    var r = e.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return;
    var t = (e.textContent || '').replace(/\\s+/g, ' ').trim(); if (!t) return;
    if (e.children.length && [].slice.call(e.children).some(function (c) { return kind(c); })) return;   // 容器里还有按钮：量里面的
    if (e.closest('[style*="display:none"]') || SKIP.test(cls(e)) || e.closest('.fflap,.mflap')) return;   // 翻牌数字的上下半片类名叫 fb，不是按钮
    var leaves = [e].concat([].slice.call(e.querySelectorAll('*'))).filter(function (x) { return [].slice.call(x.childNodes).some(function (n) { return n.nodeType === 3 && n.textContent.trim(); }); });
    if (t.length > 40 || leaves.length > 3) return;   // 多段内容的容器（卡片、底条）不是一颗按钮：量里面的按钮
    var qs = [];   // 只量文字节点的盒（图标、小圆点不算文字）
    var tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, null);
    for (var tn; (tn = tw.nextNode());) { if (!tn.textContent.trim()) continue; var rg = document.createRange(); rg.selectNodeContents(tn); [].slice.call(rg.getClientRects()).forEach(function (q) { if (q.width > 0 && q.height > 0) { var pe = tn.parentElement, pc = pe && getComputedStyle(pe); if (pc && pc.textOverflow === 'ellipsis' && pc.overflowX !== 'visible') { var pb = pe.getBoundingClientRect(); q = { left: Math.max(q.left, pb.left), right: Math.min(q.right, pb.right), top: q.top, bottom: q.bottom, width: Math.min(q.right, pb.right) - Math.max(q.left, pb.left), height: q.height }; } qs.push(q); } }); }   // 问1081-45-09：省略号文字只量盒内看得见的那一段（盒外被裁掉的不算出盒、贴边）
    if (!qs.length) return;
    var L = Math.min.apply(null, qs.map(function (q) { return q.left; })), R = Math.max.apply(null, qs.map(function (q) { return q.right; }));
    var T = Math.min.apply(null, qs.map(function (q) { return q.top; })), B = Math.max.apply(null, qs.map(function (q) { return q.bottom; }));
    var why = [];
    var gl = (L - r.left) / K, gr = (r.right - R) / K;
    var bw = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none';
    var face = (cs.backgroundColor && !/rgba\\(\\s*\\d+,\\s*\\d+,\\s*\\d+,\\s*0\\s*\\)|transparent/.test(cs.backgroundColor)) || cs.backgroundImage !== 'none' || bw || cs.boxShadow !== 'none';
    if (k === 'tap') { var tface = face && !(bw && cs.backgroundImage === 'none' && cs.boxShadow === 'none' && /rgba\\(\\s*\\d+,\\s*\\d+,\\s*\\d+,\\s*0\\s*\\)|transparent/.test(cs.backgroundColor)); if (!tface || r.width > W - 64 * K || leaves.length > 2 || t.length < 2 || t.length > 10 || /^[\\d.,+\\-% 万吨元]+$/.test(t)) return; k = 'btn'; }   // 只绑了点按、类名不叫按钮的：有按钮面、单段短文案、不是纯数字才按按钮量（排除点按的列表行、卡片、数字块、单字图标）
    var need = k === 'btn' ? 24 : 16;
    if (face && Math.min(gl, gr) < need - 0.5) why.push('贴边');   // 有按钮面（底色／描边／阴影）才谈文字到边缘；纯文字链接没有面
    var sw = e.scrollWidth, cw = e.clientWidth;
    var cut = false;
    [e].concat([].slice.call(e.querySelectorAll('*'))).forEach(function (x) {
      var xc = getComputedStyle(x);
      if (leaves.indexOf(x) >= 0 && xc.overflowX !== 'visible' && x !== e) { var xr = document.createRange(); xr.selectNodeContents(x); var xq = [].slice.call(xr.getClientRects()).filter(function (q) { return q.width > 0; }), xb = x.getBoundingClientRect(); if (xq.length && (Math.max.apply(null, xq.map(function (q) { return q.right; })) > xb.right + 1 || Math.min.apply(null, xq.map(function (q) { return q.left; })) < xb.left - 1) && xc.textOverflow !== 'ellipsis' && why.indexOf('横切') < 0) why.push('横切'); }
      if (xc.textOverflow === 'ellipsis' && x.scrollWidth > x.clientWidth + 1) cut = true;
      if (xc.webkitLineClamp && xc.webkitLineClamp !== 'none' && x.scrollHeight > x.clientHeight + 1) cut = true;
    });
    if (cut) why.push('省略号');
    if (cs.overflowY !== 'visible' && (B > r.bottom + 1 || T < r.top - 1)) why.push('纵切');
    if (R > r.right + 1 || L < r.left - 1) why.push(cs.overflowX !== 'visible' ? '横切' : '文字出盒');
    if (/某某钢铁贸易有限责任公司/.test(t)) return;   // 造数噪声：把 30 字长名灌进了按钮文案，真数据里按钮不会显示公司全名
    var hs = false; for (var a = e.parentElement; a; a = a.parentElement) { var ac = getComputedStyle(a); if (a.getAttribute('data-wx') === 'scroll-view' || ac.overflowX === 'auto' || ac.overflowX === 'scroll') hs = true; }
    if (!hs && (r.right > W + 1 || r.left < -1)) why.push('按钮出屏');
    out.push({ sel: sel(e), kind: k, text: t.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), gl: Math.round(gl * 10) / 10, gr: Math.round(gr * 10) / 10, sw: sw, cw: cw, lines: qs.map(function (q) { return Math.round(q.top / 3); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length, why: why });
  });
  // 问1081-45-09 退回重做：月份胶囊（.mpick）单独量——文字自然宽 tw、胶囊盒宽 w、文字盒 mvw；不收缩＝mvw 不小于 tw
  [].slice.call(document.querySelectorAll('.mpick')).forEach(function (e) {
    var mv = e.querySelector('.mv'); if (!mv || getComputedStyle(e).display === 'none') return;
    var r = e.getBoundingClientRect(); if (r.width <= 0) return;
    var rg = document.createRange(); rg.selectNodeContents(mv);
    out.push({ sel: 'view.mpick', kind: 'mpick', text: mv.textContent.trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height), gl: 0, gr: 0, sw: mv.scrollWidth, cw: mv.clientWidth, tw: Math.round(rg.getBoundingClientRect().width * 10) / 10, mvw: Math.round(mv.getBoundingClientRect().width * 10) / 10, why: [], lines: [] });
  });
  return out;
}`;

// ---- 造数：复用 d2430 压测的 build（不改它的文件）----
function loadBuild(root) {
  const srcPath = path.join(root, 'lab/d2430_stress_render.js');
  let s = fs.readFileSync(srcPath, 'utf8');
  const a = s.indexOf('const LONGN'), b = s.indexOf('const root = path.join(__dirname');
  const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(path.join(root, 'lab'));
  m._compile("const fs=require('fs'),path=require('path');const E=require(" + JSON.stringify(path.join(root, 'lab/e5b_expand.js')) + ");" +
    "const Module=require('module');const srcP=" + JSON.stringify(path.join(root, 'lab/e5b_expand.js')) + ";" +
    "const mm=new Module(srcP,module);mm.filename=srcP;mm.paths=Module._nodeModulePaths(" + JSON.stringify(path.join(root, 'lab')) + ");mm._compile(fs.readFileSync(srcP,'utf8').replace(/\\n(if \\(require\\.main[\\s\\S]*)$/,'\\n')+'\\nmodule.exports.parse=parse;',srcP);const parse=mm.exports.parse;" +
    "const LABDIR=" + JSON.stringify(path.join(root, 'lab')) + ";" +
    s.slice(a, b).replace(/__dirname/g, 'LABDIR') + "\nmodule.exports={build};", srcPath);
  return m.exports.build;
}

// 按钮类元素里的文字三元 → 最长字面量分支（覆盖 wx:if 三元里的长文案）
const BTNCLS = /(^|[\s-])(btn|pbtn|sbtn|dbtn|abtn|xbtn|fbtn|qbtn|kbtn|cbtn|bbtn|tbtn|hbtn|save|submit|go|go2|fb|ok|golink|cap|pill|pill2|chip|lchip|ctag)(\s|$|")|btn[\s"-]/;
function longestBranches(src) {
  return src.replace(/(<(button|view|text|navigator)\b[^>]*>)(\s*[^<]*?\{\{[^{}]*\?[^{}]*\}\}[^<]*?)(<)/g, (all, open, tag, txt, lt) => {
    if (tag !== 'button' && !BTNCLS.test(open)) return all;
    return open + txt.replace(/\{\{([^{}]*\?[^{}]*)\}\}/g, (m, e) => {
      const lits = (e.match(/'([^']*)'|"([^"]*)"/g) || []).map(x => x.slice(1, -1));
      return lits.length ? lits.sort((p, q) => q.length - p.length)[0] : m;
    }) + lt;
  });
}
// 变体 D：wx:if 里被 ! 取反的根字段置为假（压测造数把它们当真，于是整块「没有时显示」的内容渲不出来）
function negatedPaths(src) {
  const r = new Set();
  (src.match(/wx:(?:if|elif)="\{\{[^"]*\}\}"/g) || []).forEach(a => (a.match(/!\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)(?![\w.(])/g) || []).forEach(x => { const id = x.replace(/^!\s*/, ''); if (!/^(item|index|lite)/.test(id)) r.add(id); }));
  return [...r];
}
function setFalse(d, id) { const sg = id.split('.'); let o = d; for (let i = 0; i < sg.length - 1; i++) { if (!o[sg[i]] || typeof o[sg[i]] !== 'object') o[sg[i]] = {}; o = o[sg[i]]; } o[sg[sg.length - 1]] = false; }
// 变体 E：把页面里所有 wx:if／elif 的条件都「满足」——X === '字面量' 取该字面量（同一字段有多个字面量时分 E0／E1／E2 各取一个），裸 X 取真，!X 取假，X !== 'v' 避开 v。只动根字段，循环项里的字段不动。
function condClaims(src) {
  const loopVars = new Set(['item', 'index']); (src.match(/wx:for-(?:item|index)="([^"]+)"/g) || []).forEach(a => loopVars.add(a.replace(/^[^"]+"|"$/g, '')));
  const claims = {};   // path -> [{op, v}]
  const add = (path, c) => { if (loopVars.has(path.split('.')[0])) return; (claims[path] = claims[path] || []).push(c); };
  (src.match(/wx:(?:if|elif)="\{\{[^"]*\}\}"/g) || []).forEach(a => {
    const e = a.replace(/^wx:(?:if|elif)="\{\{|\}\}"$/g, '');
    e.split(/&&|\|\|/).forEach(part => {
      part = part.trim().replace(/^[(!\s]*(?=[A-Za-z_])/, m => m.includes('!') ? m : '').replace(/[)\s]+$/, '');
      const neg = /^\s*!/.test(part.trim()) ; const q = part.replace(/^[!(\s]+/, '');
      let m;
      if ((m = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*(===?|!==?)\s*(?:'([^']*)'|"([^"]*)"|(\d+(?:\.\d+)?)|(true|false))\s*$/.exec(q))) {
        const lit = m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5] !== undefined ? Number(m[5]) : m[6] === 'true';
        add(m[1], { op: /^!/.test(m[2]) ? 'ne' : 'eq', v: lit });
      } else if ((m = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)$/.exec(q))) add(m[1], { op: neg ? 'false' : 'true' });
    });
  });
  return claims;
}
function applyClaims(d, claims, k) {
  const get = (path) => path.split('.').reduce((o, x) => o == null ? undefined : o[x], d);
  const set = (path, v) => { const sg = path.split('.'); let o = d; for (let i = 0; i < sg.length - 1; i++) { if (!o[sg[i]] || typeof o[sg[i]] !== 'object') o[sg[i]] = {}; o = o[sg[i]]; } o[sg[sg.length - 1]] = v; };
  for (const [path, cs] of Object.entries(claims)) {
    const eqs = cs.filter(c => c.op === 'eq');
    if (eqs.length) { set(path, eqs[Math.min(k, eqs.length - 1)].v); continue; }
    if (cs.some(c => c.op === 'true')) { if (!get(path)) set(path, true); continue; }
    const ne = cs.filter(c => c.op === 'ne'); if (ne.length && ne.some(c => get(path) === c.v)) set(path, '其他');
    else if (cs.some(c => c.op === 'false')) set(path, false);
  }
}
function flipBool(o) { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (o[k] === true) o[k] = false; else if (o[k] === false) o[k] = true; else flipBool(o[k]); } }

// 整批渲染：root 是代码树根（反证时是临时树）；返回 { 'route|sel|text': { 375:{...}, 320:{...}, route, ... } }
// 补充造数：压测造数进不去的整块（列表为空、页面要先 ready）——给这几页塞一条最长文案的数据，保证里面的按钮被量到
const EXTRA = {
  'pages/taskcenter/index': ['mine', 'exception'].map(cur => d => Object.assign(d, {
    deny: false, err: false, ready: true, cur, gstate: 'ok', head: '示例', headN: 3, more: true,
    tiles: [{ g: 'mine', name: '我的', n: 12, on: true }, { g: 'exception', name: '异常', n: 3, er: true }],
    bars: [{ g: 'x', name: '其余组', n: 5, er: true }],
    list: [{ key: 'k1', ops: 'am', title: '某某钢铁贸易有限责任公司', foot: '超期未处理', btn: '去处理', time: '10-18', status: '待办', owner: '业务经理', reason: '差额', tone: 'a', cells: [{ k: '吨', v: '1', u: '吨' }], steps: ['on'] },
      { key: 'k2', title: '某某', btn: '去办理', status: '待我办', owner: '业务经理', reason: '差额', tone: 'a', cells: [{ k: '吨', v: '1', u: '吨' }], steps: ['on'] },
      { key: 'k3', title: '某某', btn: '去办理', status: '待我办', owner: '库管', reason: '差额', tone: 'a', cells: [], steps: [] }]
  })),
  'pages/aiprio/index': [d => Object.assign(d, { loading: false, error: '', ok: true, hasQuote: true, srcOpen: true, unit: false, rows: [{ i: 0, spec: 'HRB400E 20', tons: '12.000', layers: [{ k: 'a', id: 'R1', price: '3,600.00' }] }] }), d => Object.assign(d, { loading: false, error: '', ok: true, hasQuote: false, srcOpen: true, unit: true, rows: [{ i: 0, spec: 'HRB400E 20', tons: '12.000', layers: [] }] })],
  'pages/opsfix/usage': [d => Object.assign(d, { err: '', loaded: true, tab: 'w', tabs: [{ k: 'w', t: '本周' }, { k: 'm', t: '本月' }, { k: 'q', t: '近三月' }] })],
  'pages/aiexam/wrong': [d => Object.assign(d, { loading: false, error: '', list: [{ id: 'q1', q: '某某', face: '甲', fails: ['超时'] }], prevWrong: 3, split: '留出' })],
  'pages/detail/index': [   // 库房出库单上传展开态：未结算（长文案「核对无误 · 确认上传」）与已结算（「补存出库单」）各一
    d => { d.o = Object.assign(d.o || {}, { wbDone: false, saleSettled: false }); Object.assign(d, { canUploadWb: true, wbOpen: true, wbBusy: false, wbCars: [] }); },
    d => { d.o = Object.assign(d.o || {}, { wbDone: false, saleSettled: true }); Object.assign(d, { canUploadWb: true, wbOpen: true, wbBusy: false, wbCars: [] }); }
  ],
  'pages/request/index': [
    d => Object.assign(d, { ready: true, error: false, okDone: false, type: 'edit', sumDiffs: [{ label: '车号', from: 'A', to: 'B' }], typeText: '修改' }),
    d => Object.assign(d, { ready: true, error: false, okDone: false, type: 'unsettle', sumDiffs: [], typeText: '撤销结算' })
  ],
  'pages/planapprove/index': [
    d => Object.assign(d, {
      seg: 'todo', loading: false, withdraws: [{ _id: 'w1', planId: 'p1', code: 'TH-1', byName: '某某', byRole: '业务经理', t: '10-18 09:00', diffs: [{ label: '吨数', from: '1', to: '2' }], reason: '改', exported: true, done: '' }],
      list: [{ _id: 'a1', schemeCode: 'S1', canReview: true, canPass: true, done: '', sp2: [] }]
    })
  ]
};
// 可点元素的类名：从页面和全部组件的 wxml 里抓带 bindtap／catchtap 的标签的静态类名（压测时 bindtap 属性被展开器丢掉，不靠这个就认不出叫 cta、eb、hgo 之类名字的按钮）
const _tapCls = {};
function tapClasses(root, route) {   // 只认本页 wxml 里绑了点按的类（全站合并会让 sm、plate 这类通用类名串页误报）
  const ck = root + '|' + route; if (_tapCls[ck]) return _tapCls[ck];
  const set = {};
  const t = fs.readFileSync(path.join(root, 'miniprogram', route + '.wxml'), 'utf8');
  (t.match(/<(?:view|text|button|navigator|cover-view)\b[^>]*\b(?:bindtap|catchtap|bind:tap|catch:tap)=[^>]*>/g) || []).forEach(tag => { const m = /\sclass="([^"]*)"/.exec(tag); if (m) m[1].replace(/\{\{[^}]*\}\}/g, ' ').split(/\s+/).forEach(c => { if (c && !/^(on|off|dim|ok|sel|act|active|cur)$/.test(c)) set[c] = 1; }); });
  return (_tapCls[ck] = set);
}
const DBG = (...a) => { if (process.env.D2488_DBG) console.error('[d2488]', ...a); };
async function scan(root, routes, outShots) {
  DBG('scan 开始', routes.length);
  const { pageHtml } = require(path.join(root, 'lab/e5b_expand.js'));
  const { prep } = require(path.join(root, 'lab/d2433_render_lib.js'));
  const { launch } = require(path.join(root, 'lab/cdp_lib.js'));
  const build = loadBuild(root);
  const jobs = [], skipped = [];
  for (const route of routes) {
    const wxmlP = path.join(root, 'miniprogram', route + '.wxml');
    const orig = fs.readFileSync(wxmlP, 'utf8');
    const lb = longestBranches(orig);
    const neg = negatedPaths(orig);
    const claims = condClaims(orig), maxEq = Math.max(1, ...Object.values(claims).map(cs => cs.filter(c => c.op === 'eq').length));
    const xs = (EXTRA[route] || []).map((f, i) => 'X' + i);
    for (const v of ['A', 'B', 'C', 'D', 'E0', 'E1', 'E2'].concat(xs)) {
      if (/^E/.test(v) && (!Object.keys(claims).length || Number(v[1]) >= maxEq)) continue;
      if ((v === 'B' || v === 'C') && lb === orig) continue;
      if (v === 'D' && !neg.length) continue;
      let data; try { data = build('pages/' + route.replace(/^pages\//, '')); } catch (e) { skipped.push(route + ' 造数失败 ' + e.message); break; }
      if (/^pages\/list(-tool)?\/index$/.test(route)) { data.ymLabel = '2026 年 11 月'; data.fCust = '山西建龙实业有限公司太原分公司晋中销售分公司'; data.fSpec = 'HRB400E Φ25 12m 盘螺 定尺加长规格 国标一级带肋钢筋'; }   // 问1081-45-09：月份标签是真格式（造数把它灌成 30 字公司名是噪声，会把整行挤出屏）
      if (/^X/.test(v)) EXTRA[route][Number(v[1])](data);
      if (v === 'C') flipBool(data);
      if (v === 'D') neg.forEach(id => setFalse(data, id));
      if (/^E/.test(v)) applyClaims(data, claims, Number(v[1]));
      let h;
      const rf = fs.readFileSync;   // 不写盘：只在展开这一刻让读 wxml 的调用拿到「最长分支」版
      if (v === 'B' || v === 'C') fs.readFileSync = function (f, ...r) { return path.resolve(String(f)) === wxmlP ? lb : rf.call(fs, f, ...r); };
      try { h = pageHtml(route, data, true); } catch (e) { skipped.push(route + '/' + v + ' 展开失败 ' + e.message); continue; } finally { fs.readFileSync = rf; }
      for (const [wl, w] of [['375', 750], ['320', 640]]) jobs.push({ route, v, wl, w, html: prep(h, w).replace('<style>', '<script>window.__K=' + scaleOf(w) + '</script><style>') });
    }
  }
  DBG('展开完成，任务数', jobs.length);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2488_'));
  const hits = {}; const seen = {};
  let b = await launch(), used = 0;
  try {
    // 问1305-46：页面数涨到 750 任务、串行批 6 个要 3 分多钟，逼近 300 秒限时；并发批改 12、浏览器每 72 个页重开（比例不变），只提速，量法和判据一字不动
    const BATCH = 12;
    for (let i = 0; i < jobs.length; i += BATCH) {
      if (used >= BATCH * 6) { await b.close(); b = await launch(); used = 0; }
      const chunk = jobs.slice(i, i + BATCH); used += chunk.length; DBG('批', i);
      await Promise.all(chunk.map(async (j, k) => {
        const f = path.join(tmp, i + '_' + k + '.html');
        fs.writeFileSync(f, j.html.replace(/<\/body>|$/, '<script>window.TAPCLS=' + JSON.stringify(tapClasses(root, j.route)) + ';' + MEASURE + '</script>'));
        let pg, res;
        for (let t = 0; t < 3 && !res; t++) { try { pg = await b.page(j.w, 1700); await pg.load(f, 500); res = JSON.parse(await pg.eval('JSON.stringify(btnCheck())')); if (outShots && outShots.has(j.route + '|' + j.v + '|' + j.wl)) { const sp = outShots.get(j.route + '|' + j.v + '|' + j.wl); const H = await pg.eval('document.documentElement.scrollHeight');
          const rc = JSON.parse(await pg.eval("JSON.stringify([].slice.call(document.querySelectorAll('[data-wx=button],.xbtn')).filter(function(e){return /确认上传|补存出库单|导出/.test(e.textContent)}).map(function(e){var r=e.getBoundingClientRect();return [r.left,r.top+scrollY,r.right,r.bottom+scrollY]}))"));
          if (rc.length) { await pg.resize(j.w, 800); await pg.eval("[].slice.call(document.querySelectorAll('body *')).forEach(function(e){if(getComputedStyle(e).position==='fixed')e.style.display='none'})"); await pg.eval('window.scrollTo(0,' + Math.max(0, Math.round(rc[0][1] - 360)) + ')'); await pg.shot(sp); } else { await pg.resize(j.w, Math.max(900, Math.min(H, 6000))); await pg.shot(sp); } } } catch (e) { if (t === 2) skipped.push(j.route + '/' + j.v + '/' + j.wl + ' 量测失败 ' + e.message); } finally { try { if (pg) await pg.close(); } catch (e) {} } }
        fs.rmSync(f, { force: true });
        for (const x of res || []) {
          const key = j.route + '|' + x.sel + '|' + x.text;
          seen[key] = seen[key] || { route: j.route, sel: x.sel, text: x.text, kind: x.kind, m: {} };
          const slot = seen[key].m[j.wl] = seen[key].m[j.wl] || x;
          if (x.why.length && !(slot.why && slot.why.length)) seen[key].m[j.wl] = x;   // 同一按钮多变体取有问题的那个
          if (x.why.length) hits[key] = seen[key];
        }
      }));
    }
  } finally { await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  return { hits, seen, skipped, nJobs: jobs.length };
}

function allRoutes() {
  const a = JSON.parse(rd('miniprogram/app.json')), ps = a.pages.slice();
  for (const s of (a.subpackages || a.subPackages || [])) for (const p of s.pages) ps.push(s.root + '/' + p);
  return ps.map(p => p.replace(/^\//, ''));
}
// 冻结区：只列清单不改（闻喜库、看板首屏、客户现货首屏）；命中这里的不计红，但必须列出
const FROZEN = [/^pages\/wxtask\//, /^pages\/millstock\//];
const frozen = r => FROZEN.some(re => re.test(r));
const fmt = h => Object.keys(h.m).sort().reverse().map(w => w + 'pt:' + (h.m[w].why.length ? '[' + h.m[w].why.join('+') + ']' : '正常') + ' 左' + h.m[w].gl + ' 右' + h.m[w].gr + ' 宽' + h.m[w].w + ' sw/cw=' + h.m[w].sw + '/' + h.m[w].cw).join(' | ');

// 问1081-45-09（审核明令，依问818 用户 11-08 真机原话「不换行、超长省略」）：pages/list、list-tool 的 .fchip.fbig 里长值省略号是问818 授权的，只对「省略号」一项点名豁免；贴边、出盒、出屏、挤扁照判不豁免
const ELL_OK = h => /^pages\/list(-tool)?\/index$/.test(h.route) && /fchip\.fbig/.test(h.sel);
function exemptEll(list) {
  list.forEach(h => { if (ELL_OK(h)) Object.keys(h.m).forEach(w => { h.m[w].why = h.m[w].why.filter(x => x !== '省略号'); }); });
  return list.filter(h => !ELL_OK(h) || Object.keys(h.m).some(w => h.m[w].why.length));
}

// 月份胶囊不收缩：list、list-tool 的 .mpick 文字盒宽不小于文字自然宽（被量到、两宽都要有）
function monthNow(rr) {
  const ms = Object.values(rr.seen).filter(h => h.sel === 'view.mpick' && /^pages\/list(-tool)?\/index$/.test(h.route));
  const bad = [];
  ms.forEach(h => ['375', '320'].forEach(w => { const x = h.m[w]; if (!x) bad.push(h.route + ' ' + h.text + ' ' + w + 'pt 未量到'); else if (x.mvw < x.tw - 0.5 || x.sw > x.cw + 1) bad.push(h.route + ' ' + h.text + ' ' + w + 'pt 文字盒' + x.mvw + '<文字' + x.tw); }));
  return { n: ms.length, routes: new Set(ms.map(h => h.route)).size, bad };
}
function squashNow(rr) {
  const cs = Object.values(rr.seen).filter(h => /fchip\.fbig/.test(h.sel) && /^pages\/list(-tool)?\/index$/.test(h.route));
  return { n: cs.length, bad: cs.filter(h => h.m['375'].w < 128 - 1 || h.m['320'].w < 128 * 640 / 750 - 1).map(h => h.route + ' ' + h.text) };
}
module.exports = { scan, allRoutes, frozen, fmt, MEASURE, longestBranches };

if (require.main === module) (async () => {
  const args = process.argv.slice(2);
  const listMode = args[0] === '--list';
  const routes = allRoutes().filter(r => !(listMode && args.slice(2).length) || args.slice(2).some(f => r.includes(f)));
  const r = await scan(REAL, routes);
  r.skipped.forEach(s => console.log('跳过', s));
  const list = Object.values(r.hits);
  if (listMode) {
    fs.mkdirSync(args[1], { recursive: true });
    fs.writeFileSync(path.join(args[1], '按钮文字清单.json'), JSON.stringify(list, null, 1));
    fs.writeFileSync(path.join(args[1], '按钮文字全量.json'), JSON.stringify(Object.values(r.seen), null, 1));
    list.forEach(h => console.log((frozen(h.route) ? '冻结 ' : '命中 ') + h.route, h.sel, JSON.stringify(h.text), fmt(h)));
    console.log('渲染 ' + r.nJobs + ' 次，量到按钮类 ' + Object.keys(r.seen).length + ' 个，命中 ' + list.length + '（冻结 ' + list.filter(h => frozen(h.route)).length + '）');
    process.exit(0);
  }
  // 1. 全站无未清项
  const list2 = exemptEll(list);
  const live = list2.filter(h => !frozen(h.route));
  live.forEach(h => ok('按钮文字 ' + h.route + ' ' + h.sel + ' ' + JSON.stringify(h.text) + ' ' + fmt(h), false));
  list.filter(h => frozen(h.route)).forEach(h => console.log('冻结（只列不改）', h.route, h.sel, JSON.stringify(h.text), fmt(h)));
  { const mo = monthNow(r); ok('list、list-tool 的月份胶囊不收缩（文字盒宽不小于文字宽，两宽都被量到）' + (mo.bad.length ? '：' + mo.bad.join('、') : ''), mo.routes === 2 && !mo.bad.length); }
  { const sq = squashNow(r); ok('list、list-tool 的 .fchip.fbig 两宽都不被挤扁（≥128rpx，被量到）' + (sq.bad.length ? '：' + sq.bad.join('、') : ''), sq.n >= 4 && !sq.bad.length); }
  // 2. detail 上传按钮必须被量到且正常（不是没量到就算过）
  const up = Object.values(r.seen).filter(h => h.route === 'pages/detail/index' && /核对无误 确认上传/.test(h.text));   // 10-25 审核收回放宽：抓取时 \s+ 归一成一个半角空格（第 36 行），全角空格渲染后即此一种；文案原样另由下方静态钉子钉死「　」
  ok('detail 页「核对无误　确认上传」被量到', up.length >= 1);
  ok('detail 页上传按钮 375 与 320 两宽都量到', up.length >= 1 && up.every(h => h.m['375'] && h.m['320']));
  ok('渲染覆盖：量到的按钮类不少于 190 个', Object.keys(r.seen).length >= 190);
  // 3. 静态钉子：文案原样、版式
  const wx = rd('miniprogram/pages/detail/index.wxml'), ss = rd('miniprogram/pages/detail/index.wxss');
  ok('detail 文案保持「核对无误　确认上传」', /'核对无误　确认上传'/.test(wx) && !/核对无误并上传/.test(wx));
  ok('detail 上传行用 btns fit 版式', /<view class="btns fit">\s*<view class="gcap">\s*<button class="btn ghost gcap-b"[^>]*doUploadWb/.test(wx));   // 问1044：按钮并入玻璃胶囊 .gcap，包一层
  ok('detail .btns.fit 允许换行、按钮按内容分宽', /\.btns\.fit\{[^}]*flex-wrap:\s*wrap/.test(ss) && /\.btns\.fit \.btn\{[^}]*flex:\s*1 1 auto/.test(ss));
  ok('detail .btns.fit 按钮左右内边距 ≥24', (/\.btns\.fit \.btn\{[^}]*padding:\s*\d+rpx (\d+)rpx/.exec(ss) || [0, 0])[1] >= 24);
  const vss = rd('miniprogram/pages/vehicle/index.wxss');
  ok('vehicle 统计行允许折行，导出钮不出屏', /\.vst\{[^}]*flex-wrap:\s*wrap/.test(vss));
  const tss = rd('miniprogram/pages/taskcenter/index.wxss');
  // 问1044／问1061：归属章改纯字（.own 无底无框无内边距、青瓷深灰字），不再是胶囊，「左右内边距 ≥24」判据随之换成「纯字不撑盒」：无底、无框、padding:0、不再有 padding 非零的旧写法
  ok('taskcenter 归属章 .own 纯字（无底无框 padding:0），无残留的胶囊内边距', /\.own,\.own\.me,\.own\.er,\.lite \.own\.me,\.lite \.own\.er\{[^}]*background:none[^}]*border:none[^}]*padding:0/.test(tss) && !/\.own[^{}]*\{[^}]*padding:\s*[1-9]/.test(tss));
  const PADPINS = [   // 问077-④：胶囊小钮左右内边距 ≥24rpx（文件、选择器、取左右内边距的正则）
    ['pages/detail/index.wxss', '.g01src', /\.g01src\{[^}]*padding:\s*\d+rpx (\d+)rpx/], ['pages/detail/index.wxss', '.plate（页内加宽）', /\n\.plate\{\s*padding-left:\s*(\d+)rpx/], ['pages/detail/index.wxss', '.dh-band .plate', /\.dh-band \.plate\{[^}]*padding:\s*\d+rpx (\d+)rpx/],
    ['pages/outimport/index.wxss', '.del', /\n\.del\{[^}]*padding:\s*\d+rpx (\d+)rpx/],
    ['pages/aitrade/list.wxss', '.scope', /\.scope\{[^}]*padding:\s*\d+rpx (\d+)rpx/], ['pages/report/index.wxss', '.lnote', /\n\.lnote\{[^}]*padding:\s*\d+rpx (\d+)rpx/],
  ];
  PADPINS.forEach(([f, n, re]) => ok('内边距钉子 ' + f + ' ' + n + ' 左右 ≥24', (re.exec(rd('miniprogram/' + f)) || [0, 0])[1] >= 24));
  ok('aiask 提醒组 .rmg 宽度不超过父级', /\.rmg\{[^}]*max-width:\s*100%/.test(rd('miniprogram/pages/aiask/index.wxss')));
  ok('report 「全屏」钮 .lnote 不收缩', /\n\.lnote\{\s*flex:\s*none;/.test(rd('miniprogram/pages/report/index.wxss')));
  // 2026-10-31 d2488 钉点前移（基线 fb2a2a75 起页面按预览重做：.pl 改无底文字钮、.ents 改两格无框、.q .qn 改 .qnum）；换成对现行结构更严的钉
  {
    const aw = rd('miniprogram/pages/aiask/index.wxss');
    ok('aiask .pl 无底文字钮：不换行、热区伪元素高 ≥88rpx 且左右外扩（取代左右内边距 ≥24）', /\n\.pl\{[^}]*white-space:\s*nowrap/.test(aw) && /\n\.pl::after\{[^}]*left:\s*-\d+rpx;[^}]*right:\s*-\d+rpx;[^}]*height:\s*(\d+)rpx/.test(aw) && +(/\n\.pl::after\{[^}]*height:\s*(\d+)rpx/.exec(aw) || [0, 0])[1] >= 88);
    ok('aiask 入口行 .ents 两格等分不撑破（.ent flex:1 1 0＋min-width:0，取代允许折行）', /\.ents\{[^}]*display:\s*flex/.test(aw) && /\.ent\{[^}]*flex:\s*1 1 0;[^}]*min-width:\s*0/.test(aw));
    ok('aiask 卡片数字 .q .qnum 不换行、等宽数字（取代 .q .qn 允许折行）', /\.q \.qnum\{[^}]*white-space:\s*nowrap/.test(aw) && /\.q \.qnum\{[^}]*tabular-nums/.test(aw));
  }
  // 4. 反证：还原到问075-6 之前的 detail，脚本必须测出 detail 上传按钮有问题
  const tr = fs.mkdtempSync(path.join(os.tmpdir(), 'd2488_tree_'));
  try {
    cp.execSync('mkdir -p ' + tr + '/lab && cp ' + REAL + '/lab/*.js ' + REAL + '/lab/*.py ' + tr + '/lab/ && cp -R ' + REAL + '/lab/audit ' + tr + '/lab/audit && cp -R ' + REAL + '/miniprogram ' + tr + '/miniprogram', { stdio: 'ignore' });
    for (const f of ['wxml', 'wxss']) fs.writeFileSync(path.join(tr, 'miniprogram/pages/detail/index.' + f), cp.execFileSync('git', ['-C', REAL, 'show', '718b5dc3^:miniprogram/pages/detail/index.' + f], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    const u = await scan(tr, ['pages/detail/index']);
    const hit = Object.values(u.hits).filter(h => /核对无误(?: | · )确认上传/.test(h.text));   // 10-25 审核收回放宽：反证树只认新旧两种确切写法（归一后）
    ok('反证：detail 还原到问075-6 之前，上传按钮必须被测出（贴边或切字）', hit.length >= 1);
    if (hit.length) console.log('反证命中（撤修后应有）：', fmt(hit[0]));
    // 问1081-45-09 静态钉＋反证：两页 .fchip.fbig 须有最小宽（≥128rpx，8 的倍数）与限宽，.mleft 仍 nowrap；去掉最小宽，渲染必须测出挤扁／出屏
    for (const pg of ['list', 'list-tool']) {
      const lw = rd('miniprogram/pages/' + pg + '/index.wxss');
      const fb = (lw.match(/\.mleft \.fchip\.fbig\{min-width:\s*(\d+)rpx;\s*max-width:\s*(\d+)rpx;?\}/) || []);
      ok(pg + '：.fchip.fbig 有最小宽（≥128rpx、8 的倍数）且限宽', fb[1] && +fb[1] >= 128 && +fb[1] % 8 === 0 && fb[2] && +fb[2] % 8 === 0 && +fb[2] >= +fb[1]);
      ok(pg + '：.mleft 保持 nowrap（问818）', /\.mleft\{[^}]*flex-wrap:\s*nowrap/.test(lw));
      const q = path.join(tr, 'miniprogram/pages/' + pg + '/index.wxss');
      fs.writeFileSync(q, fs.readFileSync(q, 'utf8').replace(/(\.mleft \.fchip\.fbig\{)min-width:\s*\d+rpx;/, '$1min-width:0;flex-shrink:0;'));
    }
    const u3 = await scan(tr, ['pages/list/index', 'pages/list-tool/index']);
    const squash = rr => Object.values(rr.seen).filter(h => /fchip\.fbig/.test(h.sel) && /^pages\/list(-tool)?\/index$/.test(h.route) && (h.m['375'].w < 128 - 1 || h.m['320'].w < 128 * 640 / 750 - 1));
    const hit3 = exemptEll(Object.values(u3.hits)).filter(h => /fchip\.fbig/.test(h.sel)).concat(squash(u3));
    ok('反证：list、list-tool 的 .fchip.fbig 不让位（去最小宽、不收缩），胶囊必须被测出（挤扁／出屏）', new Set(hit3.map(h => h.route)).size === 2);
    // 问1081-45-09 退回重做：月份胶囊不收缩（静态钉＋反证）。撤修＝两页还原成 .mleft > picker、.mpick 可收缩（flex:0 1 auto），月份胶囊宽度断言必须变红
    // 渲染库按树缓存页面样式：同一棵树扫第二遍读到旧样式，所以反证另起一棵新树
    const tr2 = fs.mkdtempSync(path.join(os.tmpdir(), 'd2488_tree2_'));
    cp.execSync('mkdir -p ' + tr2 + '/lab && cp ' + REAL + '/lab/*.js ' + REAL + '/lab/*.py ' + tr2 + '/lab/ && cp -R ' + REAL + '/lab/audit ' + tr2 + '/lab/audit && cp -R ' + REAL + '/miniprogram ' + tr2 + '/miniprogram', { stdio: 'ignore' });
    try {
    for (const pg of ['list', 'list-tool']) {
      const lw = rd('miniprogram/pages/' + pg + '/index.wxss');
      ok(pg + '：.mleft > picker 与 .mpick 不收缩（flex:0 0 auto）', /\.mleft > picker\{flex:\s*0 0 auto;/.test(lw) && /\.mpick\{[^}]*flex:\s*0 0 auto;/.test(lw));
      const q = path.join(tr2, 'miniprogram/pages/' + pg + '/index.wxss');
      fs.writeFileSync(q, lw.replace(/(\.mleft > picker\{)flex:\s*0 0 auto;max-width:100%;/, '$1flex:0 1 auto;min-width:0;').replace(/(\.mpick\{[^}]*?)flex:\s*0 0 auto;/, '$1flex:0 1 auto;'));
    }
    const u4 = await scan(tr2, ['pages/list/index', 'pages/list-tool/index']);
    var mo4 = monthNow(u4);
    } finally { cp.spawnSync('rm', ['-rf', tr2]); }
    ok('反证：list、list-tool 月份胶囊撤回可收缩，月份胶囊宽度断言必须变红（两页都被测出）' + (mo4.bad.length < 2 ? '；实测 n=' + mo4.n + ' ' + mo4.bad.join('、') : ''), mo4.bad.length >= 2 && new Set(mo4.bad.map(x => x.split(' ')[0])).size === 2);
  } finally { cp.spawnSync('rm', ['-rf', tr]); }
  console.log(bad ? 'd2488 未过：' + bad + ' 项' : 'd2488 通过：全站按钮文字不切字、不贴边（冻结区只列清单）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
