// -*- coding: utf-8 -*-
// 问597 入口：「我的」页（集采业务经理、集采领导、公司领导、贸易业务经理）375 设备宽真渲染，走 render_safe 自检（相交／undefined／占位／被盖）。
// 页面跑真 pickRole 取 roleFlags 的结果（与 d3800 同一套启动法），头部与业务数据用与 render_q594 相同的底数；渲染整页（长页）。
// 用法：node lab/render_q597_mine.js 输出目录；同名文件已存在就不覆盖。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node lab/render_q597_mine.js 输出目录'); process.exit(2); }
function boot(role, orgUnit, roleName, name) {
  let lastModal = null;
  const pg = mkPage('pages/mine/index.js', { call: async () => ({}), modal(o) { lastModal = o; }, alert() {} });
  Object.assign(pg.data, { me: { role, orgUnit, name }, isAdmin: true, role: '_' });
  pg.getTabBar = () => null; pg.loadPurchaseView = () => {};
  pg.pickRole({ currentTarget: { dataset: { r: role } } });
  if (lastModal && lastModal.success) lastModal.success({ confirm: true });
  return Object.assign({ lite: false, name: name, roleName: roleName, previewing: false, orgLine: orgUnit, maskPhone: '138****0000',
    ntShow: true, ntUnread: 3, tdLoad: false, tdErr: '', tdTotal: 5, tcShow: true, tcMine: 2, arShow: true, arBal: '128.500', tdMine: [], tdOthers: [], wOpen: false, purchaseRecent: [], sealRows: [], roles: [] }, pg.data, { isAdmin: false, previewing: false });
}
const F = [
  ['问597入口-集采业务经理', boot('sales', '集采分公司', '业务经理', '张三')],
  ['问597入口-集采领导', boot('boss', '集采分公司', '分公司领导', '李四')],
  ['问597入口-公司领导', boot('boss', '公司领导', '公司领导', '王五')],
  ['问597入口-贸易业务经理', boot('sales', '建投物贸用户', '业务经理', '赵六')]
];
const frame = h => h + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    for (const [name, d] of F) {
      const png = path.join(OUT, name + '-375.png');
      if (fs.existsSync(png)) throw new Error('已有同名图，不覆盖：' + png);
      const html = frame(pageHtml('pages/mine/index', d, true));
      const pr = RS.problems(await RS.check(b, html, 750)).filter(x => !/^模板占位／空插值残留：(fxm "资料缺失：示例文字"[；]?)+$/.test(x));
      if (pr.length) throw new Error('出图自检不过（' + name + '）：' + pr.join(' ｜ '));
      const r = await RS.shot(b, html, { w: 750, png, tag: name, allowBad: true });
      console.log(name + '：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + ' → ' + r.png);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
