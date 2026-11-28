// -*- coding: utf-8 -*-
// d7342 · 问1009 审批页签页壳化（审核裁定选 A）三条反证 ＋ 壳只许是壳
//   基线（问1081-38 重钉）：原基线＝壳化前页签页（stash 20532e21a）；其后 a02ae22d4（问1004-69 今日卡）、cc856dd96（问1081-26 分隔符）改了模板与逻辑，
//   元素数 113→115、逻辑本体不再与旧 index.js 逐字相同，旧基线按定义已失效。现改钉 cc856dd96：把该提交的 components/pg-approve 模板与样式、pages/planapprove/logic.js
//   当作「壳化后改前」整页（逻辑包回 Page({...}) 形态），再与现行「壳＋组件」逐元素比；该基线之后任何一处模板／样式／逻辑变动都会使本演练转红，须有意识重钉。
//   ① 渲染等价：改前页 vs 壳化后（页签壳 → pg-approve 组件），320／375 两种宽度 × 待审批／已处理／空／带扣减来源块四种状态，
//      逐元素盒模型（左、上、宽、高）差 ≤2，元素个数与文字一致；
//   ② 审批动作真调：approve／openFullDoc 在「改前页」与「壳化后 pagecomp 组件」里各跑一遍，PA.approve 入参、wx.navigateTo 结果逐字一致；
//      且逻辑本体与改前页 index.js 除包装行外逐字相同；
//   ③ 壳的转发拿掉就红：slothost 不转发 show／query、壳不挂 pg-approve、壳模板去掉 <pg-approve> 都判红；
//   ④ 壳只许是壳：页里再写一份逻辑、再放一份样式、模板多长出业务节点 → lab/pgmod.py check_shell 红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), Module = require('module');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const STASH = 'cc856dd962ef6694d2db6d5da72d096ef905e713';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let N = 0, F = 0;
const ok = (c, m) => { N++; if (c) console.log('  ✓ ' + m); else { F++; console.log('  ✗ ' + m); } };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const gitShow = f => cp.execFileSync('git', ['show', STASH + ':' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

// 基线三件（stash 在，才能比；不在就红，不当通过）
let B = null;
try {
  const lg = gitShow('miniprogram/pages/planapprove/logic.js');
  // logic.js 的 `module.exports = function () { return {…}; };` 包回页面形态 `Page({…});`，本体逐字不动
  if (!/module\.exports = function \(\) \{ return \{/.test(lg) || !/\}; \};\s*$/.test(lg)) throw new Error('logic 包装形态变了');
  B = { js: lg.replace('module.exports = function () { return {', 'Page({').replace(/\}; \};\s*$/, '});'), wxml: gitShow('miniprogram/components/pg-approve/index.wxml'), wxss: gitShow('miniprogram/components/pg-approve/index.wxss') };
  // 问1184-03：utils/nomoney.js 已删（按单位去钱死代码，开关恒假）。改前页是历史提交，其 NMY 三处（require、noQuoteN 里 NMY.on()、onLoad 里 NMY.attach）按 ad0efa6c0 的同样删法对基线做等价变换，其余逐字不动
  const NMY_A = "const NMY = require('../../utils/nomoney.js');\n", NMY_B = "function noQuoteN(rows) { return NMY.on() ? 0 : PLPL_.noQuoteN(rows); }   // 问199-己5：集采分公司不涉价，缺单价不算「待补」，不挡批准", NMY_C = "    NMY.attach(this);   // 问199-己5：集采分公司整块不渲染资金\n";
  if (B.js.indexOf(NMY_A) < 0 || B.js.indexOf(NMY_B) < 0 || B.js.indexOf(NMY_C) < 0) throw new Error('基线 NMY 三处没找到');
  B.js = B.js.replace(NMY_A, '').replace(NMY_B, 'function noQuoteN(rows) { return PLPL_.noQuoteN(rows); }').replace(NMY_C, '');
} catch (e) {}
console.log('\n【d7342】问1009 审批页壳化三条反证');
ok(!!B, '基线（壳化前页签页）取得');
if (!B) { console.log('\n✗ d7342 缺基线'); process.exit(1); }

