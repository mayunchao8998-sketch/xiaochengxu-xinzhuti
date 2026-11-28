// -*- coding: utf-8 -*-
// 问1093-13 出图：智能体入口行内（375／320）。用法：node lab/render_q1093_13.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/Volumes/尿袋/渲染/问1093'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await launch();
  for (const w of [750, 640]) {
    const data = { show: true, cap: '1 条建议', scope: '公司范围', lite: false, mo: '', plain: false };
    let h = fit(pageHtml('components/ai-entry/index', data, true), w).replace('width:750px', 'width:' + w + 'px');
    h = h.replace('</body>', '</body>').replace('<body', '<body style="padding:40px 40px;background:#EDEBE7"');
    const hp = path.join(out, '改后__智能体入口行内-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 300); await pg.load(hp, 600); await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
