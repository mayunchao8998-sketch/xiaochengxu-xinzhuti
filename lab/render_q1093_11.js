// -*- coding: utf-8 -*-
// 问1093-11 出图：规格批次半屏（去单号列、列头「入库日」），不含价／含价 × 375／320。用法：node lab/render_q1093_11.js <输出目录> <标记：改前|改后>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/tmp/q1093_11'), tag = process.argv[3] || '改后'; fs.mkdirSync(out, { recursive: true });
const rows = [['2026-10-12', 'RK-20261012-001', '38.500', '35', true, '3,520.00'], ['2026-10-30', 'RK-20261030-002', '120.000', '17', false, '3,480.00'], ['2026-11-08', 'RK-20261108-003', '63.250', '8', false, '3,455.00']]
  .map((r, i) => ({ key: 'k' + i, date: r[0], code: r[1], remain: r[2], age: r[3], old: r[4], price: r[5] }));
(async () => {
  const b = await launch();
  for (const w of [750, 640]) for (const money of [false, true]) {
    const data = JSON.parse(JSON.stringify(fix('stock/index', false)));
    Object.assign(data, { sbOpen: true, sbTitle: 'Φ28×12000 在库批次', sbRows: rows, sbTotal: '221.750', sbMoney: money });
    let h = fit(pageHtml('pages/stock/index', data, true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, tag + '__批次半屏-' + (money ? '含价' : '不含价') + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1500); await pg.load(hp, 900); await pg.shot(hp.replace('.html', '.png')); await pg.close();
  }
  await b.close();
})();
