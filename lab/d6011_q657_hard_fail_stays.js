// -*- coding: utf-8 -*-
// d6011 · 问657：硬拦不过的稿，重写超时仍走失败行（不放宽）。场景同 d6010（成稿不写口径＋重写超时），区别在成稿本身：
//   1 成稿带工具结果里没有的数（98765 吨，核数不过、verified 假）→ 仍出 FAIL_LINE，留痕 reviseFail、没有 reviseKept
//   2 成稿把固定口径说反（「先发货后收款」，policy 违反）→ 仍出 FAIL_LINE
//   3 重写拿到回复但仍违反（重写稿也不写口径）→ 仍出 FAIL_LINE（旧行为不变）
//   问666 ①（G08）改：1、3 手里有工具成品句＋数据行 → 出骨架答（程序写的文本，违规稿和编的数都不进正文）；2（policy）仍出 FAIL_LINE 不放宽
// 反证 D6011_MUT：a 撤成稿须过硬拦的条件 → 1 红；b 让口径说反也算可沿用 → 2 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D6011_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const IDXR = { a: [["rvNoReply && RV.keepable(rv) && verified && !(ctx.unverified || []).length && !ctx.fabKinds", "rvNoReply && RV.keepable(rv)"]] }[MUT];
const ai = load('cloudfunctions/ai/index.js', IDXR ? { replace: IDXR.map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
if (MUT === 'b') { const R0 = require(path.join(AI, 'revise.js')); R0.keepable = () => true; }
let SEEN = [], MODE = 'timeout', DRAFT = '好的。';
llm._setModel(async p => {
  SEEN.push(p);
  const us = p.messages.filter(m => m.role === 'user'), uq = String((us[us.length - 1] || {}).content || '');
  const isRv = /上一版回答违反了下面的原则/.test(uq);
  if (isRv && MODE === 'timeout') { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; throw e; }
  let msg;
  if (isRv && MODE === 'again') msg = { role: 'assistant', content: '还是没写口径。' };
  else if (/批次/.test(uq) && !p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN.length, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] };
  else msg = { role: 'assistant', content: DRAFT };   // 成稿不写口径 → lead 违反
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q) => { SEEN = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
const reset = () => { seed(S); S.ai_memory = []; S.ailogs = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; }); };
(async () => {
  const RV = require(path.join(AI, 'revise.js'));
  const one = async (draft, mode) => { reset(); await ask('o-sA', '记住我常问 Φ18×9000'); S.ailogs = []; DRAFT = draft; MODE = mode; const d = await ask('o-sA', '螺纹钢的批次明细'); const lg = [].concat(S.ailogs || []).filter(x => x && x.action === 'assistant' && x.reviseKinds).pop(); return { d, lg }; };
  const a = await one('好的。共 98765 吨。', 'timeout');
  ok(String(a.d.text) !== RV.FAIL_LINE && !/98765/.test(String(a.d.text)) && String(a.d.text).length > 20 && a.d.verified === false && !!a.lg && !a.lg.reviseKept, '1 成稿带无出处数＋重写超时：工具表行在手 → 骨架答（问666 ①，不再空出失败行）；98765 不进正文、仍标未核（text ' + String(a.d.text).slice(0, 30) + '）');
  const b = await one('先发货后收款就行。', 'timeout');
  ok(String(b.d.text) === RV.FAIL_LINE && !!b.lg && !b.lg.reviseKept && Array.isArray(b.lg.reviseFail), '2 成稿口径说反＋重写超时 → 失败行（text ' + String(b.d.text).slice(0, 30) + '）');
  const c = await one('好的。', 'again');
  ok(String(c.d.text) !== RV.FAIL_LINE && !/还是没写口径/.test(String(c.d.text)) && String(c.d.text).length > 20 && !!c.lg && !c.lg.reviseKept, '3 重写拿到回复但仍违反（软类 lead）：工具表行在手 → 骨架答（问666 ①）；模型的违规稿不进正文');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