// ───────── ① 渲染等价 ─────────
function mkRoot(tmpRoot) {   // 「改前」根：除 pages/planapprove 换成基线，其余全部符号链接到本仓
  const r = path.join(tmpRoot, 'before'); fs.mkdirSync(path.join(r, 'pages'), { recursive: true });
  fs.readdirSync(MP).forEach(n => { if (n !== 'pages') fs.symlinkSync(path.join(MP, n), path.join(r, n)); });
  fs.readdirSync(path.join(MP, 'pages')).forEach(n => { if (n !== 'planapprove') fs.symlinkSync(path.join(MP, 'pages', n), path.join(r, 'pages', n)); });
  const d = path.join(r, 'pages/planapprove'); fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'index.wxml'), B.wxml); fs.writeFileSync(path.join(d, 'index.wxss'), B.wxss);
  return r;
}
const base = { gx: 0, gy: 0, loading: false, ready: true, error: '', canUse: true, canWrite: true, on: true, lite: false };
const plan = (extra) => Object.assign({ _id: 'p1', schemeCode: 'SJJH-202610-001', customerName: '测试甲建设有限公司', w: '128.500', amt: '1,234,567.89', credit: false, abnK: '', t: '10-28 09:30', byName: '李杰',
  mgr: { u: '集采', n: '王明' }, pl: { has: true, grossText: '12,345.67', rateNum: '3.450', fifo: true, neg: false }, specs: [], rows: [], done: '', canReview: true, canPass: true }, extra || {});
const FX = { n: 0, g: [{ s: 'Φ16', m: '30.000', y: '1,234.56', a: [{ code: 'RK-20261001-001', d: '10-01', u: '3,456.00', m: '30.000', y: '1,234.56' }] }], m: '30.000', y: '1,234.56' };
const tc = [{ label: '需用计划', n: 12, amt: '1234.567' }, { label: '单据申请', n: 3 }, { label: '注册申请', n: 5, bad: true }, { label: '亏损待放行', n: 1, bad: true }];
const mk = (o) => Object.assign({}, base, { seg: 'todo', todayOk: true, topCells: tc, greet: '早上好', todayRow: { title: '3 张超时', sub: '等审批超 24 小时', tag: '去看' },
  segs: [{ k: 'todo', t: '待我办', n: '12' }, { k: 'done', t: '已处理', n: '' }], withdraws: [], aip: [], ldr: [], list: [], done: [], doneOpen: true }, o);
const STATES = {
  待审批: mk({ list: [plan()] }),
  已处理: mk({ seg: 'done', done: [{ _id: 'd1', dot: 'dg', customerName: '测试甲建设有限公司', w: '128.500', schemeCode: 'SJJH-202610-001', who: '李杰', at: '10-28 09:30', ct: '已批准', bad: false, amtW: '123.457', grossT: '12,345.67', grossNeg: false }] }),
  空: mk({ list: [] }),
  带扣减来源块: mk({ list: [plan({ fx: FX })] })
};

