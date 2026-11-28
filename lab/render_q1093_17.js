// -*- coding: utf-8 -*-
// 问1093-17 出图：经营报告页「AI 总结」胶囊与半屏（375／320）。用法：node lab/render_q1093_17.js <输出目录>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js'), { fit } = require('./_rpxfit.js'), { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true });
const secs = [{ h: '经营', t: '销售 286.340 吨，销售额 112.870 万元，毛利 9.640 万元，毛利率 8.54%。' }, { h: '库存', t: '在库 912.480 吨，货值 358.760 万元，待出库 86.500 吨。' }, { h: '计划', t: '待批 3 张，已批未提 5 张，驳回 1 张。' }, { h: '客户', t: '拿货最多的是客户 A 96.400 吨，客户 C 未提 32.000 吨。' }, { h: '资金', t: '收款 104.200 万元，预付余额 46.800 万元。' }];
const next = [{ h: '盈利提醒', t: '螺纹钢 Φ25 压货 43 天，在库 74.320 吨。' }, { h: '待我审批', t: '待批 3 张计划。' }];
(async () => {
  const b = await launch();
  for (const [tag, data] of [['入口', { sumShow: false }], ['半屏', { sumShow: true, sumSub: '截至 11-15', sumTitle: '山晋国贸 11 月经营情况', sumInfo: [{ k: '单位', v: '山晋' }, { k: '期间', v: '11-01 至 11-07' }, { k: '口径', v: '先进先出' }], sumLoading: false, sumText: 'x', sumSecs: secs, sumNext: next }]]) {
    for (const w of [750, 640]) {
      const h = fit(pageHtml('pages/report/index', Object.assign({ loading: false, kind: 'week' }, data), true), w).replace('width:750px', 'width:' + w + 'px');
      const hp = path.join(out, '改后__经营报告-AI总结' + tag + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
      const pg = await b.page(w, 1500); await pg.load(hp, 700); await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
    }
  }
  await b.close();
})();
