// -*- coding: utf-8 -*-
// d7999u · 问1300-06：切账立马生效——账本版本、本机暂存清空、各页 onShow 比版本重取、搜索等页自清；撤一处必须变红。
const fs = require('fs'), path = require('path'), Module = require('module');
const U = p => path.join(__dirname, '../miniprogram/utils', p);
const T = p => fs.readFileSync(path.join(__dirname, '../miniprogram', p), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function load(file, over, cache) {
  const src = (over && over[file]) != null ? over[file] : fs.readFileSync(U(file), 'utf8');
  const m = new Module(U(file)); m.filename = U(file); m.paths = Module._nodeModulePaths(path.dirname(U(file)));
  const req = r => /^\.\//.test(r) ? (cache[r] || (cache[r] = load(r.slice(2), over, cache))) : require(r);
  const f = new Function('require', 'module', 'exports', 'wx', src);
  f(req, m, m.exports, global.wx); return m.exports;
}
function run(over) {
  const removed = []; global.wx = { removeStorageSync: k => removed.push(k) };
  const cache = {}; const CB = cache['./curbook.js'] = load('curbook.js', over, cache), BE = load('bookepoch.js', over, cache), LV = load('live.js', over, cache);
  CB.setAllow(['self', '集采分公司', '物资贸易总部']);
  const r = {};
  const loads = []; const pg = () => ({ load() { loads.push(1); } });
  const p1 = pg(); BE.onShow(p1, 'pages/list/index'); r.firstNoReload = loads.length === 0;
  LV.ok(p1); r.freshBefore = LV.fresh(p1);
  const e0 = CB.epoch(); CB.set('集采分公司'); r.bump = CB.epoch() === e0 + 1;
  r.wiped = ['recentParties', 'aiPlanDraft', 'todoLocate'].every(k => removed.indexOf(k) >= 0);
  r.staleNotFresh = LV.fresh(p1) === false;
  BE.onShow(p1, 'pages/list/index'); r.reloaded = loads.length === 1;
  BE.onShow(p1, 'pages/list/index'); r.once = loads.length === 1;
  const e1 = CB.epoch(); CB.set('集采分公司'); r.sameNoBump = CB.epoch() === e1;
  const hooked = { onBookSwitch() { this.hit = (this.hit || 0) + 1; }, load() { loads.push(2); } }; BE.onShow(hooked, 'pages/search/index'); CB.set('self'); BE.onShow(hooked, 'pages/search/index'); r.hookPreferred = hooked.hit === 1 && loads.indexOf(2) < 0;
  const lp = { options: { id: 'x' }, onLoad(o) { this.got = o; } }; BE.onShow(lp, 'pages/settle/index'); CB.set('集采分公司'); BE.onShow(lp, 'pages/settle/index'); r.onLoadFallback = !!(lp.got && lp.got.id === 'x');
  const w = pg(); BE.onShow(w, 'pages/wxtask/index'); CB.set('物资贸易总部'); const n = loads.length; BE.onShow(w, 'pages/wxtask/index'); r.wxtaskSkipped = loads.length === n;
  const s = pg(); BE.onShow(s, 'pages/stock/index'); CB.set('self'); BE.stamp(s); const m2 = loads.length; BE.onShow(s, 'pages/stock/index'); r.stampNoReload = loads.length === m2;
  return r;
}
const NAMES = { onLoadFallback: '没有 load／refresh／reload 的页换账后按进页参数重进（问1300-09）', firstNoReload: '首次进页不重取', freshBefore: '没换账时 15 秒内算刚读过', bump: '换账版本加一', wiped: '换账清本机暂存', staleNotFresh: '换账后 live.fresh 不再跳过', reloaded: '换账后再进页重取一次', once: '同版本不重复重取', sameNoBump: '选同一本账不加版本', hookPreferred: '页面自带 onBookSwitch 优先', wxtaskSkipped: '闻喜库页不挂', stampNoReload: '换账的那页自己盖章不再重取' };
console.log('\n【d7999u 问1300-06 切账立马生效】');
const base = run(); Object.keys(NAMES).forEach(k => ok(base[k] === true, NAMES[k]));
const stat = [
  ['app.js Page 外壳挂 bookepoch', /bookepoch\.js'\)\.onShow\(this, route\)/.test(T('app.js'))],
  ['bookbar 换账盖章', /bookepoch\.js'\)\.stamp\(/.test(T('components/bookbar/index.js'))],
  ['看板 pickBook 盖章', /CURBOOK\.set\(k\);[^\n]*\n\s*try \{ require\('\.\.\/\.\.\/utils\/bookepoch\.js'\)\.stamp\(this\)/.test(T('pages/stock/index.js'))],
  ['搜索页换账清词、结果、游标', /onBookSwitch\(\) \{[^}]*q: '', rows: \[\], cursor: ''/.test(T('pages/search/index.js'))],
  ['库存页换账重取', /onBookSwitch\(\) \{ this\.onBookChange\(\); \}/.test(T('pages/inventory/index.js'))],
];
stat.forEach(x => ok(x[1], x[0]));
const rd = f => fs.readFileSync(U(f), 'utf8');
const muts = [
  ['换账不加版本', { 'curbook.js': rd('curbook.js').replace('ver++;', '') }, ['bump', 'reloaded']],
  ['换账不清暂存', { 'curbook.js': rd('curbook.js').replace('wx.removeStorageSync(k)', '0') }, ['wiped']],
  ['fresh 不看账', { 'live.js': rd('live.js').replace("page._liveBk === require('./curbook.js').epoch()", 'true') }, ['staleNotFresh']],
  ['onShow 不比版本', { 'bookepoch.js': rd('bookepoch.js').replace('if (page._bookEp === ep) return false;', 'return false;') }, ['reloaded']],
  ['闻喜库也挂', { 'bookepoch.js': rd('bookepoch.js').replace("'pages/wxtask/index': 1", "'x': 1") }, ['wxtaskSkipped']],
  ['无 load 页不重进', { 'bookepoch.js': rd('bookepoch.js').replace("typeof page.onLoad === 'function'", 'false') }, ['onLoadFallback']],
  ['不优先页面钩子', { 'bookepoch.js': rd('bookepoch.js').replace("typeof page.onBookSwitch === 'function'", 'false') }, ['hookPreferred']],
];
muts.forEach(m => { const r = run(m[1]); const red = m[2].filter(k => r[k] !== true).length; ok(red === m[2].length, '反证 ' + m[0] + '：变红 ' + red + ' 项'); });
const T0 = T('app.js'), TS = T('pages/search/index.js');
const sm = [['外壳去掉', T0.replace("require('./utils/bookepoch.js').onShow(this, route)", '0'), /bookepoch\.js'\)\.onShow\(this, route\)/], ['搜索页钩子去掉', TS.replace("onBookSwitch() {", 'onBookSwitchX() {'), /onBookSwitch\(\) \{[^}]*q: '', rows: \[\], cursor: ''/]];
sm.forEach(x => ok(!x[2].test(x[1]), '反证 ' + x[0] + '：变红'));
// 问1300-09：app.json 里每个页（除闻喜库、欢迎、协议、问AI）换账后都有办法重取：onBookSwitch／load／refresh／reload／onLoad 至少一个
{ const app = JSON.parse(T('app.json')); const pages = app.pages.slice(); (app.subpackages || app.subPackages || []).forEach(sp => sp.pages.forEach(q => pages.push(sp.root.replace(/\/$/, '') + '/' + q)));
  const EX = /^pages\/(wxtask|welcome|agreement|aiask)\//; const none = [];
  pages.forEach(pg => { if (EX.test(pg + '/') || !fs.existsSync(path.join(__dirname, '../miniprogram', pg + '.js'))) return; const dir = path.dirname(path.join(__dirname, '../miniprogram', pg)); const t = fs.readdirSync(dir).filter(n => /\.js$/.test(n)).map(n => fs.readFileSync(path.join(dir, n), 'utf8')).join('\n'); if (!/\b(onBookSwitch|load|refresh|reload|onLoad)\s*(\(|:)/.test(t)) none.push(pg); });
  ok(none.length === 0, '所有页换账后都能重取（共 ' + pages.length + ' 页）' + (none.length ? '：缺 ' + none.join('、') : '')); }
console.log(bad ? '\n✗ d7999u 有失败 ' + bad : '\n✓ d7999u 全部通过');
process.exit(bad ? 1 : 0);
