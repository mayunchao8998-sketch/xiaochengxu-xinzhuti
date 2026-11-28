// -*- coding: utf-8 -*-
// d6052 · 问665：「违反原则重写」是旁路。剩余预算不到 REVISE_MIN_MS（9 秒）不开；够 9 秒才开，且开的那次可保留成稿兜底时不对冲（hedge=false），不再 12 秒后多发一份占通道。
//   场景同 d6041（成稿没写口径触发重写；成稿一步耗 5 秒）。
//   1 总预算 12 秒（成稿后剩约 7 秒）：模型只调 2 次  2 总预算 17 秒（剩约 12 秒）：调 3 次，重写那次 hedge 为 false  3 两种情况回答都在
// 反证 D6052_MUT=a：门槛改回 3000 → 1 红；D6052_MUT=b：重写照样对冲 → 2 红。末行「共 N 项，通过 M，失败 K」。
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
const MUT = process.env.D6052_MUT || '';
const R = MUT === 'a' ? [["ctx.deadline - Date.now() >= llm.REVISE_MIN_MS", "ctx.deadline - Date.now() >= 3000"], ["ctx.deadline - Date.now() < llm.REVISE_MIN_MS) { rvNoReply", "ctx.deadline - Date.now() < 3000) { rvNoReply"]]
  : MUT === 'b' ? [["hedge: rvFallback ? false : undefined", "hedge: undefined"]] : null;
const ai = load('cloudfunctions/ai/index.js', R ? { replace: R.map(x => ({ from: x[0], to: x[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
let HEDGES = [];
let SEEN = 0;
llm._setModel(async p => {
  SEEN++; HEDGES.push(p.hedge);
  const uq = String(p.messages.filter(m => m.role === 'user').pop().content || '');
  let msg;
  if (/批次/.test(uq) && !p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] };
  else { await new Promise(r => setTimeout(r, 5000)); msg = { role: 'assistant', content: '好的。' }; }
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
(async () => {
  seed(S); S.ai_memory = []; S.ailogs = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; });
  as('o-sA'); await ai.main({ action: 'assistant', question: '记住我常问 Φ18×9000' }); S.ailogs = []; SEEN = 0;
  llm._setBudgetMs(12000); HEDGES = [];
  let r = await ai.main({ action: 'assistant', question: '螺纹钢的批次明细' }); let d = (r && r.data) || r || {};
  const n1 = SEEN; const t1 = String(d.text || '');
  ok(n1 === 2, '1 总预算 12 秒、成稿后剩不到 15 秒：不开重写，模型调 2 次（实际 ' + n1 + '）');
  SEEN = 0; HEDGES = []; S.ailogs = [];
  llm._setBudgetMs(25000);   // 问872：重写门槛由 9 秒提到 15 秒（＝成文窗口），预算相应放到 25 秒，剩余仍够开
  r = await ai.main({ action: 'assistant', question: '螺纹钢的批次明细' }); d = (r && r.data) || r || {};
  ok(SEEN === 3 && HEDGES[2] === false, '2 总预算 25 秒、剩够 15 秒：开重写（共 ' + SEEN + ' 次），重写那次 hedge=' + HEDGES[2]);
  ok(t1.length > 0 && String(d.text || '').length > 0 && !/连不上/.test(t1 + String(d.text)), '3 两种情况回答都在');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
