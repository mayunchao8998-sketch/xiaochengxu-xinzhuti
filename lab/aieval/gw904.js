// -*- coding: utf-8 -*-
// 问904 验收脚本共用：把 llm 的模型口接到真网关（key 只从环境变量进，不打印不落盘）；stub 口：一律按总预算超时，用来出「程序兜底标准答案」。
'use strict';
const path = require('path');
const L = require('./limits');
function installReal(llm, think) {
  if (process.env.REPLAY_DRY) { installStub(llm); return { calls: 0, gms: 0, errs: 0, err1: '' }; }   // 空跑：只验脚本接线，不连网关
  const G = require('./surfaces/_lib/model').gatewayInfo();
  const st = { calls: 0, gms: 0, errs: 0, err1: '' };
  llm._setModel(async p => {
    st.calls++;
    const body = { model: G.model, messages: L.clampMessages(p.messages).messages };
    if (p.tools && p.tools.length) body.tools = p.tools; else if (p.stubTool) body.tools = [p.stubTool];
    if (p.temperature != null) body.temperature = p.temperature;
    if (!p.thinkOn) { if (think === 'none' || think === 'both') body.reasoning_effort = 'none'; if (think === 'disabled' || think === 'both') body.thinking = { type: 'disabled' }; }
    const t0 = Date.now(); let r, j;
    try { r = await fetch(G.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: G.auth() }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); j = await r.json(); }
    catch (e) { st.errs++; st.err1 = String((e && e.message) || e).slice(0, 60); throw e; }
    st.gms += Date.now() - t0;
    if (!r.ok) { st.errs++; st.err1 = 'API ' + r.status; throw new Error('API ' + r.status); }
    const m = ((j.choices || [])[0] || {}).message || {};
    const text = String(m.content || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
    const msg = m.tool_calls && m.tool_calls.length ? { role: 'assistant', content: text, tool_calls: m.tool_calls } : { role: 'assistant', content: text };
    return { text, messages: p.messages.concat([msg]), usage: { total_tokens: (j.usage && j.usage.total_tokens) || 0 } };
  });
  return st;
}
function installStub(llm) {
  llm._setModel(async () => { const e = new Error('模型调用超时（标准答案出题口）'); e.code = 'LLM_BUDGET'; throw e; });
}
// 回答里的「数」：去掉日期（含年）、1～2 位整数（序号、几笔）、问句里自带的数；千分位去逗号
function numsOf(text, q) {
  const inQ = new Set((String(q || '').match(/\d+(?:\.\d+)?/g) || []));
  const t = String(text || '').replace(/\d{4}[-/.年]\d{1,2}([-/.月]\d{1,2}日?)?/g, ' ').replace(/\d{1,2}[-/月]\d{1,2}日?/g, ' ').replace(/(\d),(?=\d{3})/g, '$1');
  const out = new Set();
  (t.match(/\d+(?:\.\d+)?/g) || []).forEach(x => { if (inQ.has(x)) return; if (/^\d{1,2}$/.test(x)) return; out.add(String(Number(x))); });
  return out;
}
module.exports = { installReal, installStub, numsOf };
