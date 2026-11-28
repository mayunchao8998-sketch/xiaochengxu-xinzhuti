// -*- coding: utf-8 -*-
// 问1093-28 出图：流水半屏（375／320）。用法：node lab/render_q1093_28.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js'), { fit } = require('./_rpxfit.js'), { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true });
const sheet = { truck: '晋M08418D', party: '山西翔恒商贸有限公司', stLabel: '已完成', stTone: 'g', weight: '35.287', heroK: 'sale',
  ids: [{ k: '单号', v: 'SJTH-202611-005' }, { k: '业务日期', v: '2026-11-08' }, { k: '类型', v: '出库' }],
  cells: [{ k: 'ton', l: '吨数（吨）', v: '35.287' }, { k: 'sale', l: '销售金额（万元）', v: '11.196' }, { k: 'unit', l: '结算单价（元/吨）', v: '3,172.74' }, { k: 'pay', l: '回款', v: '已回款', tone: 'g' }, { k: 'inv', l: '销项发票', v: '未开票', tone: 'a' }],
  specMoney: true, specs: [{ i: 0, name: '盘螺Φ6', w: '5.905', price: '3,410.00', amt: '2.014' }, { i: 1, name: '盘螺Φ8', w: '1.955', price: '3,230.00', amt: '0.631' }, { i: 2, name: 'Φ14×12米', w: '12.340', price: '3,170.00', amt: '3.912' }], timeline: [] };
(async () => {
  const b = await launch();
  for (const w of [750, 640]) {
    const h = fit(pageHtml('pages/list/index', { sheetOpen: true, sheet, noMoney: false, loading: false, rows: [] }, true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, '改后__流水半屏-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1300); await pg.load(hp, 700); await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
