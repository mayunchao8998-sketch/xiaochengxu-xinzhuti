// -*- coding: utf-8 -*-
// 问1093-27 出图：我的页头部（预览中／非预览 × 375／320）。用法：node lab/render_q1093_27.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js'), { fit } = require('./_rpxfit.js'), { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true });
const base = o => Object.assign({ lite: false, name: '马超', roleName: '物采', previewing: false, orgLine: '山晋国贸', maskPhone: '138****0000', tdLoad: false, tdErr: '', tdTotal: 5, tdMine: [], tdOthers: [], wOpen: false, arShow: false, purchaseRecent: [], sealRows: [], roles: [] }, o);
(async () => {
  const b = await launch();
  for (const [nm, d] of [['预览中', { previewing: true }], ['非预览', {}]]) for (const w of [750, 640]) {
    const h = fit(pageHtml('pages/mine/index', base(d), true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, '改后__我的页头部-' + nm + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 800); await pg.load(hp, 700); await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
