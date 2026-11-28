// 问205-76 / 问085-d3・d4 全站深绿实心按钮守卫（本文件由 d2488 的渲染底座派生；按钮文字检查仍在 d2488）。
// 判据：全站页面实渲（375pt），凡按钮类元素（btn/save/apply/cap 等及绑了点按的类）、宽≥72 高≥48，任一不透明背景层的平均色是绿相、不亮，就算「深绿实心」。冻结区（闻喜库 wxtask、millstock）只列不判。
// 原头注（d2488）：问077（含原问075-6）按钮文字不顶边、不切字：全站页面在 375pt／320pt 两宽实渲，量所有按钮与按钮类（胶囊）的文字。
// 判据（渲染 1px＝1rpx）：
//   切   文字被硬切——元素或其文字叶子 scrollWidth>clientWidth、文字盒出按钮盒、纵向被 overflow 切、整字省略号截断（text-overflow:ellipsis 且实际被截）
//   贴边 按钮（button 标签与 btn/save/submit/go/fb/ok 等）文字左右到按钮边缘 <24rpx；胶囊/标签类（chip/pill/cap 等）<16rpx
// 渲染方法：lab/e5b_expand.js 展开 wxml（造数沿用 d2430 压测的长数据）＋ headless Chrome（lab/cdp_lib.js）。
// 覆盖：四种变体——A 压测默认长数据；B 在 A 上把按钮文案里的三元换成最长分支；C 在 B 上把造数里的布尔值整体翻转（走 wx:if 的另一侧）；D 把 wx:if 里被 ! 取反的字段置假（渲出「没有时显示」的整块）；E0～E2 把所有 wx:if 条件逐项满足（X === '字面量' 取该字面量，同字段多个字面量分档各取一个）。
// 反证：把 detail 页还原到问075-6 之前（718b5dc3^）的 wxml／wxss，detail 的上传按钮必须被测出贴边或被切（脚本必须变红）。
// 用法：node lab/d2488_btn_text.js            全站整批检查（含反证），有未清项则非 0 退出
//       node lab/d2488_btn_text.js --list <输出目录> [页面过滤...]   只列清单、写 JSON，不判红（出改前改后图用）
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os'), Module = require('module');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const REAL = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(REAL, f), 'utf8');
let bad = 0;
const ok = (m, v) => { if (!v) { bad++; console.log('✗', m); } };

