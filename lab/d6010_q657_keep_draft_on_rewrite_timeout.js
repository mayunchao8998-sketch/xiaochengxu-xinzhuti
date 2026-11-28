// -*- coding: utf-8 -*-
// d6010 · 问657：成稿已过全部硬拦（数核准、verified），只剩首句口径这类软项违反，而「校对重写」那一步没拿到回复（超时）：沿用成稿并补口径，不整条作废。
//   场景同 d5918 的 2b（记住常看规格后问批次明细，成稿没写口径 → lead 违反），区别是第三次模型调用（重写）超时。
//   1 成稿保留（不是 FAIL_LINE），带「口径：」行；verified 不被拖成 false；回包没有 revFail
//   2 留痕：ailogs 有 reviseKept、calls 里有 reviseError（带 ms、left）
//   3 重写正常返回并过校对时仍采用重写稿（旧行为不变）
// 反证 D6010_MUT：a 撤沿用成稿（keepable 恒假）→ 1、2 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D6010_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const IDXR = { a: [["rvNoReply && RV.keepable(rv) && verified", "false && RV.keepable(rv) && verified"]] }[MUT];
const ai = load('cloudfunctions/ai/index.js', IDXR ? { replace: IDXR.map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
let SEEN = [], MODE = 'timeout';
llm._setModel(async p => {
  SEEN.push(p);
  const us = p.messages.filter(m => m.role === 'user'), uq = String((us[us.length - 1] || {}).content || '');
  const isRv = /上一版回答违反了下面的原则/.test(uq);
  if (isRv && MODE === 'timeout') { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; throw e; }
  let msg;
  if (isRv && MODE === 'good') msg = { role: 'assistant', content: '按常看的 Φ18×9000 算：批次明细见数格。' };
  else if (/批次/.test(uq) && !p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN.length, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] };
  else msg = { role: 'assistant', content: '好的。' };   // 成稿不写口径 → lead 违反
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q) => { SEEN = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
const reset = () => { seed(S); S.ai_memory = []; S.ailogs = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; }); };
(async () => {
  const RV = require(path.join(AI, 'revise.js'));
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  S.ailogs = [];
  MODE = 'timeout';
  const d = await ask('o-sA', '螺纹钢的批次明细');
  ok(String(d.text) !== RV.FAIL_LINE && /好的。/.test(String(d.text)) && /口径：/.test(String(d.text)), '1 重写超时：沿用成稿并补口径行（text ' + String(d.text).slice(0, 60).replace(/\n/g, '/') + '）');
  ok(d.revFail !== true && !(d.unverified || []).some(x => x === 'revise-fail'), '1b 回包没有 revFail、unverified 里没有 revise-fail');
  const lg = [].concat(S.ailogs || []).filter(x => x && x.action === 'assistant' && x.reviseKinds).pop();
  ok(!!lg && Array.isArray(lg.reviseKept) && lg.reviseKept.indexOf('lead') >= 0 && !lg.reviseFail, '2 留痕有 reviseKept、没有 reviseFail（' + (lg ? JSON.stringify(lg.reviseKept) : '无记录') + '）');
  const re = lg && (lg.calls || []).filter(c => c.reviseError).pop();
  ok(!!re && typeof re.ms === 'number' && typeof re.left === 'number', '2b 重写超时那条带耗时 ms 和剩余预算 left');
  reset(); await ask('o-sA', '记住我常问 Φ18×9000'); S.ailogs = [];
  MODE = 'good';
  const g = await ask('o-sA', '螺纹钢的批次明细');
  ok(/批次明细见数格/.test(String(g.text)) && !/好的。/.test(String(g.text)), '3 重写正常返回仍采用重写稿（text ' + String(g.text).slice(0, 40) + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
