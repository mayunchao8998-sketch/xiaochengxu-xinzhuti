// -*- coding: utf-8 -*-
// d752 真优化渲染核：我的页（应收入口在首屏后才取，首屏态与取回态）、提计划页（集采赊销）。走 render_safe 自检，有叠／undefined 不出图。
// 用法：node lab/render_d752.js [输出目录]
const path = require('path');
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand'), RS = require('./render_safe');
const AP = require('../miniprogram/pages/arbook/arlib.js');
const OPT = { tpl: true, tplSh: true, tplObj: true };
const OUT = process.argv[2] || '/Volumes/尿袋/渲染/d752-真优化';
const mine = o => Object.assign({ lite: false, name: '张三', roleName: '业务经理', previewing: false, orgLine: '山晋国贸', maskPhone: '138****0000', ntShow: true, ntUnread: 3, tdLoad: false, tdErr: '', tdTotal: 5, tcShow: true, tcMine: 2, arShow: true, arBal: '128.500', tdMine: [], tdOthers: [], wOpen: false, purchaseRecent: [], sealRows: [], roles: [] }, o);
const plan = { mode: 'single', carCount: 1, isStaff: true, sumW: '6.300', sumAmt: '20790.00', ptShow: true, ptRO: false, payTerm: 'credit', ptText: AP.termsText({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 0 }) };
const jobs = [
  ['我的页-应收入口未回-首屏态', pageHtml('pages/mine/index', mine({ arShow: false, arBal: '—' }), false, OPT)],
  ['我的页-应收入口已回', pageHtml('pages/mine/index', mine({}), false, OPT)],
  ['提计划页-集采赊销', pageHtml('pages/plan/index', plan, false, OPT)],
  ['提计划页-付款条件没取到', pageHtml('pages/plan/index', Object.assign({}, plan, { perr: '付款条件没取到' }), false, OPT)]
];
(async () => {
  const b = await RS.open(); let bad = 0;
  try {
    for (const [n, h] of jobs) {
      try { const r = await RS.shot(b, h, { w: 750, png: path.join(OUT, n + '.png'), tag: n }); console.log('已渲染（相交' + r.chk.ovlN + ' undefined' + r.chk.badN + ' 被盖' + r.chk.hideN + '）' + r.png); }
      catch (e) { bad++; console.log('被自检拦下 ' + n + '：' + e.message.slice(0, 300)); }
    }
  } finally { await b.close(); }
  process.exit(bad ? 1 : 0);
})();
