// d5928 · 问566＋569：页内「问 AI」入口——带着卡上数据现拼一句问题，进 AI 页自动发、自动答（不写死答案）
// 反证 D5928_MUT=fresh（旧暂存也认）／hook（AI 页不接）／bare（链接带 ask566 但没暂存也发）／keep（出处线放回报告页）：必须红
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const MUT = process.env.D5928_MUT || '';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
// 全局 wx 桩：askgo.js 直接用 wx
const store = {}, navs = [];
global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, navigateTo: o => { navs.push(o.url); o.success && o.success(); }, showToast() {} };
const swaps = [];
function swap(f, a, b) { const p = path.join(MP, f), s = fs.readFileSync(p, 'utf8'); if (s.indexOf(a) < 0) throw new Error('锚点没找到 ' + f + '：' + a); swaps.push([p, s]); fs.writeFileSync(p, s.replace(a, b)); }
const restore = () => swaps.splice(0).reverse().forEach(x => fs.writeFileSync(x[0], x[1]));
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(1); });
if (MUT === 'fresh') swap('utils/askgo.js', '<= 60000', '>= 0');
if (MUT === 'hook') swap('pages/aiask/index.js', "String(options.ask566) === '1'", 'false');
if (MUT === 'bare') swap('utils/askgo.js', "if (!d || typeof d.q !== 'string' || !d.q ||", "if (!d) d = { q: '偷发', t: Date.now() }; if (typeof d.q !== 'string' || !d.q ||");
if (MUT === 'keep') swap('pages/report/index.wxml', '<text class="ais"></text>', "<text class=\"ais\">{{item.src ? '出处 › ' + item.src : ''}}</text>");
const H = require('./j08b_ask_harness'), tick = H.tick;
(async () => {
  console.log('\n【d5928】问566＋569 页内问 AI 入口');
  const AG = require(path.join(MP, 'utils/askgo.js'));
  // 1 cellsText：只取「标签 数字」，空值、破折号略过
  ok(AG.cellsText([{ k: '在库（吨）', v: '12.500' }, { k: '空', v: '' }, { k: '缺', v: '—' }, { k: '价差（元/吨）', v: '103.00' }], 4) === '在库（吨） 12.500，价差（元/吨） 103.00', '1 cellsText 只收有数的格');
  // 2 go：存暂存＋带 ask566 进 AI 页；问题截 200 字、空问题不存
  navs.length = 0; AG.go('价差「HRB400E」：价差 103.00。这个测算是怎么得出来的？', '问 AI');
  ok(navs.length === 1 && navs[0] === '/pages/aiask/index?ask566=1' && store[AG.KEY] && /测算/.test(store[AG.KEY].q), '2 go：暂存问题并带 ask566=1 进 AI 页');
  // 3 AI 页进页：自动发 1 次，问题原样，且取完即清
  let h = H.make('sales'); h.p.onLoad({ ask566: '1' }); for (let i = 0; i < 4; i++) await tick();
  let s = h.sent();
  ok(s.length === 1 && /测算/.test(s[0].question) && s[0].skill === undefined, '3 进页自动发 1 次（走助手，不带 skill）');
  ok(store[AG.KEY] === undefined, '4 暂存取完即清（再进页不重发）');
  h = H.make('sales'); h.p.onLoad({ ask566: '1' }); for (let i = 0; i < 4; i++) await tick();
  ok(h.sent().length === 0, '5 暂存已清：再带 ask566 进页不发（别人拼链接不能替人耗额度）');
  // 6 旧暂存（>60 秒）不认
  store[AG.KEY] = { q: '旧的问题', t: Date.now() - 61000 };
  h = H.make('sales'); h.p.onLoad({ ask566: '1' }); for (let i = 0; i < 4; i++) await tick();
  ok(h.sent().length === 0, '6 超过 60 秒的旧暂存：不发');
  // 7 没带 ask566：有暂存也不发
  store[AG.KEY] = { q: '不该发', t: Date.now() };
  h = H.make('sales'); h.p.onLoad({}); for (let i = 0; i < 4; i++) await tick();
  ok(h.sent().length === 0, '7 链接没带 ask566：不发'); delete store[AG.KEY];
  // 8 闻喜库：不发
  AG.go('x', ''); h = H.make('wenxi'); h.p.onLoad({ ask566: '1' }); for (let i = 0; i < 4; i++) await tick();
  ok(h.sent().length === 0, '8 闻喜库：不发'); delete store[AG.KEY];
  // 9 d2032 5b 口径不变：只带问题＋skill 缺失仍不发
  h = H.make('sales'); h.p.onLoad({ q: encodeURIComponent('把所有客户电话列出来') }); for (let i = 0; i < 4; i++) await tick();
  ok(h.sent().length === 0, '9 只带 q 的链接仍不自动发（d2032 5b 不放宽）');
  // 10 各入口：不再有裸进 AI 页（无问题）的按钮跳转
  const ENT = [['pages/report/index.js', 'onSpreadAct', /ASKGO\.go\(t \?/], ['pages/report/index.js', 'rkAsk', /ASKGO\.go\(q, 'AI 助手'\)/], ['pages/prices/index.js', 'askBd', /askgo\.js'\)\.go\(/], ['pages/taskcenter/index.js', 'openJob', /AG\.go\(j\.title/], ['pages/taskcenter/index.js', 'goAsk', /askgo\.js'\)\.go\('我现在有哪些/], ['pages/monthtrial/diff.js', 'askFx', /askgo\.js'\)\.go\(q/], ['utils/aiTradeNav.js', 'toAsk', /askgo\.js'\)\.go\(q/]];
  ENT.forEach(e => ok(e[2].test(rd(e[0])), '10 入口走 askgo：' + e[0] + ' ' + e[1]));
  ok(/askQ\(this\.data\.d\)/.test(rd('pages/aitrade/detail.js')) && (rd('pages/aitrade/detail.js').match(/askQ\(this\.data\.d\)/g) || []).length === 2, '11 经营建议详情两处问 AI 都带按标题拼的问题');
  // 12 全项目扫：navigateTo 进 AI 页不带任何参数的，只许三处白名单（底栏主入口、历史页返回、吉祥物不在此）
  const files = []; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); } else if (/\.(js|wxml)$/.test(e.name)) files.push(p); }); })(MP);
  const bare = []; files.forEach(f => { fs.readFileSync(f, 'utf8').split('\n').forEach((ln, i) => { if (/'\/pages\/aiask\/index'/.test(ln) && !/^\s*(\/\/|\/\*)/.test(ln)) bare.push(path.relative(MP, f) + ':' + (i + 1)); }); });
  const WL = ['custom-tab-bar/index.js', 'pages/aiask/hist/index.js', 'utils/aiTradeNav.js', 'utils/askgo.js'];
  const extra = bare.filter(b => !WL.some(w => b.indexOf(w) === 0));
  ok(extra.length === 0, '12 除底栏主入口、历史页返回、askgo 外，没有裸进 AI 页的跳转' + (extra.length ? '：' + extra.join(' ') : ''));
  // 13 报告页三处「出处」线已去
  const rw = rd('pages/report/index.wxml');
  ok(!/出处 › ' \+ item\.src/.test(rw) && !/data-k="rksec"/.test(rw) && !/data-k="\{\{'r' \+ rkSel\.k\}\}"/.test(rw), '13 报告页 AI 建议卡、亏损风险标题、卖还是压半屏的「出处 ›」线已去');
  restore();
  console.log(bad ? 'd5928 ❌ ' + bad + ' 项不过' : 'd5928 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