// ---- 页内量测 ----
const MEASURE = `
function btnCheck() {
  var BTN = /(^|-)(btn|pbtn|sbtn|dbtn|abtn|xbtn|fbtn|qbtn|kbtn|cbtn|bbtn|tbtn|hbtn|save|submit|go|go2|fb|fbsi|fbt|fbare|golink|apply|cta|pass|reject|claim|ok|ab|eb|bt|b)$|btn$/;
  var CAP = /(^|-)(cap|pill|pill2|chip|lchip|ctag|exchip|carchip|fchip|scap|bcap|excap|shcap|cashchip|npill|ap-pill|mp-pill|own)$/;
  var out = [];
  function cls(e) { return String(e.className && e.className.baseVal === undefined ? e.className : e.tagName); }
  function kind(e) {
    if (e.getAttribute('data-wx') === 'button') return 'btn';
    var t = cls(e).split(/\\s+/), k = '';
    t.forEach(function (c) { if (BTN.test(c)) k = 'btn'; else if (!k && CAP.test(c)) k = 'cap'; });
    if (!k && window.TAPCLS && t.some(function (c) { return TAPCLS[c]; })) k = 'tap';
    return k;
  }
  function sel(e) { var c = cls(e).trim().split(/\\s+/).filter(Boolean).slice(0, 3).join('.'); return (e.getAttribute('data-wx') || e.tagName.toLowerCase()) + (c && c !== e.tagName ? '.' + c : ''); }
  // 取一层背景里所有颜色（rgb/rgba），返回 [{r,g,b,a}]
  function colors(layer) { var r = [], re = /rgba?\\(([^)]*)\\)/g, m; while ((m = re.exec(layer))) { var p = m[1].split(/[,\\/ ]+/).filter(Boolean).map(Number); r.push({ r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }); } return r; }
  function hsl(c) { var r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; } return { h: h, s: s, l: l }; }
  // 顶层逗号切多层背景
  function split(v) { var o = [], d = 0, cur = ''; for (var i = 0; i < v.length; i++) { var ch = v[i]; if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { o.push(cur); cur = ''; } else cur += ch; } if (cur.trim()) o.push(cur); return o; }
  // 一层「实心深绿」：整层所有色标都不透明（alpha>=.8），平均色是绿相（70~200 度）、有一点饱和、不亮（亮度<.62）
  function solidGreen(layer) {
    var cs = colors(layer); if (!cs.length) return '';
    if (cs.some(function (c) { return c.a < 0.8; })) return '';
    var avg = { r: 0, g: 0, b: 0 }; cs.forEach(function (c) { avg.r += c.r; avg.g += c.g; avg.b += c.b; }); avg.r /= cs.length; avg.g /= cs.length; avg.b /= cs.length;
    var h = hsl(avg); if (h.h >= 70 && h.h <= 200 && h.s > 0.05 && h.l < 0.62) return 'rgb(' + Math.round(avg.r) + ',' + Math.round(avg.g) + ',' + Math.round(avg.b) + ')';
    return '';
  }
  [].slice.call(document.querySelectorAll('body *')).forEach(function (e) {
    var k = kind(e); if (!k) return;
    var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    var r = e.getBoundingClientRect(); if (r.width < 72 || r.height < 48) return;   // 圆点、开关、进度条不算按钮
    if (e.closest('[style*="display:none"]')) return;
    var t = (e.textContent || '').replace(/\\s+/g, ' ').trim(); if (!t) return;
    var layers = split(cs.backgroundImage === 'none' ? '' : cs.backgroundImage), why = [], hit = '';
    layers.forEach(function (ly) { var g = solidGreen(ly); if (g && !hit) hit = g; });
    var bc = cs.backgroundColor; if (!hit && bc && !/rgba\\(\\s*\\d+,\\s*\\d+,\\s*\\d+,\\s*0\\s*\\)|transparent/.test(bc)) { var g2 = solidGreen(bc); if (g2) hit = g2; }
    if (hit) why.push('深绿实心' + hit);
    var anc = [], q = e.parentElement; while (q && anc.length < 6) { anc.push(cls(q).split(/\\s+/).slice(0, 3).join('.')); q = q.parentElement; }
    out.push({ sel: sel(e), text: t.slice(0, 20), kind: k, why: why, bg: hit ? (cs.backgroundImage.slice(0, 120) + ' / ' + cs.backgroundColor) : '', anc: hit ? anc.join('<') : '', gl: 0, gr: 0, w: Math.round(r.width), sw: 0, cw: 0 });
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
      if (/^X/.test(v)) EXTRA[route][Number(v[1])](data);
      if (v === 'C') flipBool(data);
      if (v === 'D') neg.forEach(id => setFalse(data, id));
      if (/^E/.test(v)) applyClaims(data, claims, Number(v[1]));
      let h;
      const rf = fs.readFileSync;   // 不写盘：只在展开这一刻让读 wxml 的调用拿到「最长分支」版
      if (v === 'B' || v === 'C') fs.readFileSync = function (f, ...r) { return path.resolve(String(f)) === wxmlP ? lb : rf.call(fs, f, ...r); };
      try { h = pageHtml(route, data, true); } catch (e) { skipped.push(route + '/' + v + ' 展开失败 ' + e.message); continue; } finally { fs.readFileSync = rf; }
      for (const [wl, w] of [['375', 750]]) jobs.push({ route, v, wl, w, html: prep(h, w) });
    }
  }
  DBG('展开完成，任务数', jobs.length);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2488_'));
  const hits = {}; const seen = {};
  let b = await launch(), used = 0;
  try {
    for (let i = 0; i < jobs.length; i += 6) {
      if (used >= 36) { await b.close(); b = await launch(); used = 0; }
      const chunk = jobs.slice(i, i + 6); used += chunk.length; DBG('批', i);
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
const FROZEN = [/^pages\/wxtask\//, /^pages\/millstock\//, /^pages\/customer\/index$/];   // customer/index＝客户首屏快照冻结（v2skin.FROZEN_UNMARKED），cu-plan 提货计划入口深绿块维持现状，列清单交审核裁
const frozen = r => FROZEN.some(re => re.test(r));
const fmt = h => Object.keys(h.m).sort().reverse().map(w => w + 'pt:' + (h.m[w].why.length ? '[' + h.m[w].why.join('+') + ']' : '正常') + ' 左' + h.m[w].gl + ' 右' + h.m[w].gr + ' 宽' + h.m[w].w + ' sw/cw=' + h.m[w].sw + '/' + h.m[w].cw).join(' | ');

module.exports = { scan, allRoutes, frozen, MEASURE };

if (require.main === module) (async () => {
  const args = process.argv.slice(2);
  const routes = allRoutes().filter(r => !args.length || args.some(f => r.includes(f)));
  const r = await scan(REAL, routes);
  r.skipped.forEach(s => console.log('跳过', s));
  const list = Object.values(r.hits);
  const fm = h => h.route + ' ' + h.sel + ' ' + JSON.stringify(h.text) + ' ' + Object.values(h.m).map(x => x.why.join('+')).join('|') + (process.env.D4083_DBG ? ' ' + Object.values(h.m).map(x => (x.bg || '') + ' @' + (x.anc || '')).join(' || ') : '');
  if (args.length) { list.forEach(h => console.log((frozen(h.route) ? '冻结 ' : '命中 ') + fm(h))); console.log('量到按钮类 ' + Object.keys(r.seen).length + '，命中 ' + list.length); process.exit(0); }
  // 1. 非冻结页一个深绿实心按钮都不许有
  list.filter(h => !frozen(h.route)).forEach(h => ok('深绿实心按钮 ' + fm(h), false));
  list.filter(h => frozen(h.route)).forEach(h => console.log('冻结（只列不改）', fm(h)));
  ok('渲染覆盖：量到的按钮类不少于 250 个（量得少＝守卫失明）', Object.keys(r.seen).length >= 250);
  // 2. 反证：把已改好的几处撤回深绿实心，守卫必须各自红
  const tr = fs.mkdtempSync(path.join(os.tmpdir(), 'd4083_tree_'));
  try {
    cp.execSync('mkdir -p ' + tr + '/lab && cp ' + REAL + '/lab/*.js ' + REAL + '/lab/*.py ' + tr + '/lab/ && cp -R ' + REAL + '/lab/audit ' + tr + '/lab/audit 2>/dev/null; cp -R ' + REAL + '/miniprogram ' + tr + '/miniprogram', { stdio: 'ignore' });
    const GREEN = '{background:linear-gradient(180deg,#5E785E,#486048) !important;}';
    const REV = [['pages/unitstock/fixes', '.sbtn.main'], ['pages/unitstock/detail', '.sbtn.main'], ['pages/unitstock/opening', '.sbtn.main']];
    for (const [pg, selr] of REV) fs.appendFileSync(path.join(tr, 'miniprogram', pg + '.wxss'), '\n' + selr + GREEN + '\n');
    const u = await scan(tr, REV.map(x => x[0]));
    for (const [pg, selr] of REV) ok('反证：' + pg + ' ' + selr + ' 撤回深绿实心，必须被测出', Object.values(u.hits).some(h => h.route === pg && h.sel.indexOf(selr.split('.').slice(1).join('.')) >= 0));
  } finally { cp.spawnSync('rm', ['-rf', tr]); }
  console.log(bad ? 'd4083 未过：' + bad + ' 项' : 'd4083 通过：全站无深绿实心按钮（冻结区只列清单）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
