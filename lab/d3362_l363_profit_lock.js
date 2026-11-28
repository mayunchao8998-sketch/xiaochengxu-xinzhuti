// d3362 · 问088 L363 锁形占位：价格与毛利页（profit 业务经理视图）的毛利格，看不到时换成锁形＋能看的岗位名；库存页原有的锁形不动
// 正例＋反证（撤掉改动断言变红）。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs'), Module = require('module');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const W = 'miniprogram/pages/profit/index.wxml', J = 'miniprogram/pages/profit/index.js', S = 'miniprogram/pages/profit/index.wxss', L = 'miniprogram/pages/profit/lockslot.js';
function loadSrc(file, src) { const P = path.join(__dirname, '..', file); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P)); m._compile(src, P); return m.exports; }
function suite(w, j, s, l) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const LS = loadSrc(L, l);
  put(LS.whoOf('margin').join() === '公司领导' && LS.whoOf('quote').join() === '业务经理,公司领导', '锁形占位的岗位名：毛利只公司领导，报价业务经理与公司领导');
  put(/毛利（元\/吨）<\/text><view class="x88lc"><view class="x88li"><\/view><text class="x88lt" wx:for="\{\{lockWho\}\}" wx:key="\*this">\{\{item\}\}<\/text><\/view>/.test(w), '业务经理视图毛利格＝锁形＋岗位名，标签在上、锁在下');
  put(/this\._sales = me\.role === 'sales';\s*try \{ this\.setData\(\{ lockWho: require\('\.\/lockslot\.js'\)\.whoOf\('margin'\) \}\); \} catch \(e\) \{\}/.test(j), '页面载入时按毛利口径取岗位名');
  put(/\.x88lc\s*\{[^}]*flex-direction:\s*column/.test(s) && /\.x88li\s*\{/.test(s) && /\.x88lt\s*\{/.test(s), '样式齐全');
  const lay = ((s.match(/\.x88lc\{[^}]*\}/) || [''])[0] + (s.match(/\.x88li\{[^}]*\}/) || [''])[0]).match(/(min-height|margin-top|margin-bottom|width|height):\s*(\d+)rpx/g) || [];
  put(lay.length >= 4 && lay.every(x => parseInt(x.split(':')[1], 10) % 8 === 0), '锁形布局尺寸（热区、间距、圈径）取 8 的倍数；锁内笔画微调不计');
  put(!/x88lt[^}]*background:\s*#/.test(s), '岗位名不用实心色块');
  return out;
}
const w0 = R(W), j0 = R(J), s0 = R(S), l0 = R(L);
suite(w0, j0, s0, l0).forEach(([c, m]) => ok(c, m));
const bad = [
  ['毛利格去掉锁形', () => suite(w0.replace(/<view class="x88lc">.*?<\/view><\/view>/, ''), j0, s0, l0)],
  ['页面不取岗位名', () => suite(w0, j0.replace("whoOf('margin')", "whoOf('money')"), s0, l0)],
  ['样式缺失', () => suite(w0, j0, s0.replace('.x88li', '.x88zz'), l0)],
  ['毛利岗位名放宽', () => suite(w0, j0, s0, l0.replace("margin: ['公司领导']", "margin: ['公司领导', '业务经理']"))]
];
bad.forEach(([n, f]) => { let r; try { r = f(); } catch (e) { r = [[false]]; } ok(r.some(x => !x[0]), '反证：' + n + ' → 变红'); });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
