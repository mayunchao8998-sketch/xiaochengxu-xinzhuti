// d2763 问088 L121：同一工具同一参数重复调用时立即收尾，不耗满 4 步
//  反证：D2763_MUT=no_stop 把「全是重复就 break」去掉 → 步数断言变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const load = require('./load');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
let fails = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) fails++; };
const T = [{ name: 'a', description: '', parameters: { type: 'object', properties: {} } }, { name: 'b', description: '', parameters: { type: 'object', properties: {} } }];
const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
(async () => {
  // 1 第二步和第一步完全一样：收尾，不再跑第 3、4 步
  let n = 0, ran = 0, closing = null;
  llm._setModel(async p => {
    n++;
    if (p.tools === undefined && p.messages && /不要再调用工具/.test(JSON.stringify(p.messages.slice(-1)))) { closing = true; return { text: '收尾', usage: { total_tokens: 1 } }; }
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [call('c' + n, 'a', { x: 1, y: 2 })] }]), usage: { total_tokens: 1 } };
  });
  const r1 = await llm.chatTools({ system: 's', user: 'u', tools: T, maxSteps: 4, runTool: async () => { ran++; return { ok: true }; } });
  ok(r1.text === '收尾' && closing, '1 重复后走收尾');
  ok(n === 3, '1 模型只被调 3 次（两步工具＋一次收尾），不是 5 次（' + n + '）');
  // 2 键序不同也算重复
  n = 0; ran = 0;
  llm._setModel(async p => {
    n++;
    if (/不要再调用工具/.test(JSON.stringify(p.messages.slice(-1)))) return { text: '收尾', usage: { total_tokens: 1 } };
    const args = n === 1 ? { x: 1, y: 2 } : { y: 2, x: 1 };
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [call('c' + n, 'a', args)] }]), usage: { total_tokens: 1 } };
  });
  await llm.chatTools({ system: 's', user: 'u', tools: T, maxSteps: 4, runTool: async () => ({ ok: true }) });
  ok(n === 3, '2 键序不同的同参数也算重复（' + n + '）');
  // 3 参数不同、或工具不同，照常往下走
  n = 0;
  llm._setModel(async p => {
    n++;
    if (/不要再调用工具/.test(JSON.stringify(p.messages.slice(-1)))) return { text: '收尾', usage: { total_tokens: 1 } };
    if (n >= 3) return { text: '直接答', usage: { total_tokens: 1 } };
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [call('c' + n, n % 2 ? 'a' : 'b', { x: 1 })] }]), usage: { total_tokens: 1 } };
  });
  const r3 = await llm.chatTools({ system: 's', user: 'u', tools: T, maxSteps: 4, runTool: async () => ({ ok: true }) });
  ok(n === 3 && r3.text === '直接答' && r3.steps.length === 2, '3 参数相同但工具不同：不算重复，模型接着自己答（' + n + '）');
  n = 0;
  llm._setModel(async p => {
    n++;
    if (/不要再调用工具/.test(JSON.stringify(p.messages.slice(-1)))) return { text: '收尾', usage: { total_tokens: 1 } };
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [call('c' + n, 'a', { page: n })] }]), usage: { total_tokens: 1 } };
  });
  await llm.chatTools({ system: 's', user: 'u', tools: T, maxSteps: 4, runTool: async () => ({ ok: true }) });
  ok(n === 5, '3 换参数（翻页）：照常跑满（' + n + '）');
  // 4 一步里既有重复又有新的：继续
  n = 0;
  llm._setModel(async p => {
    n++;
    if (/不要再调用工具/.test(JSON.stringify(p.messages.slice(-1)))) return { text: '收尾', usage: { total_tokens: 1 } };
    if (n >= 3) return { text: '直接答', usage: { total_tokens: 1 } };
    const cs = n === 1 ? [call('c1', 'a', { x: 1 })] : [call('c2', 'a', { x: 1 }), call('c3', 'b', { z: 9 })];
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: cs }]), usage: { total_tokens: 1 } };
  });
  const r4 = await llm.chatTools({ system: 's', user: 'u', tools: T, maxSteps: 4, runTool: async () => ({ ok: true }) });
  ok(r4.text === '直接答', '4 一步里有新调用：不提前收尾，模型自己答');
  console.log(fails ? '失败 ' + fails : '全部通过');
  process.exit(fails ? 1 : 0);
})();
