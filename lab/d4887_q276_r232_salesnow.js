// -*- coding: utf-8 -*-
// d4887 · 问276 R232（问308 瘦身：salesNow 按题路由已删，此处只留通用的同参连调去重）：同参连调两次，查库只一次（memo 去重）。末行「共 N 项，通过 M，失败 K」。
const { ai, as, seed, fake, asst } = require('./d2050_common');
// 问1053-07：「最近销售情况」已走固定流程（preroute.recentFlow，d7602 覆盖）；本演练测模型自选工具这条路径（去重／口径重写），固定关预取，断言不动
process.env.AI_PREROUTE = '0';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  seed(() => {}); as('o-bT');
  const rec = {}; let nBiz = 0; const ans0 = asst.answer; asst.answer = function (me, intent) { if (intent === 'bizSummary') nBiz++; return ans0.apply(this, arguments); };
  fake([{ call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } }, { call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } }, { say: '9月1日至20日销售见上。' }, { say: '好的。' }], rec);
  const r = await ai.main({ action: 'assistant', question: '最近销售情况', history: [] });
  asst.answer = ans0;
  ok(nBiz === 1, '①同参连调两次，查库只一次（memo 去重，实查 ' + nBiz + ' 次）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
