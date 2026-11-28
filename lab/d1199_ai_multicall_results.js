// d1199 AI 评测 two-turn 抓到：模型一次发 5 个工具调用，chatTools 只执行前 3 个，却把 5 个调用原样写回对话；
// 下一步发给模型时有 2 个调用没有结果，Anthropic/OpenAI 风格接口都拒收（400），用户看到「AI 这会儿连不上」。
// 判据：每次发给模型的对话里，assistant 的每个 tool_call 后面都有对应的 tool 结果；超过 3 个时最终仍能正常回答。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
let fails = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) fails++; };
function orphans(messages) {
  const done = new Set(messages.filter(m => m.role === 'tool').map(m => m.tool_call_id));
  const out = [];
  messages.forEach(m => (m.tool_calls || []).forEach(c => { if (!done.has(c.id)) out.push(c.id); }));
  return out;
}
(async () => {
  for (const n of [5, 3, 1]) {
    let call = 0, bad = [];
    llm._setModel(async p => {
      call++;
      const o = orphans(p.messages); if (o.length) bad = bad.concat(o);
      const msg = call === 1
        ? { role: 'assistant', content: '', tool_calls: Array.from({ length: n }, (_, i) => ({ id: 'c' + i, type: 'function', function: { name: 'getStock', arguments: JSON.stringify({ spec: 'S' + i }) } })) }
        : { role: 'assistant', content: '查到了。' };
      return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
    });
    let ran = 0, r = null, err = '';
    try { r = await llm.chatTools({ system: '测', user: '库存', tools: [{ name: 'getStock', description: '', parameters: { type: 'object', properties: {} } }], runTool: async () => { ran++; return { text: '在库 120 吨' }; }, maxSteps: 6 }); }
    catch (e) { err = String(e.message || e); }
    ok(!bad.length, n + ' 个调用：发给模型的对话里没有缺结果的调用' + (bad.length ? '（缺 ' + bad.join(',') + '）' : ''));
    ok(r && r.text === '查到了。', n + ' 个调用：正常收尾' + (err ? '（' + err + '）' : ''));
    ok(ran === Math.min(n, 3), n + ' 个调用：实际执行 ' + ran + ' 个（上限 3 不变）');
  }
  // 问1029-06：同一步同工具同参数的重复调用只执行一次，但每个调用仍有 tool 响应（不留缺结果的调用）
  { let call = 0, seen = null, ran = 0;
    llm._setModel(async p => { call++; if (call === 1) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: Array.from({ length: 5 }, (_, i) => ({ id: 'd' + i, type: 'function', function: { name: 'getStock', arguments: '{}' } })) }]), usage: { total_tokens: 1 } }; seen = p.messages; return { text: '查到了。', messages: p.messages.concat([{ role: 'assistant', content: '查到了。' }]), usage: { total_tokens: 1 } }; });
    await llm.chatTools({ system: '测', user: '库存', tools: [{ name: 'getStock', description: '', parameters: { type: 'object', properties: {} } }], runTool: async () => { ran++; return { text: '在库 120 吨' }; }, maxSteps: 6 });
    ok(ran === 1, '5 个相同参数的调用：只执行 1 次（问1029-06 同步同参只查一次）');
    ok(seen && seen.filter(m => m.role === 'tool').length === 5, '5 个相同参数的调用：每个调用仍有 tool 响应'); }
  console.log(fails ? '\n结果：' + fails + ' 项不过' : '\n结果：全部通过');
  process.exit(fails ? 1 : 0);
})();
