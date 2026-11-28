// -*- coding: utf-8 -*-
// d6041 · 问660：剩余预算不到 5 秒（MIN_CALL_MS）就不再开「校对重写」这类后续模型调用（真调 G12 末轮只剩 3.5 秒，开了必超时、白耗额度）。
//   场景同 d6010：成稿没写口径会触发重写；成稿那一步耗 5 秒、总预算 9 秒，剩约 4 秒。
//   1 模型只被调 2 次（取数一次、成稿一次），没有第三次（重写）
//   2 回答仍在（沿用成稿，不报连不上）
// 反证 D6041_MUT=a：把门槛改回 3000 毫秒 → 1 红。末行「共 N 项，通过 M，失败 K」。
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
const MUT = process.env.D6041_MUT || '';
const R = { a: [["ctx.deadline - Date.now() >= llm.REVISE_MIN_MS", "ctx.deadline - Date.now() >= 3000"], ["ctx.deadline - Date.now() < llm.REVISE_MIN_MS) { rvNoReply", "ctx.deadline - Date.now() < 3000) { rvNoReply"]] }[MUT];
const ai = load('cloudfunctions/ai/index.js', R ? { replace: R.map(x => ({ from: x[0], to: x[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
llm._setBudgetMs(9000);
let SEEN = 0;
llm._setModel(async p => {
  SEEN++;
  const uq = String(p.messages.filter(m => m.role === 'user').pop().content || '');
  let msg;
  if (/批次/.test(uq) && !p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] };
  else { await new Promise(r => setTimeout(r, 5000)); msg = { role: 'assistant', content: '好的。' }; }
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
(async () => {
  seed(S); S.ai_memory = []; S.ailogs = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; });
  as('o-sA'); await ai.main({ action: 'assistant', question: '记住我常问 Φ18×9000' }); S.ailogs = []; SEEN = 0;
  const r = await ai.main({ action: 'assistant', question: '螺纹钢的批次明细' }); const d = (r && r.data) || r || {};
  ok(SEEN === 2, '1 剩不到 5 秒不开重写，模型只调 2 次（实际 ' + SEEN + '）');
  ok(String(d.text || '').length > 0 && !/连不上/.test(String(d.text)), '2 回答仍在（' + String(d.text).slice(0, 40).replace(/\n/g, '/') + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
