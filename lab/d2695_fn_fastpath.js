// -*- coding: utf-8 -*-
// d2695 · 问089-2-10：常见盈利问法由程序直调成品工具、模板句作答，不走模型
//   f1 命中：保本价、可用现金、压库利息、货值、采购价，各自 fastMatch 给出对应工具
//   f2 未命中：带「为什么／分析」、接上文、超 60 字、没有规格的问法，一律 null（交回原流程）
//   f3 本岗位没有该工具（allowed 不含）→ null
//   f4 端到端：ai.main 真问一句，模型调用 0 次，回答就是工具文字
//   f5 未命中的问法端到端要走模型（调用 ≥1）
//   反证：D2695_MUT=1 撤掉 index.js 钩子、=2 撤 WHY 检查、=3 撤 allowed 检查，各自必须变红
const { mutate } = require('./d2690_common');
const MUT = process.env.D2695_MUT || '';
if (MUT === '1') mutate(/cloudfunctions\/ai\/index\.js$/, [["|| require('./finnum.js').fastMatch(q0, allowed, history.length > 0, asst.specOf)", ""]]);
if (MUT === '2') mutate(/cloudfunctions\/ai\/finnum\.js$/, [["if (!s || s.length > 60 || WHY.test(s)) return null;", "if (!s || s.length > 60) return null;"]]);
if (MUT === '3') mutate(/cloudfunctions\/ai\/finnum\.js$/, [["const can = t => Array.isArray(allowed) && allowed.indexOf(t) >= 0;", "const can = t => true;"]]);
const { ask, T, asst } = require('./d2690_fn_common');
const fm = require('../cloudfunctions/ai/finnum.js').fastMatch;
const ALL = ['getPurchasePrice', 'getQuoteRoom', 'getBreakevenFifo', 'getHoldInterest', 'getLossJudge', 'getCashEnough', 'getWeekDiff', 'getMarginCompare', 'getStockValue'];
const F = (q, al, h) => fm(q, al || ALL, !!h, asst.specOf);
(async () => {
  T.ok((F('Φ18×9000 保本价是多少') || {}).tool === 'getBreakevenFifo', 'f1 保本价');
  T.ok((F('我有 50 万，钱够不够') || {}).tool === 'getCashEnough', 'f1 可用现金');
  T.ok((F('Φ18×9000 压 30 天 100 吨利息多少钱') || {}).tool === 'getHoldInterest', 'f1 压库利息');
  T.ok((F('现在库存货值多少钱') || {}).tool === 'getStockValue', 'f1 货值');
  T.ok((F('Φ18×9000 采购价多少') || {}).tool === 'getPurchasePrice', 'f1 采购价');
  T.ok(F('Φ18×9000 保本价为什么这么高') === null, 'f2 带为什么不走快路径');
  T.ok(F('分析一下 Φ18×9000 的保本价') === null, 'f2 带分析不走快路径');
  T.ok(F('Φ18×9000 保本价是多少', ALL, true) === null, 'f2 接上文不走');
  T.ok(F('Φ18×9000 保本价是多少' + '，'.repeat(60)) === null, 'f2 超 60 字不走');
  T.ok(F('保本价是多少') === null, 'f2 没规格的保本价不走');
  T.ok(F('Φ18×9000 保本价是多少', ['getPurchasePrice']) === null && F('Φ18×9000 保本价是多少', []) === null, 'f3 本岗位没有该工具交回原流程');
  const a = await ask('o-bT', 'Φ18×9000 保本价是多少');
  T.ok(a.model === 0 && /保本/.test(JSON.stringify(a.d)), 'f4 端到端不调模型：模型次数 ' + a.model);
  const b = await ask('o-bT', 'Φ18×9000 保本价为什么这么高');
  T.ok(b.model >= 1, 'f5 要讲道理的问法走模型：模型次数 ' + b.model);
  T.end();
})();
