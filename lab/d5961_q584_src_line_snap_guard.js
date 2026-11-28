// -*- coding: utf-8 -*-
// 问584-①2：已出库未开票提醒卡（周报 report、台账草稿 ledgerdraft 同类）卡底「出处 ›」行去掉，只留 goBill 操作钮（问566／问221 同类）。
// 问584-①6：拍单据页 goAdd 目标地址为空不跳、不写带入缓存（原先 routeFrom 回 null 时 rt.fn 直接崩）。
// 反证：出处行塞回、守卫撤掉、缓存写回守卫之前，都必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const run = require('./_a7lib');
const path = require('path');
const RF = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aitoday.js')).routeFrom;
const PAGES = ['pages/report/index', 'pages/ledgerdraft/index'];
// 把 goAdd 源码按原文取出来真跑：桩住 require / wx，记跳转和缓存写入
function runGoAdd(src, t) {
  const m = src.match(/\n  goAdd\(\) \{\n([\s\S]*?)\n  \},\n/);
  if (!m) return { err: '取不到 goAdd' };
  const log = { go: [], set: [] };
  const wx = { setStorageSync: (k, v) => log.set.push(k) };
  const req = p => {
    if (/aitoday\.js$/.test(p)) return { routeFrom: RF };
    if (/role\.js$/.test(p)) return { getRole: () => 'keeper', isTabBarPage: u => u === '/pages/add/index' };
    if (/go\.js$/.test(p)) return { go: (fn, url) => log.go.push(fn + ' ' + url) };
    throw new Error('未桩 ' + p);
  };
  try { new Function('require', 'wx', 'CARRY_KEY', m[1]).call({ _t: t, _ai: { ai: {}, low: [] }, _file: 'f' }, req, wx, 'aisnap_carry'); }
  catch (e) { log.err = e.message; }
  return log;
}
run('d5961 问584 出处行去掉、拍单据空地址不跳', (rd, ok) => {
  PAGES.forEach(p => {
    const x = rd(p + '.wxml'), w = rd(p + '.wxss');
    ok(!/class="ambs"/.test(x) && !/出处 <text>›<\/text>/.test(x) && !/alert\.source/.test(x), p + '：提醒卡不再有「出处 ›」行');
    ok(/<view class="ambf"><text class="amba" bindtap="goBill">\{\{[a-z]+\.ub\.alert\.action\}\}<\/text><\/view>/.test(x), p + '：卡底只留 goBill 操作钮');
    ok(!/(^|\n)\.ambs\{/.test(w) && /\.ambf\{[^}]*justify-content:flex-end/.test(w), p + '：.ambs 样式去掉，操作钮靠右');
  });
  const sn = rd('pages/aiask/snap/index.js');
  const e1 = runGoAdd(sn, { url: '', what: '入库登记' });
  ok(!e1.err && e1.go.length === 0 && e1.set.length === 0, '空地址：不跳、不写缓存、不崩（' + JSON.stringify(e1) + '）');
  const e2 = runGoAdd(sn, { url: undefined, what: '入库登记' });
  ok(!e2.err && e2.go.length === 0 && e2.set.length === 0, '地址缺省：不跳、不写缓存、不崩');
  const e3 = runGoAdd(sn, { url: '/pages/add/index', what: '入库登记' });
  ok(!e3.err && e3.go.join() === 'switchTab /pages/add/index' && e3.set.join() === 'aisnap_carry', '有地址：库管照旧写缓存后 switchTab 入库登记（' + JSON.stringify(e3) + '）');
}, [
  { name: '周报出处行塞回', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<view class="ambf"><text class="amba"', '<view class="ambf"><text class="ambs">出处 <text>›</text> {{ld.ub.alert.source}}</text><text class="amba"') : t },
  { name: '台账草稿出处行塞回', fn: (f, t) => f === 'pages/ledgerdraft/index.wxml' ? t.replace('<view class="ambf"><text class="amba"', '<view class="ambf"><text class="ambs">出处 <text>›</text> {{v.ub.alert.source}}</text><text class="amba"') : t },
  { name: '撤掉空地址守卫', fn: (f, t) => f === 'pages/aiask/snap/index.js' ? t.replace(/\n    if \(!rt \|\| !rt\.url\) return;[^\n]*/, '') : t },
  { name: '缓存写回守卫之前', fn: (f, t) => {
    if (f !== 'pages/aiask/snap/index.js') return t;
    const m = t.match(/\n    try \{ wx\.setStorageSync\(CARRY_KEY,[^\n]*/);
    return t.replace(m[0], '').replace('\n    const rt = require(\'../aitoday.js\')', m[0] + '\n    const rt = require(\'../aitoday.js\')');
  } }
]);
