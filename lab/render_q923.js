// -*- coding: utf-8 -*-
// 问923：今天先办三条（待核／未开票／亏损）一块中性玻璃实渲；用法 node lab/render_q923.js <png前缀>，出 375／320 两宽
// （改自 render_q574_d5923.js）：问574：问553「为你精选」今天先办卡——用当前目录的 miniprogram（改前＝f74211517^，改后＝q545 HEAD）出图，走 render_safe 自检。
// 用法：node lab/render_q574_d5923.js <png路径> [allowBad]
// 问584-①8：原名 d5923_q574_553.js，是出图脚本不是演练（不给 png 路径即 rc=1），改名出 d*.js 清单
const path = require('path'), fs = require('fs');
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const PNG = process.argv[2];
const WIDTHS = [750, 640];
const NAV = { sbH: 94, navH: 174, capR: 204 };
const inT = '121.7';
// 在库（吨）：改后代码把 inTons 补足 3 位；这里按各版 remCompact 的写法算（改前原样 String，改后 toFixed(3)），数据同一份
const isNew = /toFixed\(3\)/.test(fs.readFileSync('miniprogram/pages/aiask/index.js', 'utf8').split('function remCompact')[1].slice(0, 600));
const inV = isNew ? Number(inT).toFixed(3) : String(inT);
const base = { lite: false, narrow: true, on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: '', msgs: [], segs: [{ k: 'today', t: '今天先办' }, { k: 'ask', t: '问 AI' }], seg: 'today' };
const d = {
  tdErr: false, undo: false, rmMore: 2, remNone: false, delNone: false, dOpen: 'G15|Φ25|亏',
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [] },
  selNo: {}, selN: 0, deckN: 3, rmMore: 3, dOpen: '',
  deck: [
    { key: 'a', v: { tone: 'mist', tag: '待核', src: '订单', title: '1 张出库单的业务经理没有绑定账号', main: { k: '涉及单数', u: '单', n: '1' }, cells: [] } },
    { key: 'b', v: { tone: 'mist', tag: '未开票', src: '流水', title: '山西超跃贸易有已出库未开票的单', main: { k: '金额', u: '万元', n: '6.779' }, cells: [] } },
    { key: 'c', v: { tone: 'rose', tag: '亏损', src: '先进先出账', title: '晋L90277 这一单毛利为负', main: { k: '毛利', u: '万元', n: '−0.412' }, cells: [] } }]
};
(async () => {
  const b = await RS.open();
  try {
    const html = pageHtml('pages/aiask/index', Object.assign({}, base, NAV, d), false, { tpl: true, tplSh: true, tplObj: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"') + '<style>[data-wx="template"],.rmdel,.dtst{display:none!important}</style>';   // 滑动删除钮平时被行盖住（设计如此）、撤销条未触发不可见——都不是当前可见内容
    for (const W of WIDTHS) { const out = PNG + '-' + (W / 2) + '.png'; const r = await RS.shot(b, html, { w: W, png: out, tag: '923', allowBad: process.argv[3] === 'allowBad' });
    console.log('已渲染 ' + out + ' 相交' + r.chk.ovlN + ' undefined' + r.chk.badN + ' 占位' + r.chk.phN + ' 被盖' + r.chk.hideN); }
  } finally { await b.close(); }
})().catch(e => { console.log('被自检拦下：' + e.message.slice(0, 500)); process.exit(1); });
