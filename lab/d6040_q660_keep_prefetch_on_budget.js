// -*- coding: utf-8 -*-
// d6040 · 问660：预取成文那一次模型调用拖到总预算用尽（真调 G14「本月销售情况」两次都没回），预取已取到的数不白丢——走预算兜底（问410）用工具原话答，不报「AI 连不上」。
//   1 成文调用一直不回、总预算 9 秒到点：回答非空、不是「连不上」，含预取工具的数
//   2 预算还够（预取成文超时但剩余 ≥ 8 秒）时旧行为不变：这里用预算到点后才判，不单测
// 反证 D6040_MUT=a：撤掉「预算所剩无几时保留预取记录」（恒清）→ 1 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D6040_MUT || '';
const R = { a: [["!(ctx.preErr && ctx.preErr.code === 'LLM_BUDGET' && ctx.deadline - Date.now() < 8000)", "true"]] }[MUT];
const ai = load('cloudfunctions/ai/index.js', R ? { replace: R.map(x => ({ from: x[0], to: x[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
llm._setBudgetMs(9000);
llm._setModel(() => new Promise(() => {}));   // 永不返回，等总预算到点
(async () => {
  seed(S); S.ailogs = []; as('o-bT');
  const t0 = Date.now();
  const r = await ai.main({ action: 'assistant', question: '本月销售情况' }); const d = (r && r.data) || r || {};
  const txt = String(d.text || '');
  ok(txt.length > 0 && !/连不上/.test(txt) && /\d/.test(txt), '1 成文超时仍用已取到的数作答（' + txt.slice(0, 50).replace(/\n/g, '/') + '；' + (Date.now() - t0) + 'ms）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
