// -*- coding: utf-8 -*-
// 问593 落地出图：入库页入口区 375 设备宽，玻璃帧与 .lite 帧，走 render_safe 自检（相交／undefined／占位／被盖）。
// 用法：node lab/render_q593.js 输出目录；同名文件已存在就不覆盖。入口全开（六行＋两大入口），红点数取 3／2。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node lab/render_q593.js 输出目录'); process.exit(2); }
const data = lite => ({ lite, canPlan: true, canInImport: true, canManual: true, canOutImport: true, canArrival: true, canPlanExport: true, planPool: 3, planExport: 2, showForm: false, formSeen: false, isSalesView: false, segK: false, fromSettle: false });
const frame = h => h + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    for (const [name, lite] of [['问593-落地-玻璃', false], ['问593-落地-lite', true]]) {
      const png = path.join(OUT, name + '-375.png');
      if (fs.existsSync(png)) throw new Error('已有同名图，不覆盖：' + png);
      const r = await RS.shot(b, frame(pageHtml('pages/add-tool/index', data(lite), true)), { w: 750, png, tag: name });
      console.log(name + '：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + ' → ' + r.png);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
