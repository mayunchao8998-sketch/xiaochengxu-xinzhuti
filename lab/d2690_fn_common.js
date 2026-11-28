// -*- coding: utf-8 -*-
// 成品工具演练公共：加载 index.js、aieval 种子、假模型调一次指定工具并取回工具结果
const path = require('path');
const REPO = path.join(__dirname, '..');
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(REPO + '/cloudfunctions/ai/llm.js');
const asst = require(REPO + '/cloudfunctions/ai/assistant.js');
let rec = { seen: [], n: 0 };
const fake = (call, args) => {
  rec = { seen: [], n: 0, calls: 0 };
  llm._setModel(async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    rec.calls++;
    p.messages.filter(m => m.role === 'tool').forEach(m => rec.seen.push(String(m.content || '')));
    const msg = rec.calls === 1 && call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: call, arguments: JSON.stringify(args || {}) } }] } : { role: 'assistant', content: '好的。' };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
};
// 以 who 的身份调一次 call(args)，返回工具结果（解析后的 JSON）；没权限时返回 {error}
const run = async (who, call, args, extra) => {
  seed(S); if (extra) extra(S);
  fake(call, args); as(who);
  const fin = await ai.main({ action: 'assistant', question: '测' + (call ? ' ' + call : '') });   // 问句点名这个工具＝本轮展开它（按需展开后，没点到的工具会先被请求重调）
  // 问1004 回考113b ②：成功空表（含缺参／越界追问）程序直出，不再把结果送回模型，rec.seen 为空——此时读最终回答，文字与表仍是工具产出的
  if (!rec.seen[0] && fin) { const fd = fin.data || fin; return { text: String(fd.text || fin.text || ''), table: fd.table || [], direct: true }; }
  let raw = String(rec.seen[0] || '').replace(/^[^\n]*\n/, '');
  // 问587：送模型的工具结果末尾会并进【口径】【篇幅】要求行（JSON 之后另起行）；只许剥这几类行（口径库、口径、篇幅、首句），其余多出来的字照旧解析失败
  const m = raw.match(/^([\s\S]*?\})((?:\n【(?:口径库|口径|篇幅|首句)】[^\n]*)*)\s*$/);
  if (m) raw = m[1];
  try { return JSON.parse(raw); } catch (e) { return raw ? { raw: raw } : { raw: raw, text: String((fin && fin.data && fin.data.text) || '') }; }   // 问1004 回考113b：成功空表程序直出，模型没再看到工具结果，取最终回答原文
};
// 直接问一句（走快路径或模型），返回 ai.main 的 data 和模型调用次数
const ask = async (who, q, call, args, extra) => {
  seed(S); if (extra) extra(S);
  fake(call, args); as(who);
  const r = await ai.main({ action: 'assistant', question: q });
  return { d: (r && r.data) || r || {}, model: rec.calls };
};
const T = (() => { let N = 0, M = 0; const ok = (c, m) => { N++; if (c) M++; console.log((c ? '通过 ' : '失败 ') + m); }; const end = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (N - M)); process.exit(N === M ? 0 : 1); }; return { ok, end }; })();
module.exports = { ai, llm, asst, S, as, seed, run, ask, fake, T, REPO };
