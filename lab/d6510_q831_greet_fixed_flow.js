// -*- coding: utf-8 -*-
// d6510 · 问831：①整句问候（你好／您好／晚上好…）走固定流程：不调模型、问候带姓名、说清能帮什么；不再被「去客套」剥成「马芸超。」
//   ②「出库情况」长回答（超篇幅）遇上校对重写超时：不得出现「没有通过校对，我先不报」而数格还在（文字与数矛盾）；要么成稿/骨架带数，要么不带数
//   ③「谢谢」这类不是问候的短句不走固定流程（仍交模型）
// 反证 D6510_MUT：a 撤问候固定流程（GREET_ONLY 恒不中）→ 1、2 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D6510_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const IDXR = { a: [["asst.greetReply(me, q0)", "''"]] }[MUT];
const ai = load('cloudfunctions/ai/index.js', IDXR ? { replace: IDXR.map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const RV = require(path.join(AI, 'revise.js'));
let CALLS = 0, MODE = 'greet';
const LONG = '按车明细如下：\n' + Array.from({ length: 30 }, (_, i) => '第' + (i + 1) + '车 甲家客户有限公司 30.000 吨').join('\n') + '\n另外预计下月多出 777.5 吨。';
llm._setModel(async p => {
  CALLS++;
  const us = p.messages.filter(m => m.role === 'user'), uq = String((us[us.length - 1] || {}).content || '');
  if (/上一版回答违反了下面的原则/.test(uq)) { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; throw e; }
  let msg;
  if (MODE === 'greet') msg = { role: 'assistant', content: '好的。' };
  else if (!p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getOutbound', arguments: '{}' } }] };
  else msg = { role: 'assistant', content: LONG };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q, mode) => { CALLS = 0; MODE = mode || 'greet'; seed(S); S.ailogs = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  for (const [who, nm] of [['o-a', '运维'], ['o-bT', '总经理'], ['o-sA', '业务甲'], ['o-k', '库管'], ['o-p', '物采'], ['o-g', '甲家客户']]) {
    for (const q of ['你好', '您好！', '晚上好']) {
      const d = await ask(who, q);
      const t = String(d.text || '');
      ok(CALLS === 0 && t.indexOf('，' + nm + '。') > 0 && /我可以帮您：/.test(t) && t.indexOf(q.replace(/！/g, '')) === 0, '1 ' + who + ' 「' + q + '」：不调模型、问候带姓名、说清能帮什么（' + t.slice(0, 24) + '）');
    }
  }
  { const d = await ask('o-a', '谢谢'); ok(CALLS >= 1, '3 「谢谢」不是问候，仍交模型（调用 ' + CALLS + ' 次）'); }
  for (const who of ['o-a', 'o-bT', 'o-bE']) {
    const d = await ask(who, '出库情况', 'out');
    const t = String(d.text || '');
    const blocked = t === RV.FAIL_LINE || /先不报/.test(t);
    ok(t.length > 0 && !(blocked && ((d.cells || []).length || (d.table || []).length)), '2 ' + who + ' 出库情况：重写超时，没有「不报」配着数格（text ' + t.slice(0, 20).replace(/\n/g, ' ') + '，数格 ' + (d.cells || []).length + '，表 ' + (d.table || []).length + '）');
    ok(!blocked, '2b ' + who + ' 出库情况：不落到「没有通过校对」（骨架或成稿带数）');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
