// -*- coding: utf-8 -*-
// 问1258-03～05／1263：我的页 375 实渲（播报条＋身份卡宽松液态＋五状态数格），走 render_safe 自检。用法：node lab/render_q1258_mine.js 输出目录
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { pageHtml } = require('./e5b_expand'), RS = require('./render_safe');
const OUT = process.argv[2]; if (!OUT) { console.error('用法：node lab/render_q1258_mine.js 输出目录'); process.exit(2); }
const mine = [{ who: 'boss', label: '出库单待审批', go: 'planapprove', n: 2, maxDays: 3, weight: 120.5, items: [] }];
const d = { lite: false, name: '张三', roleName: '业务经理', previewing: false, orgLine: '山晋国贸', maskPhone: '138****0000', ntDot: true, ntN: 3, tdLoad: false, tdErr: '', tdTotal: 2, tdMaxDays: 3, tdMine: mine, tdOthers: [], wOpen: false, purchaseRecent: [], sealRows: [], roles: [],
  bar: [{ k: 'td', t: '出库单待审批　2 笔，最长 3 天' }, { k: 'nt', t: '通知　3 条未读' }, { k: 'tk', t: '我的任务　4 件待办' }],
  tcs: [['mine', '该我办', '4'], ['waiting', '等别人办', '2'], ['started', '已开始', '5'], ['exception', '有异常', '1'], ['completed', '已完成', '37']].map(a => ({ g: a[0], name: a[1], n: a[2], er: a[0] === 'exception' })) };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    const html = pageHtml('pages/mine/index', d, true) + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';
    const chk = RS.problems(await RS.check(b, html, 750));
    const r = await RS.shot(b, html, { w: 750, png: path.join(OUT, '问1258-我的页-375.png'), tag: '我的页', allowBad: true });
    console.log('自检问题 ' + chk.length + '（' + chk.join('｜') + '）相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN);
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
