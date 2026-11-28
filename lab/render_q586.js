// -*- coding: utf-8 -*-
// 问586：按当前 miniprogram 代码出 375 图（750 画布 2 倍）——568B 亏损风险名次号青瓷、554A 问AI 空态建议去横线留箭头。不注入任何改样式的 CSS，只隐模板定义与本状态不出现的块；走 render_safe 自检。
// 用法：node lab/render_q586.js [输出目录]；同名文件已存在就不覆盖、直接报错。数据同 render_q571_d5922.js／render_q571_d5921.js（问589-⑥ 由 d5922_q571_report_rank.js／d5921_q571_states.js 改名）。
const path = require('path'), fs = require('fs');
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2] || '/Volumes/尿袋/渲染/问586';
const NAV = { sbH: 94, navH: 174, capR: 204 };
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
const rows = [['Φ25 HRB400E 9m', 1, '86.420', '90 天以上', '−186,240.00'], ['Φ32 HRB400E 12m', 2, '52.180', '60～90 天', '−97,415.00'], ['Φ20 HRB400E 9m', 3, '31.760', '30～60 天', '−41,872.00'], ['Φ16 盘螺', 4, '18.305', '30～60 天', '−12,630.00']].map(r => ({ k: r[0], spec: r[0], rank: r[1], tons: r[2], band: r[3], floatYuan: r[4] }));
const rep = { loading: false, v: { stamps: { full: true }, cards: [], alerts: [] }, ready: true, noMoney: false, lossN: 0, kind: 'week', rk: { nRows: 4, asOf: '截至 11-03 日结', rows, sp: null }, sl: null };
const KEEP = '<style>[data-wx="template"],[data-host]{display:none!important}</style><script>(function(){var h=[].slice.call(document.querySelectorAll(".bh")).filter(function(e){return /亏损风险规格/.test(e.textContent)})[0];if(!h)return;var p=h.parentNode;while(p.firstChild&&p.firstChild!==h){p.removeChild(p.firstChild)}})()</script>';
const ask = { lite: false, narrow: true, on: true, ready: true, live: false, quicks: [], welcome: [], small: false, incog: false, actsId: '', msgs: [], segs: [{ k: 'today', t: '今天先办' }, { k: 'ask', t: '问 AI' }], seg: 'ask', hello: '我是山晋国贸智能体',
  chips: [{ key: 'a', label: '这周有哪些单没开票' }, { key: 'b', label: '库存还剩多少吨' }, { key: 'c', label: '帮我提一个出库计划' }, { key: 'd', label: '今天价格有什么变化' }] };
const jobs = [
  ['问586-568B-亏损风险名次青瓷-375.png', px(pageHtml('pages/report/index', Object.assign({}, NAV, rep), true)) + KEEP],
  ['问586-554A-问AI空态建议去线留箭头-375.png', px(pageHtml('pages/aiask/index', Object.assign({}, ask, NAV), false, { tpl: true, tplSh: true, tplObj: true })) + '<style>[data-wx="template"]{display:none!important}.msgs,.skel,[data-wx="skel"]{display:none!important}</style>'],
];
(async () => {
  for (const [n] of jobs) if (fs.existsSync(path.join(OUT, n))) throw new Error('已有同名图，不覆盖：' + path.join(OUT, n));
  const b = await RS.open();
  try {
    for (const [n, h] of jobs) {
      const r = await RS.shot(b, h, { w: 750, png: path.join(OUT, n), tag: n });
      console.log('已渲染（自检过：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + '）' + r.png);
    }
  } finally { await b.close(); }
})().catch(e => { console.error('❌ ' + e.message.slice(0, 600)); process.exit(1); });
