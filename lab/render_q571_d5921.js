// -*- coding: utf-8 -*-
// 问571：问AI 页各状态出图（只画该状态下真实可见的内容；全部走 render_safe 自检，有叠、undefined 不出图）。
// 展开器会把没数据的条件分支、模板定义、组件宿主都铺成示例块——这里一律隐掉，只留当前状态的真实块。
// 用法：node lab/render_q571_d5921.js <输出目录> [状态,…]   状态：554 / 553 / 570（改前改后看 miniprogram 里是哪份代码）
// 问589-⑥：原名 d5921_q571_states.js，是出图脚本不是演练（默认写 /Volumes/尿袋/渲染/问571/），照 d5918／d5923 办法改名出 d*.js 清单
const path = require('path'), fs = require('fs');
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2] || '/Volumes/尿袋/渲染/问571', TAG = process.argv[4] || '';
const want = (process.argv[3] || '554,554x,554a,553,570').split(',');
const NAV = { sbH: 94, navH: 174, capR: 204 };
// 只留真实态：隐模板、隐组件宿主（欢迎态里的 ai-entry 除外）、隐展开器的示例占位类
const HIDE = '<style>[data-wx="template"]{display:none!important}</style>';   // 审核退回：不再靠隐藏遮占位——模板真展开、缺字段不画示例块（lenient=false）；有占位残留由 render_safe 占位自检拦下
const base = { lite: false, narrow: true, on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: '', msgs: [], segs: [{ k: 'today', t: '今天先办' }, { k: 'ask', t: '问 AI' }], seg: 'ask' };
const html = (d, extra) => (pageHtml('pages/aiask/index', Object.assign({}, base, NAV, d), false, { tpl: true, tplSh: true, tplObj: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"')) + HIDE + (extra || '');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const STATES = {
  // 554 三态：现状＝行间 1px 细线＋尾箭头；A＝去线留箭头；B＝去线去箭头（已落地的代码）。同一页框，只差 CSS 三行。
  '554x': { name: '问554-三态-现状有线有箭头-375.png', alias: '554', css: '<style>.msgs,.skel,[data-wx="skel"]{display:none!important}.welcome .chips .chip + .chip{margin-top:0!important}.welcome .chips .chip + .chip::before{content:"";position:absolute;left:0;right:0;top:0;height:1px;background:rgba(60,60,67,.18)}.welcome .chips .chip::after{display:inline!important}</style>' },
  '554a': { name: '问554-三态-A去线留箭头-375.png', alias: '554', css: '<style>.msgs,.skel,[data-wx="skel"]{display:none!important}.welcome .chips .chip::after{display:inline!important}</style>' },
  '554': { name: '问554-问AI空态四条建议-375.png', d: { chips: [{ key: 'a', label: '这周有哪些单没开票' }, { key: 'b', label: '库存还剩多少吨' }, { key: 'c', label: '帮我提一个出库计划' }, { key: 'd', label: '今天价格有什么变化' }], hello: '我是山晋国贸智能体' }, css: '<style>.msgs,.skel,[data-wx="skel"]{display:none!important}</style>' },
  '553': { name: '问553-为你精选卡头-375.png', d: { seg: 'today', tv: { greet: { title: '眼下 62 件要你办', sub: '上午好，马超' }, entries: [{ key: 'ap', label: '待批', ic: 'ok', url: '' }, { key: 'st', label: '库存', ic: 'box', url: '' }], cards: [{ key: 'k1', who: '山西建龙实业有限公司', title: '开票', why: '这几单已出库未开票', n: 62, steps: [{ n: '开票信息', st: 'stuck' }, { n: '开票', st: 'todo' }, { n: '寄出', st: 'todo' }], rows: [{ code: 'SJTH-202608-001', party: '山西建龙实业有限公司' }, { code: 'SJTH-202608-002', party: '太原钢铁（集团）有限公司' }, { code: 'SJTH-202608-0031', party: '山西建投物资贸易有限公司' }] }] }, deck: [], deckN: 0 } },
  '570': { name: '问570-回答卡右上角标-375.png', d: { msgs: [{ id: 'u1', who: 'me', text: '11 月出了多少货' }, { id: 'a1', who: 'ai', kind: 'answer', fixed: true, direct: true, text: '11 月共出库 73.900 吨。', blocks: aiText.parse('11 月共出库 73.900 吨。').blocks, options: [], rows: [], files: {}, done: true, foot: true, readAt: '09:41' }] } }
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  let bad = 0;
  try {
    for (const k of want) {
      const s0 = STATES[k]; if (!s0) continue; const s = s0.alias ? Object.assign({}, STATES[s0.alias], s0) : s0;
      const png = path.join(OUT, s.name.replace('.png', TAG + '.png'));
      try { const r = await RS.shot(b, html(s.d, s.css), { w: 750, png, tag: k, allowBad: /改前/.test(TAG) }); console.log('已渲染（自检过 相交' + r.chk.ovlN + ' undefined' + r.chk.badN + ' 被盖' + r.chk.hideN + '）' + png); }
      catch (e) { bad++; console.log('被自检拦下 ' + k + '：' + e.message.slice(0, 300)); }
    }
  } finally { await b.close(); }
  process.exit(bad ? 1 : 0);
})();
