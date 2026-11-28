// -*- coding: utf-8 -*-
// 问1093-19 出图：指导价页判断半屏「问 AI」液态玻璃胶囊（375／320）。用法：node lab/render_q1093_19.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/Volumes/尿袋/渲染/问1093'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await launch();
  for (const w of [750, 640]) {
    const data = { bdSheet: { title: '螺纹钢 HRB400E', act: { cls: 'c', txt: '可买', ic: '' }, dirIc: '', dirTxt: '偏强', E: '+38', Ec: '', conf: { t: '中', n: 2 }, px: [], cells: [], hits: [], btTitle: '回测', reason: '近三期挂牌价连续上调，库存偏低。', chart: '' }, bd: { ic: { spark: '', sparkSm: '' } } };
    let h = fit(pageHtml('pages/prices/index', data, true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, '改后__指导价半屏问AI-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1100); await pg.load(hp, 800); await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
