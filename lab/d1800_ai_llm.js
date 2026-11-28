// d1800 · ai/llm.js：①多余 tool_calls 不留悬空 ②工具抛错不拖垮 ③结果超长按条数砍成合法 JSON ④收尾用量计入 ⑥总预算到点按失败
// 正向：本仓代码全绿；反证：REVERT=1 载入 07c8783c 旧版，必须有红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const { req, mk } = require('./d1800_base');
const { ok, done } = mk();
(async () => {
  const llm = req('cloudfunctions/ai/llm.js');
  const mkCall = (id, name) => ({ id, type: 'function', function: { name, arguments: '{}' } });
  // 1. 一步 5 个调用：写回对话的 tool_calls 数 == 随后 tool 消息数
  let seen = null, n = 0;
  llm._setModel(async p => {
    n++;
    if (n === 1) { const m = { role: 'assistant', content: '', tool_calls: [1, 2, 3, 4, 5].map(i => mkCall('c' + i, 't')) }; return { messages: p.messages.concat([m]), usage: { total_tokens: 10 } }; }
    seen = p.messages; return { text: '好', usage: { total_tokens: 5 } };
  });
  await llm.chatTools({ system: 's', user: 'u', tools: [{ name: 't', description: '', parameters: {} }], runTool: async () => ({ ok: true }) });
  const asst = seen.find(m => m.role === 'assistant' && m.tool_calls);
  const toolIds = seen.filter(m => m.role === 'tool').map(m => m.tool_call_id);
  ok(asst && asst.tool_calls.every(c => toolIds.includes(c.id)), '1 每个写回的 tool_call 都有 tool 响应（无悬空）');
  // 2. runTool 抛错
  n = 0; seen = null;
  llm._setModel(async p => { n++; if (n === 1) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [mkCall('c1', 't')] }]), usage: { total_tokens: 1 } }; seen = p.messages; return { text: '如实告知', usage: { total_tokens: 1 } }; });
  let r2 = null, thrown = null;
  try { r2 = await llm.chatTools({ system: 's', user: 'u', tools: [], runTool: async () => { throw new Error('库连不上'); } }); } catch (e) { thrown = e; }
  ok(!thrown && r2 && r2.text === '如实告知', '2 工具抛错整轮不崩，模型照常收尾');
  ok(r2 && r2.steps[0] && r2.steps[0].result && r2.steps[0].result.ok === false && /^查询失败：/.test(r2.steps[0].result.error), '2 工具结果为 {ok:false,error:"查询失败：…"}');
  // 3. 超长截断
  const big = { ok: true, rows: Array.from({ length: 800 }, (_, i) => ({ i, name: '规格' + i, w: 12.5 })) };
  n = 0; seen = null;
  llm._setModel(async p => { n++; if (n === 1) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [mkCall('c1', 't')] }]), usage: { total_tokens: 1 } }; seen = p.messages; return { text: 'x', usage: { total_tokens: 1 } }; });
  await llm.chatTools({ system: 's', user: 'u', tools: [], runTool: async () => big });
  const tm = seen.find(m => m.role === 'tool').content;
  let parsed = null; try { parsed = JSON.parse(tm); } catch (e) {}
  ok(!!parsed, '3 超长工具结果仍是合法 JSON');
  ok(parsed && parsed.truncated === true && parsed.total === 800 && parsed.shown > 0 && parsed.shown < 800 && parsed.rows.length === parsed.shown, '3 带 truncated/total/shown 且条数一致');
  // 4. 收尾用量：maxSteps=1 且模型一直调工具 → 收尾那次的 100 要计入
  n = 0;
  llm._setModel(async p => { n++; if (p.tools && p.tools.length) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [mkCall('c' + n, 't')] }]), usage: { total_tokens: 10 } }; return { text: '收尾', usage: { total_tokens: 100 } }; });
  const r4 = await llm.chatTools({ system: 's', user: 'u', maxSteps: 1, tools: [{ name: 't', description: '', parameters: {} }], runTool: async () => ({}) });
  ok(r4.usage.total_tokens === 110, '4 收尾调用的用量计入（110）实得 ' + r4.usage.total_tokens);
  // 6. 总预算
  if (llm._setBudgetMs) llm._setBudgetMs(80); else ok(false, '6 无预算开关（旧版）');
  llm._setModel(() => new Promise(res => setTimeout(() => res({ text: 'late' }), 600)));
  const t0 = Date.now(); let e6 = null;
  try { await llm.chat({ system: 's', user: 'u' }); } catch (e) { e6 = e; }
  ok(!!e6 && Date.now() - t0 < 400, '6 模型挂起时按预算到点失败（' + (Date.now() - t0) + 'ms）');
  ok(!!e6 && e6.code === 'LLM_BUDGET', '6 失败码 LLM_BUDGET');
  done('d1800');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
