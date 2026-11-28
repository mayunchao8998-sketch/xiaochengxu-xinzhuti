// -*- coding: utf-8 -*-
// 问1093-09 退回二：赚钱页「其他规格」列头不折行、这一单（元）两位小数千分位。用法：node lab/render_q1093_09b.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js'), { fit } = require('./_rpxfit.js'), { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true });
const one = { total: '\u22127,850.00', neg: true, unit: '\u2212108', tons: '72.500', even: '3,042', net: '2,934', rate: '\u22123.5%', deliver: false, price: '2,934', fr: '0', };
const rows = [
  { spec: 'a', name: '\u76d8\u87ba\u03a66', unit: '\u2212108', neg: true, cur: true, bal: '72.500', age: 18, even: '3,042', has: true, total: '\u22127,850.00' },
  { spec: 'b', name: '\u76d8\u87ba\u03a68', unit: '+42', neg: false, cur: false, bal: '35.287', age: 9, even: '3,110', has: true, total: '+1,482.05' },
  { spec: 'c', name: '\u03a614\u00d712\u7c73', unit: '\u2014', neg: false, cur: false, bal: '12.340', age: 31, even: '', has: false, total: '' } ];
(async () => {
  const b = await launch();
  for (const w of [750, 640]) {
    const h = fit(pageHtml('pages/profit/index', { loading: false, one, rows, batches: [], cost: null, pendN: 0, lossN: 1, hasStock: true }, true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, '\u6539\u540e__\u8d5a\u94b1\u9875-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1500); await pg.load(hp, 700); await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
