// -*- coding: utf-8 -*-
// d3624 · 问088 L363 核图补：「我的数」叠卡改为卡与卡留间距、不相交（几何度量）
// 起因：核图见待开票、待批计划、预付额度三张卡上下互压；改前同夹具也压（.sc + .sc 负边距 -32rpx 是旧叠卡做法），照定稿图改为留 16rpx 间距
// 2026-10-29 问164（规格第二节「我的数」）：叠卡 .stk/.sc 每条一张卡 → 一块分组列表，行与行靠行间线分隔（.sc 下边 1rpx 线），.sc + .sc 间距规则随卡一起删除。
//   判据换成：没有任何负边距把下一行压到上一行；每行最小高 88rpx（.sch 热区）；真渲染三行上下相接不相交（间距 ≥0，不再要求 ≥16——行不再是卡，间隔由行线承担）；反证仍是改回 .sc + .sc{margin-top:-32rpx} 必须相交变红。
// 旧：// 375pt（750 画布）、320pt（640 画布）两宽，量真渲染的卡矩形，相邻卡下一张的上沿必须在上一张的下沿之下；另断言样式间距取 8 的倍数
// 旧：global.Page = () => {}; global.wx = {}; global.getApp = () => ({});
// 旧：const path = require('path'), fs = require('fs'), cp = require('child_process');
// 旧：const { pageHtml } = require('./e5b_expand');
// 旧：const AT = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aitoday.js'));
// 旧：const aiText = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aiText.js'));
// 旧：const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
// 旧：const cut = (from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
// 旧：const shape = new Function('aiText', cut('function fmtCell') + cut('function shapeSell') + cut('function mkWk') + cut('function shapePc') + cut('function shape(d)') + '; return shape;')(aiText);
// 旧：const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
// 旧：const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
// 旧：  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
// 旧：const zOf = new Function(js.slice(js.indexOf('const zOf = blocks'), js.indexOf('\n};', js.indexOf('const zOf = blocks')) + 3) + '; return zOf;')();   // 用页面真 zOf
// 旧：const QUICKS = [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }];
// 旧：const { launch } = require('./cdp_lib');
// 旧：const WX = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.wxss'), 'utf8');
// 旧：let bad = 0, n = 0;
// 旧：const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 旧：const mcs = [{ key: 'unbilled', title: '待开票', color: 'sea', main: { v: '5', u: '张' }, cells: [] }, { key: 'plans', title: '待批计划', color: 'amb', main: { v: '3', u: '单' }, cells: [] }, { key: 'credit', title: '预付额度', color: 'cel', lock: ['领导', '运维'], cells: [] }];
// 旧：const data = Object.assign(base('sales'), { seg: 'mine', mv: { cards: mcs, big: { label: '今天要办', v: '8' } }, mcs, quicks: QUICKS });
// 旧：const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'd3624-'));
// 旧：const measure = async (css, w) => {
// 旧：  const html = pageHtml('pages/aiask/index', data, false, { tpl: true }).replace(/<\/style>/, css + '\n</style>').replace(/(-?[\d.]+)rpx/g, '$1px');
// 旧：  const f = path.join(tmp, 'p' + w + '.html'); fs.writeFileSync(f, html);
// 旧：  const b = await launch();
// 旧：  try { const pg = await b.page(w, 1400); await pg.load(f); const r = JSON.parse(await pg.eval('JSON.stringify(Array.prototype.map.call(document.querySelectorAll(".stk .sc"),function(e){var r=e.getBoundingClientRect();return [r.top,r.bottom]}))')); await pg.close(); return r; } finally { await b.close(); }
// 旧：};
// 旧：const gaps = r => r.slice(1).map((x, i) => x[0] - r[i][1]);
// 旧：(async () => {
// 旧：  console.log('\n【d3624】L363 核图补：我的数叠卡不相交');
// 旧：  ok(!/\.sc \+ \.sc\{/.test(WX), '样式：旧 .sc + .sc 叠卡间距规则已随卡删除');
// 旧：  ok(!/\.sc[^{]*\{[^}]*margin-top:\s*-/.test(WX) && !/\.stk[^{]*\{[^}]*(?:margin|gap)[^;}]*-\d/.test(WX), '样式：没有负边距把下一行压到上一行');
// 旧：  ok(/\.sc\{[^}]*border-bottom:0\.5px solid var\(--line\)/.test(WX) && !/\.sc\{[^}]*border-bottom:1rpx/.test(WX) && /\.sch\{[^}]*min-height:88rpx/.test(WX) && /\.stk\{[^}]*flex-direction:column/.test(WX), '样式：行下 0.5px 行线分隔（问469 线改 0.5px）、行头最小高 88、竖向排');
// 旧：  const css = '';
// 旧：  for (const w of [750, 640]) {
// 旧：    const r = await measure(css, w), g = gaps(r);
// 旧：    ok(r.length === 3 && g.length === 2 && g.every(x => x >= -0.5) && r.every(x => x[1] - x[0] >= 88 - 0.5), w + ' 宽：三行两处间距 ' + g.map(x => x.toFixed(1)).join('、') + ' 均 ≥0 不相交，每行高 ≥88');
// 旧：  }
// 旧：  console.log('\n── 撤修反证 ──');
// 旧：  const rev = '.sc + .sc{ margin-top:-32rpx; }';
// 旧：  for (const w of [750, 640]) { const r = await measure(rev, w), g = gaps(r); ok(g.some(x => x < 0), '反证 ' + w + ' 宽：改回负边距 → 间距 ' + g.map(x => x.toFixed(1)).join('、') + '，相交变红'); }
// 旧：  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
// 旧：  console.log(bad ? ('\n❌ d3624 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d3624 全部通过（共 ' + n + ' 条）'));
// 旧：  process.exit(bad ? 1 : 0);
// 旧：})().catch(e => { console.error(e); process.exit(2); });
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；aiask 页面已无 .stk／.sc 片段可渲染，原真渲染几何度量（750／640 两宽）无物可量，旧判据整段原文留作注释（下面每行前缀「// 旧：」），
//   新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则（含旧负边距 .sc + .sc）加回即红；不再渲染，故不会因找不到元素而崩溃当绿。
const fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const WX = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.wxss'), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const dead = (s, re) => !new RegExp(re + '(?![\\w-])[^{}]*\\{').test(strip(s));
console.log('\n【d3624】L363：「我的数」叠卡类在 aiask wxss 里不得存在');
const CK = [
  ['.stk（含 .page.v8 .mnv .stk、.aiwrap.lite .stk）', '\\.stk', '\n.page.v8 .mnv .stk{ margin-top:32rpx; display:flex; flex-direction:column; }'],
  ['.sc／.sc-*（含旧叠卡负边距 .sc + .sc）', '\\.(sc|sc-sand|sc-sage|sc-lilac|sc-sky|sc-rose|sc-cel)', '\n.sc + .sc{ margin-top:-32rpx; }'],
  ['.sch（行头热区 88）', '\\.sch', '\n.sch{ display:flex; min-height:88rpx; }'],
  ['.scd／.scm／.scg／.scc／.sck／.scv', '\\.(scd|scm|scg|scc|sck|scv)', '\n.scg{ display:flex; }'],
];
for (const [name, re, add] of CK) {
  ok(dead(WX, re), '样式：' + name + ' 不得存在');
  ok(!dead(WX + add, re), '反证：把 ' + name + ' 的死规则加回 → 变红');
}
console.log(bad ? ('\n❌ d3624 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d3624 全部通过（共 ' + n + ' 条）'));
process.exit(bad ? 1 : 0);
