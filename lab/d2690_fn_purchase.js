// -*- coding: utf-8 -*-
// d2690 · 问089-2-0／089-2-1：指导价＝建龙价、采购价＝指导价－当期价差（103）；AI 只念成品，不再减两遍
//   p1 getPurchasePrice：采购价 3087＝指导价 3190－103；给指导价 3500 倒推 3397
//   p2 反例：不得是 3190－206＝2984（减两遍）；也不得把 3190 叫采购价
//   p3 getPrices 两列：指导价＝建龙价、采购价＝指导价－103（列名没对调）
//   p4 守则 G1 不再教模型自己减价差（长度不增）
//   p5 权限：业务经理、物采、领导、运维给；库管、客户拒
//   p6 反证：D2690_MUT=1 让采购价多减一次价差、=2 把 getPrices 两列换回对调、=3 守则 G1 换回旧句，各自必须变红
const { mutate } = require('./d2690_common');
const MUT = process.env.D2690_MUT || '';
const CF = /cloudfunctions\/ai\//;
if (MUT === '1') mutate(/cloudfunctions\/ai\/finnum\.js$/, [['const p = core.r2(g - spread);', 'const p = core.r2(g - spread - spread);']]);
if (MUT === '2') mutate(/cloudfunctions\/ai\/assistant\.js$/, [["'指导价（元/吨）': core.millOf(ps, k, today) || '—', '采购价（元/吨）': require('./price.js').priceOf(ps, k, today) || '—'", "'指导价（元/吨）': require('./price.js').priceOf(ps, k, today) || '—', '采购价（元/吨）': core.millOf(ps, k, today) || '—'"]]);
if (MUT === '3') mutate(/cloudfunctions\/ai\/guide\.js$/, [['G1. 指导价＝建龙价；采购价用工具结果给的成品，不自己再减价差', 'G1. 指导价要再减 103 才是采购价，自己减']]);
const { run, T } = require('./d2690_fn_common');
const fs = require('fs'), path = require('path');
(async () => {
  let r = await run('o-bT', 'getPurchasePrice', { spec: 'Φ18×9000' });
  const cell = (r, k) => ((r.table || []).find(x => x.项目 === k) || {}).元每吨;
  T.ok(cell(r, '采购价') === '3,087.00' && cell(r, '指导价') === '3,190.00' && cell(r, '价差') === '103.00', 'p1 采购价 3087＝指导价 3190－价差 103：' + JSON.stringify(r.table));
  T.ok(/^Φ18×9000 今天采购价 3,087\.00 元\/吨/.test(r.text || ''), 'p1 文字先给采购价（千分位两位小数）');
  r = await run('o-bT', 'getPurchasePrice', { spec: 'Φ18×9000', guide: 3500 });
  T.ok(cell(r, '采购价') === '3,397.00' && /采购价 3,397\.00/.test(r.text || ''), 'p1 给指导价 3500 倒推采购价 3397：' + JSON.stringify(r.table));
  T.ok(cell(r, '采购价') !== '3,294.00' && cell(r, '采购价') !== '3,500.00' && !/2,984|3,294/.test(r.text || ''), 'p2 反例：不是减两遍的 3294，也不是原价');
  r = await run('o-bT', 'getPrices', { spec: 'Φ18×9000' });
  const row = (r.table || [])[0] || {};
  T.ok(row['指导价（元/吨）'] === '3,190.00' && row['采购价（元/吨）'] === '3,087.00', 'p3 getPrices 指导价＝建龙价 3190、采购价 3087：' + JSON.stringify(row));
  const guide = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/guide.js'), 'utf8');
  const g1 = (guide.match(/G1\.[^'"]*/) || [''])[0];
  T.ok(/指导价＝建龙价/.test(g1) && /不自己再减价差/.test(g1) && !/再减 103|自己减/.test(g1), 'p4 守则 G1 不教模型再减价差：' + g1.slice(0, 40));
  for (const [w, nm, want] of [['o-sA', '业务经理', true], ['o-p', '物采', true], ['o-bT', '领导', true], ['o-a', '运维', true], ['o-k', '库管', false], ['o-g', '客户', false]]) {
    const q = await run(w, 'getPurchasePrice', { spec: 'Φ18×9000' });
    T.ok(want ? cell(q, '采购价') === '3,087.00' : !!q.error, 'p5 ' + nm + (want ? ' 能看采购价' : ' 拒绝（' + (q.error || '') + '）'));
  }
  T.end();
})();
