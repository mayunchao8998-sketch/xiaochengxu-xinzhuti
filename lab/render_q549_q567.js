// -*- coding: utf-8 -*-
// 问584-①9：问549 看板「N 月进出」三格居中、问567 经营报告「按规格」五列一屏表，375 设备宽（750 画布 2 倍图）出图，走 render_safe 自检（相交／undefined／占位／被盖）。
// 用法：node lab/render_q549_q567.js [问549目录] [问567目录]；同名文件已存在就不覆盖、直接报错。
const path = require('path'), fs = require('fs');
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const O549 = process.argv[2] || '/Volumes/尿袋/渲染/问549', O567 = process.argv[3] || '/Volumes/尿袋/渲染/问567';
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
// 问549：只给月进出这一块要的数据，其余块条件不成立不出
const stock = (mIn, mOut, mDirect) => ({ isSalesV: false, b4: { lite: false }, mMon: 11, mYear: 2026, mIn, mOut, mDirect });
// 问567：五列表，含常见值和压力值（百万级毛利、千吨级出库、负毛利）
const rows = [
  { key: 'a', i: 0, tap: true, name: 'Φ25×9米', tons: '58.400', cost: '3,312.45', gpt: '86.20', gross: '5,034.08' },
  { key: 'b', i: 1, tap: true, name: 'Φ32×12米', tons: '15.500', cost: '3,298.10', gpt: '-12.35', gross: '-191.43' },
  { key: 'c', i: 2, tap: true, name: 'Φ28×12米', tons: '1,204.360', cost: '3,401.77', gpt: '2,092.57', gross: '-999,999.99' },
];
const report = { noMoney: false, kind: 'month', v: { specs: { rows, tot: { tons: '1,278.260', cost: '3,397.02', gpt: '-776.68', gross: '-995,156.34' } } } };
const jobs = [
  [O549, '问549-月进出-常见-375.png', 'pages/stock/index', stock({ w: '186.420', cars: 6 }, { w: '73.900', cars: 3 }, { w: '0.000', cars: 0 })],
  [O549, '问549-月进出-长数-375.png', 'pages/stock/index', stock({ w: '12,486.420', cars: 412 }, { w: '9,073.900', cars: 301 }, { w: '1,000.000', cars: 33 })],
  [O567, '问567-规格表-五列一屏-375.png', 'pages/report/index', report],
];
(async () => {
  for (const [d, n] of jobs) if (fs.existsSync(path.join(d, n))) throw new Error('已有同名图，不覆盖：' + path.join(d, n));
  const b = await RS.open();
  try {
    for (const [d, n, route, data] of jobs) {
      const r = await RS.shot(b, px(pageHtml(route, data, false, { tpl: true, tplSh: true, tplObj: true })), { w: 750, png: path.join(d, n), tag: n });
      console.log('已渲染（自检过：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + '）' + r.png);
    }
  } finally { await b.close(); }
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