function renderGeo(root, noShell, width, data, tmp, tag) {
  const cfgP = path.join(tmp, tag + '-cfg.js'), html = path.join(tmp, tag + '.html');
  fs.writeFileSync(cfgP, 'module.exports=' + JSON.stringify({ title: 'pf', rows: [['', '', 'r', [['planapprove', '']]]], r: { planapprove: { nav: 'x', data } } }));
  cp.execFileSync('node', [path.join(ROOT, 'docs/ui-preview/rt/render2.js'), html, cfgP], { env: Object.assign({}, process.env, { MP_ROOT: root, RT_NO_SHELL: noShell ? '1' : '' }), stdio: 'pipe', timeout: 120000 });
  const probe = `<style>.x-phone{width:${width}px!important}</style><script>(function(){var ph=document.querySelector('.x-phone'),out=[];
 ph.querySelectorAll('*').forEach(function(e){var r=e.getBoundingClientRect(),c=(e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className;out.push([e.tagName,String(c).slice(0,60),Math.round(r.left*10)/10,Math.round(r.top*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10,(e.children.length?'':e.textContent.trim().slice(0,30))])});
 var o=document.createElement('pre');o.id='geo';o.textContent=JSON.stringify(out);document.body.appendChild(o);})();</script>`;
  const pf = path.join(tmp, tag + '-p.html'); fs.writeFileSync(pf, fs.readFileSync(html, 'utf8').replace('</body>', probe + '</body>'));
  let dom = '';
  for (let k = 0; k < 3 && !dom; k++) { try { dom = cp.execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'u' + tag + k), '--virtual-time-budget=3000', '--dump-dom', 'file://' + pf], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 28 }); } catch (e) {} }
  const m = /<pre id="geo">([^<]*)<\/pre>/.exec(dom || '');
  if (!m) return null;
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}
function diffGeo(a, b) {
  if (!a || !b) return '量不到';
  if (a.length !== b.length) return '元素个数 ' + a.length + '≠' + b.length;
  let worst = 0, at = '';
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] !== b[i][0] || a[i][6] !== b[i][6]) return '第' + i + '个元素标签或文字不同：' + a[i][0] + '「' + a[i][6] + '」vs' + b[i][0] + '「' + b[i][6] + '」';
    for (let k = 2; k <= 5; k++) { const d = Math.abs(a[i][k] - b[i][k]); if (d > worst) { worst = d; at = a[i][0] + '.' + a[i][1] + ' ' + a[i][6]; } }
  }
  return worst <= 2 ? '' : '最大差 ' + worst + 'px @ ' + at;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd7342-'));
