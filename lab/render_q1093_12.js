// -*- coding: utf-8 -*-
// 问1093-12 出图：看板待核短标＋半屏，375／320。用法：node lab/render_q1093_12.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/tmp/q1093_12'); fs.mkdirSync(out, { recursive: true });
const rows = [{ k: 'SJTH-TEST-008', v: '盘螺Φ8', hl: true }, { k: '入库（吨）', v: '70.280' }, { k: '出库（吨）', v: '70.995' }, { k: '多出（吨）', v: '0.715' }, { k: '待核（吨）', v: '0.715' }, { k: '占比（‰）', v: '10.17' }, { k: '容差（‰）', v: '1.00' }];
(async () => {
  const b = await launch();
  for (const w of [750, 640]) for (const sheet of [false, true]) {
    const data = JSON.parse(JSON.stringify(fix('stock/index', false)));
    Object.assign(data, { kpiReady: true, canReport: true, isStaffV: false, cardMode: 'one', error: '', noMoney: false, cardName: '自营', cardOn: { k: 'self', n: '自营', tag: '' }, bookTops: [{ k: 'self', n: '自营', tons: '0.000' }] });
    data.kpi = Object.assign({}, data.kpi, { gross: '0.658', sale: '56.754', rateC: '1.16', outW: '186.790', avgStock: '442.922', turns: '0.42', turnDays: '26.1', noAvg: '0.715' });
    if (sheet) data.kpiSheet = { title: '待核出库', main: '0.715 吨', rows };
    let h = fit(pageHtml('pages/stock/index', data, true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, '改后__看板待核-' + (sheet ? '半屏' : '短标') + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1500); await pg.load(hp, 900);
    if (!sheet) await pg.eval("(()=>{const e=document.querySelector('.kgpend');if(e)window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-500);return !!e})()");
    await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
