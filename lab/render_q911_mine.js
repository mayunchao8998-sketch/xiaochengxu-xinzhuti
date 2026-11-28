// -*- coding: utf-8 -*-
// 问911：「我的」页三格去掉后的 375 实渲（运维、业务经理、库管），走 render_safe 自检。用法：node lab/render_q911_mine.js 输出目录 标签（after／before）
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { mkPage } = require('./mpload'), { pageHtml } = require('./e5b_expand'), RS = require('./render_safe');
const OUT = process.argv[2], TAG = process.argv[3] || 'after';
if (!OUT) { console.error('用法：node lab/render_q911_mine.js 输出目录 标签'); process.exit(2); }
function boot(role, orgUnit, roleName, name) {
  let lastModal = null;
  const pg = mkPage('pages/mine/index.js', { call: async () => ({}), modal(o) { lastModal = o; }, alert() {} });
  Object.assign(pg.data, { me: { role, orgUnit, name }, isAdmin: true, role: '_' });
  pg.getTabBar = () => null; pg.loadPurchaseView = () => {};
  pg.pickRole({ currentTarget: { dataset: { r: role } } });
  if (lastModal && lastModal.success) lastModal.success({ confirm: true });
  return Object.assign({ lite: false, name, roleName, previewing: false, orgLine: orgUnit, maskPhone: '138****0000', ntShow: true, ntUnread: 3, tdLoad: false, tdErr: '', tdTotal: 5, tcShow: true, tcMine: 2, arShow: true, arBal: '128.500', tdMine: [], tdOthers: [], wOpen: false, purchaseRecent: [], sealRows: [], roles: [] }, pg.data, { isAdmin: false, previewing: false, name, roleName, arShow: true, arBal: '128.500', orgLine: orgUnit, maskPhone: '138****0000' });   // 姓名、应收入口放最后，免被 pg.data 的空值盖掉
}
const SET = process.env.SET === '1';   // 问812：设置半屏打开的图；岗位换成运维、业务经理、公司领导
const F = SET ? [['运维', boot('admin', '公司领导', '运维', '运维员')], ['业务经理', boot('sales', '建投物贸用户', '业务经理', '赵六')], ['公司领导', boot('boss', '公司领导', '公司领导', '孙总')]].map(([n, d]) => [n, Object.assign(d, { setOpen: true })]) : [['运维', boot('admin', '公司领导', '运维', '运维员')], ['业务经理', boot('sales', '建投物贸用户', '业务经理', '赵六')], ['库管', boot('keeper', '建投物贸用户', '库管', '钱七')]];
const BGONLY = process.argv[4] === 'bg';   // 只留页面底（.bglow 层），其余全隐藏，用来量「背景区域改前改后差值」
const frame = h => h + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>' + (BGONLY ? '<style>body *{visibility:hidden!important}.bglow,.bglow *{visibility:visible!important}</style>' : '');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    for (const [name, d] of F) {
      const png = path.join(OUT, (SET ? '问812-' : '问911-') + name + (SET ? '-设置' : '') + '-' + TAG + (BGONLY ? '-仅背景' : '') + '-375.png');
      const html = frame(pageHtml('pages/mine/index', d, true));
      const chk = RS.problems(await RS.check(b, html, 750)).filter(x => !/^模板占位／空插值残留：(fxm "资料缺失：示例文字"[；]?)+$/.test(x));
      const r = await RS.shot(b, html, { w: 750, png, tag: name, allowBad: true });
      console.log(name + '：自检问题 ' + chk.length + '（' + chk.join('｜') + '）相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + ' → ' + r.png);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