try {
  const before = mkRoot(tmp);
  let nGeo = 0;
  for (const w of [320, 375]) for (const s of Object.keys(STATES)) {
    const a = renderGeo(before, true, w, STATES[s], tmp, 'b' + w + s), b = renderGeo(MP, false, w, STATES[s], tmp, 'a' + w + s);
    const d = diffGeo(a, b);
    if (a && !d) nGeo += a.length;
    ok(!d, '① ' + w + 'px「' + s + '」改前=壳化后（' + (a ? a.length : 0) + ' 个元素，盒模型差 ≤2）' + (d ? '：' + d : ''));
  }
  // 带扣减块的帧里必须真有扣减来源块（不是两边一起空）
  const fxA = renderGeo(MP, false, 375, STATES.带扣减来源块, tmp, 'fxA');
  ok(!!fxA && fxA.some(e => /fxn/.test(e[1]) && /30\.000/.test(e[6])), '① 扣减来源块在壳化后的帧里真画出来（有 .fxn「30.000」）');
  ok(nGeo > 400, '① 比较的元素总数 ' + nGeo + '（不是空帧）');
  // 反证：往壳化后的帧注入一处 6px 位移，比较必须判红
  if (fxA) { const bad = fxA.map(e => e.slice()); bad[20][2] += 6; ok(diffGeo(fxA, bad) !== '', '① 反证：任一元素位移 6px 判红'); const bad2 = fxA.map(e => e.slice()); bad2[30][6] = '改'; if (fxA[30][6] !== '改') ok(diffGeo(fxA, bad2) !== '', '① 反证：文字被改判红'); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

// ───────── ② 审批动作真调 ─────────
function load(src, fname) {
  const filename = path.join(MP, 'pages/planapprove', fname), m = new Module(filename, module);
  m.filename = filename; m.paths = Module._nodeModulePaths(path.dirname(filename));
  m._compile(src, filename); return m.exports;
}
function harness(kind) {
  const calls = { pa: [], nav: [] };
  global.wx = new Proxy({
    getStorageSync: () => '', setStorageSync() {}, getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20, screenWidth: 375, windowHeight: 700, pixelRatio: 2 }),
    getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 20 }), getMenuButtonBoundingClientRect: () => ({ top: 26, height: 32, left: 280, right: 368, bottom: 58, width: 88 }),
    cloud: { callFunction: () => Promise.resolve({ result: {} }) }, stopPullDownRefresh() {}, nextTick: f => f && f(),
    navigateTo: o => { calls.nav.push(o.url); if (o.success) o.success(); }
  }, { get: (t, k) => k in t ? t[k] : () => {} });
  global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => [{ route: 'pages/planapprove/index' }];
  let page = null, comp = null; global.Page = o => { page = o; }; global.Component = o => { comp = o; };
  const PAp = path.join(MP, 'utils/planActs.js'); delete require.cache[PAp];
  const real = require(PAp);
  const stub = Object.assign({}, real, { approve: function (p, host, opts) { calls.pa.push(JSON.stringify({ id: p._id, opts, hostType: typeof host })); } });
  require.cache[PAp].exports = stub;
  Object.keys(require.cache).forEach(k => { if (k.indexOf(MP + '/pages/planapprove/') === 0 || k.indexOf('pagecomp') >= 0) delete require.cache[k]; });
  let methods;
  if (kind === 'before') { load(B.js, '_before.js'); methods = page; }
  else { const pagecomp = require(path.join(MP, 'utils/pagecomp.js')); const logic = require(path.join(MP, 'pages/planapprove/logic.js')); Component(pagecomp(logic(), '/pages/planapprove/index')); methods = Object.assign({}, comp.methods); }
  const p = plan({ rows: [{ cat: '螺纹钢', spec: 'Φ16', weight: 30, quotePrice: 3600 }, { cat: '盘螺', spec: '盘螺Φ8', weight: 10 }] });
  const self = Object.assign({}, methods, { data: { list: [p], todayCells: [], noMoney: false }, setData(o) { Object.assign(this.data, o); }, route: 'pages/planapprove/index', _alive: true });
  const ev = { currentTarget: { dataset: { p: 0, id: 'p1', act: 'approve' } } };
  try { self.approve(ev); } catch (e) { calls.err = 'approve:' + e.message; }
  try { self.openFullDoc({ currentTarget: { dataset: { id: 'p1', act: 'approve' } } }); } catch (e) { calls.err2 = 'openFullDoc:' + e.message; }
  try { self.openFullDoc({ currentTarget: { dataset: { id: 'p1', act: 'reject' } } }); } catch (e) { calls.err3 = 'openFullDoc:' + e.message; }
  return calls;
}
const cb = harness('before'), ca = harness('after');
ok(cb.pa.length === 1 && !cb.err, '② 改前页：approve 真调到 PA.approve 一次（' + (cb.err || '无异常') + '）');
ok(ca.pa.length === 1 && !ca.err, '② 壳化后组件：approve 真调到 PA.approve 一次（' + (ca.err || '无异常') + '）');
ok(JSON.stringify(cb.pa) === JSON.stringify(ca.pa), '② PA.approve 入参改前＝壳化后（逐字）');
ok(cb.pa[0] && /"cat":"螺纹钢"/.test(cb.pa[0]) && /"quotePrice":3600/.test(cb.pa[0]) && /"spec":"Φ16"/.test(cb.pa[0]) && /"spec":"Φ8"/.test(cb.pa[0]), '② 入参里行数据（规格去品类、报价带回）真在');
ok(cb.nav.length >= 2 && JSON.stringify(cb.nav) === JSON.stringify(ca.nav), '② 通过／驳回进详情的跳转 url 改前＝壳化后（' + ca.nav.join(' | ') + '）');
ok(/act=approve/.test(ca.nav.join(' ')) && /act=reject/.test(ca.nav.join(' ')), '② 两条 url 分别带 act=approve／act=reject');
const logic = rd('miniprogram/pages/planapprove/logic.js');
const body = (s, cut) => (cut ? s.replace(/^\/\/[^\n]*\n/, '') : s).replace(/Page\(\{/, 'X{').replace('module.exports = function () { return {', 'X{').replace(/\}\);\s*$/, '}').replace(/\}; \};\s*$/, '}').trim();
// 2026-11-16 问1104-33 重钉：基线（STASH）之后 logic.js 只多过一处用户令的改动——问1015／问1018 审批卡按单位分组（8feff4a98，替换 `const list = sp.list;` 一行）。
//   现行判据：下面这一整块须逐字在（块内再动一个字就判红），把它还原成基线那一行后，逻辑本体仍须与基线逐字相同，即壳化之外没有任何别的改动。
const GRP = "      // 问1015／问1018 审批卡：公司领导、运维看多家时按单位分组，组头写单位名（不合计）；卡上不再重复写单位，每张卡各写自己的业务经理\n      const BU = require('../../utils/bookunits.js'), N0 = BU.outUnit('').name, N1 = BU.outUnit(BU.HQ).name, N2 = BU.outUnit(BU.CS).name;   // 单位名取自 bookunits，不手写\n      const UN = function (u) { u = String(u || ''); return /总部|本部/.test(u) ? N1 : (/集采/.test(u) ? N2 : (/贸易/.test(u) ? N0 : u)); };\n      const RK = { [N0]: 0, [N1]: 1, [N2]: 2 };\n      const rk = function (x) { const n = UN(x.unitTag); return n in RK ? RK[n] : 3; };\n      const byUnit = function (arr) { return arr.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return (rk(a.x) - rk(b.x)) || (a.i - b.i); }).map(function (o) { return o.x; }); };\n      const lAbn = byUnit(sp.list.slice(0, sp.abnN)), lNorm = byUnit(sp.list.slice(sp.abnN));\n      const list = lAbn.concat(lNorm).map(function (x, i, a) {\n        const n = x.unitTag ? UN(x.unitTag) : '';\n        const prev = i > 0 && i !== sp.abnN ? (a[i - 1].unitTag ? UN(a[i - 1].unitTag) : '') : null;\n        return Object.assign({}, x, { grpHead: n && n !== prev ? n : '', grpTone: n in RK ? ['a', 'b', 'c'][RK[n]] : 'a' });\n      });\n";
// 2026-11-17 问1112（补落问873）：sugAct 改为三按钮都有结果、新增 sugDone，是第二处用户令改动；同样整块逐字在，还原成基线那一行后本体仍须逐字相同。
const SUG873 = "  // 问873：卡上三个按钮都要有看得见的结果——done／plans（看已处理、看计划单）＝切到「已完成」并展开、滚到列表（本页已处理的都是计划单）；out（看出库）＝去那张计划的详情（带出库进度），老服务端没回单号就退回「已完成」列表；pe＝上周报告\n  sugAct(e) {\n    const d = (e && e.detail) || {}, a = d.act;\n    if (a === 'done' || a === 'plans') this.sugDone();\n    else if (a === 'out') { if (d.planId) go('navigateTo', '/pages/detail/index?plan=' + d.planId + '&from=planapprove', { what: '单据详情', hard: true }); else this.sugDone(); }\n    else if (a === 'report') go('navigateTo', '/pages/report/index?kind=' + (d.kind === 'lastWeek' ? 'lastWeek' : 'week'), { what: '经营报告' });\n    else if (a === 'pe') go('navigateTo', '/pages/report/index?kind=lastWeek', { what: '经营报告' });\n  },\n  sugDone() {\n    this.setData({ seg: 'done', doneOpen: true }, () => {\n      const q = this.createSelectorQuery ? this.createSelectorQuery() : wx.createSelectorQuery();   // 壳化后列表在组件里，选择器要用组件自己的查询才进得去\n      q.select(this.data.done.length ? '.dn' : '.seg5-wrap').boundingClientRect();\n      q.selectViewport().scrollOffset();\n      q.exec(r => {\n        const b = r && r[0], v = r && r[1]; if (!b || !v) return;\n        const top = Math.max(0, Math.round(b.top + (v.scrollTop || 0) - (this.data.navH || 64) - (this.data.segH || 48) - 8));\n        wx.pageScrollTo({ scrollTop: top, duration: 300 });\n      });\n    });\n  },\n";
const SUG_OLD = "  sugAct(e) { const a = e && e.detail && e.detail.act; if (a === 'done') this.setData({ seg: 'done' }); else if (a === 'pe') go('navigateTo', '/pages/report/index?kind=lastWeek', { what: '经营报告' }); },   // 问838：卡上「看已处理」；「看计划单」就在本页，不动\n";
const logicBase = (logic.includes(GRP) && logic.includes(SUG873)) ? logic.replace(GRP, '      const list = sp.list;\n').replace(SUG873, SUG_OLD) : null;
ok(logicBase !== null && body(logicBase, 1) === body(B.js, 1), '② 逻辑本体与改前页 index.js 除新加首行注释、包装与问1015 分组块外逐字相同');
ok(logicBase !== null && body(logicBase.replace(/  approve\(e\) \{/, '  approveX(e) {'), 1) !== body(B.js, 1), '② 反证：改一个方法名，本体比对判红');
ok(logic.includes(GRP) && !(logic.replace('grpHead: n && n !== prev ? n', 'grpHead: n').includes(GRP)), '② 反证：动分组块里一个字，块比对判红');
ok(logic.includes(SUG873) && !logic.replace("d.planId) go(", "d.planId) go2(").includes(SUG873), '② 反证：动问873块里一个字，块比对判红');

// ───────── ③ 壳的转发拿掉就红 ─────────
const sh = rd('miniprogram/pages/planapprove/index.js'), shw = rd('miniprogram/pages/planapprove/index.wxml'), host = rd('miniprogram/utils/slothost.js');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
function shellOk(js, wxml, hostJs) {
  const bad = [];
  if (!/slothost\(\{\}, '\/pages\/planapprove\/index', \{ '\/pages\/planapprove\/index': 'approve' \}\)/.test(strip(js))) bad.push('壳 js 没用 slothost 把本页挂到 approve 模块');
  if (!/<pg-approve id="mod" wx:if="\{\{modKey === 'approve'\}\}"\s*\/>/.test(wxml)) bad.push('壳模板没挂 <pg-approve id="mod">');
  const h = strip(hostJs);
  ['show', 'hide', 'unload', 'pullDown', 'reachBottom', 'pageScroll', 'canLeave', 'query'].forEach(k => { if (!new RegExp("\\b" + k + "\\b").test(h)) bad.push('slothost 没转发 ' + k); });
  return bad;
}
ok(shellOk(sh, shw, host).length === 0, '③ 现状：壳 js、壳模板、slothost 转发全在');
ok(shellOk(sh.replace("'/pages/planapprove/index': 'approve'", "'/pages/planapprove/index': 'x'"), shw, host).length > 0, '③ 反证：壳不再映射到 approve 模块 → 红');
ok(shellOk(sh, shw.replace('<pg-approve id="mod" wx:if="{{modKey === \'approve\'}}" />', ''), host).length > 0, '③ 反证：壳模板去掉 <pg-approve> → 红');
ok(shellOk(sh, shw, host.replace(/\bpullDown\b/g, 'pd0')).length > 0, '③ 反证：slothost 不再转发 pullDown → 红');
ok(shellOk(sh, shw, host.replace(/\bshow\b/g, 'sh0')).length > 0, '③ 反证：slothost 不再转发 show → 红');
// 真行为：拿掉转发后，页面 onShow 到不了模块
(function () {
  function run(hostSrc) {
    const calls = []; const fn = path.join(MP, 'utils/slothost_t.js'), m = new Module(fn, module); m.filename = fn; m.paths = Module._nodeModulePaths(path.dirname(fn));
    global.wx = new Proxy({ getStorageSync: () => '', setStorageSync() {} }, { get: (t, k) => k in t ? t[k] : () => {} }); global.getApp = () => ({ globalData: {} });
    let pg = null; global.Page = o => { pg = o; };
    try { m._compile(hostSrc, fn); const slot = m.exports; const cfg = slot({}, '/pages/planapprove/index', { '/pages/planapprove/index': 'approve' });
      const self = Object.assign({}, cfg, { data: Object.assign({}, cfg.data, { modKey: 'approve' }), setData(o) { Object.assign(this.data, o); }, selectComponent: () => ({ show() { calls.push('show'); }, query() { calls.push('query'); }, hide() {}, unload() {}, pullDown() { calls.push('pullDown'); } }) });
      if (self.onLoad) self.onLoad({}); if (self.onShow) self.onShow(); if (self.onPullDownRefresh) self.onPullDownRefresh();
    } catch (e) { calls.push('ERR ' + e.message.slice(0, 40)); }
    return calls;
  }
  const c0 = run(host);
  ok(c0.indexOf('show') >= 0 || c0.indexOf('query') >= 0, '③ 真行为：壳页 onLoad／onShow 能转到模块（' + c0.join(',') + '）');
  const c1 = run(host.replace(/\bm{1,2}\.query\(this\._q\);/g, '0;').replace(/\bm{1,2}\.show\(\);/g, '0;'));
  ok(c1.indexOf('show') < 0 && c1.indexOf('query') < 0 && !c1.some(x => /^ERR/.test(x)), '③ 反证：拿掉 show／query 转发 → 模块收不到（' + c1.join(',') + '）');
})();

// ───────── ④ 壳只许是壳 ─────────
const SRC = { sh, shw };
const pg = cp.spawnSync('python3', ['-c', `
import sys, io
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'lab'))})
import pgmod
print('\\n'.join(pgmod.check_shell()))
`], { encoding: 'utf8', cwd: MP });
ok(pg.status === 0 && pg.stdout.trim() === '', '④ 现状：check_shell 无问题' + (pg.stdout.trim() ? '：' + pg.stdout.trim().slice(0, 120) : ''));
const T = (name, edit) => {   // 在临时仓副本里改一处，check_shell 必须红
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'd7342s-'));
  try {
    cp.spawnSync('mkdir', ['-p', t + '/lab', t + '/miniprogram/pages/planapprove', t + '/miniprogram/components/pg-approve']);
    fs.copyFileSync(path.join(ROOT, 'lab/pgmod.py'), t + '/lab/pgmod.py');
    ['pages/planapprove/index.js', 'pages/planapprove/index.wxml', 'pages/planapprove/index.json', 'pages/planapprove/logic.js', 'components/pg-approve/index.js', 'components/pg-approve/index.wxml', 'components/pg-approve/index.wxss', 'components/pg-approve/index.json'].forEach(f => { if (fs.existsSync(path.join(MP, f))) fs.copyFileSync(path.join(MP, f), t + '/miniprogram/' + f); });
    edit(t + '/miniprogram');
    const r = cp.spawnSync('python3', ['-c', 'import pgmod;print("\\n".join(pgmod.check_shell()))'], { encoding: 'utf8', cwd: t + '/lab' });
    return r.stdout.trim();
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
};
const ap = (f, s) => fs.appendFileSync(f, s);
ok(T('页里再写一份逻辑', d => ap(d + '/pages/planapprove/index.js', "\nPage({ data: {}, approve() {} });\n")) !== '', '④ 反证：壳 js 里再写一份页面逻辑 → check_shell 红');
ok(T('页里再放一份样式', d => fs.writeFileSync(d + '/pages/planapprove/index.wxss', '.x{color:red}')) !== '', '④ 反证：壳旁边再放一份 index.wxss → check_shell 红');
ok(T('壳模板多长业务节点', d => ap(d + '/pages/planapprove/index.wxml', '<view class="card">多余</view>\n')) !== '', '④ 反证：壳模板多长出业务节点 → check_shell 红');
ok(T('壳去掉 pg-approve', d => fs.writeFileSync(d + '/pages/planapprove/index.wxml', '<custom-tab-bar id="tabbar" />\n')) !== '', '④ 反证：壳模板不挂 pg-approve → check_shell 红');

console.log('\n共 ' + N + ' 项，通过 ' + (N - F) + '，失败 ' + F);
console.log(F ? '✗ d7342 有 ' + F + ' 处不对' : '✅ d7342 全过');
process.exit(F ? 1 : 0);
