// -*- coding: utf-8 -*-
// 问594 落地出图（11-06 审核裁甲：胶囊内距 24、应收数字 --fs-4）：「我的」页头部 375 设备宽，走 render_safe 自检（相交／undefined／占位／被盖）。
// 四帧：有应收（四项）玻璃、没有应收（只剩胶囊）玻璃、有应收 .lite、长数（99+、应收 12345.678 万元）。
// 用法：node lab/render_q594.js 输出目录；同名文件已存在就不覆盖。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node lab/render_q594.js 输出目录'); process.exit(2); }
const base = o => Object.assign({ lite: false, name: '张三', roleName: '业务经理', previewing: false, orgLine: '山晋国贸', maskPhone: '138****0000',
  ntShow: true, ntUnread: 3, tdLoad: false, tdErr: '', tdTotal: 5, tcShow: true, tcMine: 2, arShow: true, arBal: '128.500', tdMine: [], tdOthers: [], wOpen: false, purchaseRecent: [], sealRows: [], roles: [] }, o);
const F = [
  ['问594-落地-甲-有应收-玻璃', base({})],
  ['问594-落地-甲-无应收-玻璃', base({ arShow: false })],
  ['问594-落地-甲-有应收-lite', base({ lite: true })],
  ['问594-落地-甲-长数-玻璃', base({ ntUnread: 120, tdTotal: 88, tcMine: 99, arBal: '12345.678', name: '欧阳长名字测试', orgLine: '山西建投物贸集团贸易分公司' })],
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
      // 下方「补资料」卡的 wxs 取值在宽松渲染里是占位（与头部无关，作图原图同样有）；只放行这一种，其余任何自检问题照常报错
      const pr = RS.problems(await RS.check(b, html, 750)).filter(x => !/^模板占位／空插值残留：(fxm "资料缺失：示例文字"[；]?)+$/.test(x));
      if (pr.length) throw new Error('出图自检不过（' + name + '）：' + pr.join(' ｜ '));
      const r = await RS.shot(b, html, { w: 750, png, tag: name, allowBad: true });
      console.log(name + '：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + ' → ' + r.png);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
