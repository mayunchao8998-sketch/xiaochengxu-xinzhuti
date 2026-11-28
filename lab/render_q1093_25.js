// -*- coding: utf-8 -*-
// 问1093-25 出图：导出钮去文字（375／320）。用法：node lab/render_q1093_25.js <输出目录> <前缀 改前|改后>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true }); const pre = process.argv[3] || '改后';
const PG = [
  ['climit', 'pages/climit/index', { usageLoading: false, usageErr: '', isBoss: true }],
  ['profit', 'pages/profit/index', { qrows: [{ k: 'a', spec: 'HRB400E Φ25', w: '12.000' }], loading: false }],
  ['vehicle', 'pages/vehicle/index', { loading: false }],
  ['settle', 'pages/settle/index', { isSales: true, saleTodo: [{ _id: 'a', code: 'SJTH-1', spec: 'Φ25' }] }],
  ['saleinvoice', 'pages/saleinvoice/index', { noPerm: false, canWrite: true, doneList: [{ _id: 'a' }] }],
  ['inventory', 'pages/inventory/index', { nowTag: true }]
];
(async () => {
  const b = await launch();
  for (const [nm, rel, data] of PG) for (const w of [750, 640]) {
    let h; try { h = fit(pageHtml(rel, data, true), w).replace('width:750px', 'width:' + w + 'px'); } catch (e) { console.log(nm, '渲染失败', e.message); continue; }
    const hp = path.join(out, pre + '__导出钮-' + nm + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 800); await pg.load(hp, 700);
    const y = await pg.eval("(()=>{const e=document.querySelector('[data-k]');return e?Math.max(0,e.getBoundingClientRect().top+window.scrollY-120):0})()");
    if (y) await pg.eval('window.scrollTo(0,' + y + ')');
    await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
