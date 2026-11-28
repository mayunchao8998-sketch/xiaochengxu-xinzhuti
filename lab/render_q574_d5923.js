// -*- coding: utf-8 -*-
// 问574：问553「为你精选」今天先办卡——用当前目录的 miniprogram（改前＝f74211517^，改后＝q545 HEAD）出图，走 render_safe 自检。
// 用法：node lab/render_q574_d5923.js <png路径> [allowBad]
// 问584-①8：原名 d5923_q574_553.js，是出图脚本不是演练（不给 png 路径即 rc=1），改名出 d*.js 清单
const path = require('path'), fs = require('fs');
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const PNG = process.argv[2];
const NAV = { sbH: 94, navH: 174, capR: 204 };
const inT = '121.7';
// 在库（吨）：改后代码把 inTons 补足 3 位；这里按各版 remCompact 的写法算（改前原样 String，改后 toFixed(3)），数据同一份
const isNew = /toFixed\(3\)/.test(fs.readFileSync('miniprogram/pages/aiask/index.js', 'utf8').split('function remCompact')[1].slice(0, 600));
const inV = isNew ? Number(inT).toFixed(3) : String(inT);
const base = { lite: false, narrow: true, on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: '', msgs: [], segs: [{ k: 'today', t: '今天先办' }, { k: 'ask', t: '问 AI' }], seg: 'today' };
const d = {
  tdErr: false, undo: false, rmMore: 2, remNone: false, delNone: false, dOpen: 'G15|Φ25|亏',
  tv: { greet: { title: '眼下 62 件要你办', sub: '上午好，马超' }, entries: [{ key: 'ap', label: '待批', ic: 'ok', url: '' }, { key: 'st', label: '库存', ic: 'box', url: '' }],
    cards: [{ key: 'k1', who: '山西建龙实业有限公司', title: '开票', why: '这几单已出库未开票', n: 62, steps: [{ n: '开票信息', st: 'stuck' }, { n: '开票', st: 'todo' }, { n: '寄出', st: 'todo' }],
      rows: [{ code: 'SJTH-202608-001', party: '山西建龙实业有限公司' }, { code: 'SJTH-202608-002', party: '太原钢铁（集团）有限公司' }, { code: 'SJTH-202608-0031', party: '山西建投物资贸易有限公司' }] }] },
  selNo: { 'SJTH-202608-001': 1, 'SJTH-202608-002': 2 }, selN: 2,
  deckN: 1, deck: [{ key: 'G15|Φ25|亏', v: { tone: 'amber', tag: '亏损风险', src: '', title: 'Φ25 HRB400E 浮亏在扩大', main: { k: '每吨浮亏', u: '元', n: '−182.00' },
    cells: [{ k: '每吨浮亏（元）', v: '−182.00' }, { k: '在库（吨）', v: inV }, { k: '合计（元）', v: '−22,150.00' }] } }]
};
(async () => {
  const b = await RS.open();
  try {
    const html = pageHtml('pages/aiask/index', Object.assign({}, base, NAV, d), false, { tpl: true, tplSh: true, tplObj: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"') + '<style>[data-wx="template"],.rmdel,.dtst{display:none!important}</style>';   // 滑动删除钮平时被行盖住（设计如此）、撤销条未触发不可见——都不是当前可见内容
    const r = await RS.shot(b, html, { w: 750, png: PNG, tag: '553', allowBad: process.argv[3] === 'allowBad' });
    console.log('已渲染 ' + PNG + ' 在库=' + inV + ' 相交' + r.chk.ovlN + ' undefined' + r.chk.badN + ' 占位' + r.chk.phN + ' 被盖' + r.chk.hideN);
  } finally { await b.close(); }
})().catch(e => { console.log('被自检拦下：' + e.message.slice(0, 500)); process.exit(1); });
