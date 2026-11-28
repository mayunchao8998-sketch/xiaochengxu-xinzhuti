// -*- coding: utf-8 -*-
// 问366：用真 wxml/wxss 渲染 6 张定稿图（含 .lite），输出单帧 html／png 到目录。用法：node lab/render_q366.js 输出目录
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/q366r'; fs.mkdirSync(OUT, { recursive: true });
const P = require('../miniprogram/utils/proxy.js');
const RN = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理' };
const U = [['张建国', 'boss', '本部'], ['李志强', 'boss', '建投物贸'], ['王海涛', 'keeper', '集采分公司'], ['周立军', 'keeper', '本部'], ['孙晓明', 'purchase', '建投物贸'], ['周文斌', 'purchase', '集采分公司'], ['吴俊杰', 'sales', '建投物贸']]
  .map((x, i) => ({ _id: 'u' + i, name: x[0], role: x[1], orgUnit: x[2], status: 'active' }));
const rows = P.toRows(U, RN);
const sheet = (mode, q) => { const g = P.group(rows, mode, q); return { show: true, q: q || '', mode, focus: !!q, groups: g, state: g.length ? 'ok' : (q ? 'none' : 'empty'), total: rows.length }; };
const bar = { p: { uid: 'u5', name: '周文斌', roleName: '物采', unit: '集采分公司' } };
// 宿主页：临时建在 miniprogram/pages/_q366r（渲染完整个目录 mv 进废纸篓，不进提交）
const HOST = path.join(__dirname, '..', 'miniprogram/pages/_q366r'); fs.mkdirSync(HOST, { recursive: true });
fs.writeFileSync(HOST + '/a.json', JSON.stringify({ usingComponents: { proxysheet: '/pages/add-tool/sheets/proxysheet/index' } }));
fs.writeFileSync(HOST + '/a.wxml', '<view class="bg"><proxysheet lite="{{lite}}" show="{{true}}" /></view>');
fs.writeFileSync(HOST + '/b.json', JSON.stringify({ usingComponents: { proxybar: '/components/proxybar/index' } }));
fs.writeFileSync(HOST + '/b.wxml', '<view class="bg {{lite ? \'lite\' : \'\'}}"><view class="top"></view><proxybar lite="{{lite}}" /></view>');
['a', 'b'].forEach(k => fs.writeFileSync(HOST + '/' + k + '.wxss', '.bg{width:750rpx;height:1500rpx;position:relative;overflow:hidden;background:linear-gradient(160deg,#D9DEEC,#EFEDEA 55%,#F3E6DB)}.bg.lite{background:#EFEEEC}.top{height:200rpx}.bg > proxybar,.bg proxybar{display:block;margin:0 32rpx}'));
global.wx.getStorageSync = k => (k === 'proxy_as' ? { uid: 'u5', name: '周文斌', role: 'purchase', roleName: '物采', unit: '集采分公司' } : '');
const scenes = [
    ['02-选人半屏-按岗位', 'pages/_q366r/a', {}, { proxysheet: sheet('role') }],
  ['02b-选人半屏-按单位', 'pages/_q366r/a', {}, { proxysheet: sheet('unit') }],
  ['03-选人半屏-搜索中', 'pages/_q366r/a', {}, { proxysheet: sheet('role', '周') }],
  ['04a-我的页代办中', 'pages/_q366r/b', {}, { proxybar: bar }],
  ['04b-任务中心代办中', 'pages/_q366r/b', {}, { proxybar: bar }],
  ['05-搜无此人', 'pages/_q366r/a', {}, { proxysheet: sheet('role', '赵钱') }]
];
// 问395：非 lite 帧带入场动画，截图时机不稳会截到半透明帧；截前把动画和过渡关掉（lite 帧本就无动画，照旧）
const frozenAnim = (html, lite) => lite ? html : (/<\/head>/i.test(html) ? html.replace(/<\/head>/i, '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style></head>') : html + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>');   // 11-02：页面 html 没有 </head>，原 replace 落空、动画没关；没有时追加在末尾
const sh = () => ({ vis: true, out: false, tall: false, show: true });
let n = 0;
for (const [name, route, data, ov] of scenes) for (const lite of [false, true]) {
  const d = Object.assign({ lite, me: { name: '林海', role: 'admin', phone: '138****0000' }, loading: false, list: [] }, data);
  globalThis.__COMPOV = Object.assign({}, ov, { 'components/sheet': sh(), 'proxybar': Object.assign({ lite }, ov.proxybar || {}) });
  if (ov.proxysheet) globalThis.__COMPOV.proxysheet = Object.assign({ lite }, ov.proxysheet, { show: false });   // show 置假只为让 observers 不重置名单；半屏壳另由 components/sheet 覆盖成已展开
  const f = path.join(OUT, name + (lite ? '-lite' : '')); 
  try { fs.writeFileSync(f + '.html', frozenAnim(pageHtml(route, d, true), lite)); cp.execSync('bash ' + JSON.stringify(path.join(__dirname, 'e5b_shot.sh')) + ' ' + JSON.stringify(f + '.html') + ' ' + JSON.stringify(f + '.png') + ' 1600', { timeout: 60000 }); n++; } catch (e) { console.log('失败', name, lite, String(e.message).slice(0, 120)); }
}
// 01 设置入口帧：运维「我的」页设置半屏里的「代办 · 替谁办」入口（问353 353-01）。真 mine 页数据 + 真 wxml，设置半屏置开
{
  const { mkPage } = require('./mpload');
  const adminMe = { _openid: 'o-a', name: '林海', role: 'admin', status: 'active', orgUnit: '' };
  const gs0 = global.wx.getStorageSync; global.wx.getStorageSync = () => '';   // 01 帧不在代办中
  for (const lite of [false, true]) {
    const p = mkPage('pages/mine/index.js', { me: adminMe, call: async () => ({}), modal() {}, alert() {} });
    const d = Object.assign({}, p.data, { lite, isAdmin: true, setOpen: true, me: adminMe });
    globalThis.__COMPOV = { 'components/sheet': { vis: true, out: false, tall: true }, proxybar: { lite } };   // show 由页面决定：只有设置半屏是开的，别的半屏留在屏外
    const f = path.join(OUT, '01-设置入口' + (lite ? '-lite' : ''));
    try { fs.writeFileSync(f + '.html', frozenAnim(pageHtml('pages/mine/index', d, true), lite)); cp.execSync('bash ' + JSON.stringify(path.join(__dirname, 'e5b_shot.sh')) + ' ' + JSON.stringify(f + '.html') + ' ' + JSON.stringify(f + '.png') + ' 2400', { timeout: 60000 }); n++; } catch (e) { console.log('01 设置入口帧失败', e.message); }
  }
  global.wx.getStorageSync = gs0;
}
try { fs.renameSync(HOST, require('os').homedir() + '/.Trash/_q366r_' + Date.now()); } catch (e) {}
console.log('渲染完成', n, '帧 →', OUT);
