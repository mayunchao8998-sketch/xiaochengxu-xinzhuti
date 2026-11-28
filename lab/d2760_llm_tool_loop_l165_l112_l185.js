// d2760 问088 L165／L112／L156／L185：llm.chatTools 工具环
//  L165 超过 3 个的调用写回对话并各回「未执行」，不执行、不进 steps
//  L112／L156 工具失败带下一步：参数类限重试一次，其余换查法或如实说查不了；「查询失败：」前缀不变
//  L185 一次对话里工具结果总量封顶：单个 ≤6000、总量 ≤24000，用尽后每个只给摘要（合法 JSON、标 truncated）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
let fails = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) fails++; };
const mkCall = (id, name) => ({ id, type: 'function', function: { name: name || 't', arguments: JSON.stringify({ k: id }) } });
const T = [{ name: 't', description: '', parameters: { type: 'object', properties: {} } }];
(async () => {
  // 1 L165
  let n = 0, seen = null, ran = 0;
  llm._setModel(async p => { n++; if (n === 1) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [1, 2, 3, 4, 5].map(i => mkCall('c' + i)) }]), usage: { total_tokens: 1 } }; seen = p.messages; return { text: '好', usage: { total_tokens: 1 } }; });
  const r1 = await llm.chatTools({ system: 's', user: 'u', tools: T, runTool: async () => { ran++; return { ok: true }; } });
  const toolMsgs = seen.filter(m => m.role === 'tool');
  ok(ran === 3 && r1.steps.length === 3, '1 只执行前 3 个，steps 只记 3 条（执行 ' + ran + '、steps ' + r1.steps.length + '）');
  ok(toolMsgs.length === 5, '1 五个调用都有 tool 响应（' + toolMsgs.length + '）');
  ok(toolMsgs.slice(3).every(m => /未执行/.test(m.content)) && toolMsgs.slice(0, 3).every(m => !/未执行/.test(m.content)), '1 后两个回「未执行」，前三个是真结果');
  // 2 L112／L156
  ok(llm.failResult(new Error('日期格式不对')).next.indexOf('只重试一次') >= 0, '2 参数类错误：明确只重试一次');
  const f2 = llm.failResult(new Error('库连不上'));
  ok(/^查询失败：库连不上/.test(f2.error) && f2.ok === false && /如实告诉用户/.test(f2.next), '2 其他错误：前缀不变，next 让模型换查法或如实说查不了');
  ok(llm.failResult(new Error('x'.repeat(200))).error.length <= '查询失败：'.length + 60, '2 原因仍截 60 字');
  n = 0; seen = null;
  llm._setModel(async p => { n++; if (n === 1) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [mkCall('c1')] }]), usage: { total_tokens: 1 } }; seen = p.messages; return { text: '好', usage: { total_tokens: 1 } }; });
  const r2 = await llm.chatTools({ system: 's', user: 'u', tools: T, runTool: async () => { throw new Error('参数不合法'); } });
  ok(/只重试一次/.test(seen.find(m => m.role === 'tool').content) && /^查询失败：/.test(r2.steps[0].result.error), '2 抛错后模型看到的结果里带下一步');
  // 3 L185
  const big = i => ({ ok: true, rows: Array.from({ length: 400 }, (_, k) => ({ k, name: '规格' + i + '-' + k, w: 12.5 })) });
  const one = JSON.stringify(big(0)).length;
  n = 0; seen = null;
  llm._setModel(async p => { n++; if (n <= 3) return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [mkCall('a' + n), mkCall('b' + n), mkCall('c' + n)].map((c, j) => Object.assign(c, { function: { name: 't' + j, arguments: JSON.stringify({ r: n }) } })) }]), usage: { total_tokens: 1 } }; seen = p.messages; return { text: '好', usage: { total_tokens: 1 } }; });
  const tools3 = [0, 1, 2].map(j => ({ name: 't' + j, description: '', parameters: { type: 'object', properties: {} } }));
  await llm.chatTools({ system: 's', user: 'u', tools: tools3, maxSteps: 4, runTool: async (name, a) => big(Math.random()) });
  const tm = seen.filter(m => m.role === 'tool').map(m => m.content);
  const total = tm.reduce((a, c) => a + c.length, 0);
  ok(one > 6000 && tm.length === 9, '3 前提：单个原始结果 ' + one + ' 字 > 6000，共 9 个结果');
  const full = tm.filter(c => c.length > llm.TOOL_STUB), stubs = tm.filter(c => c.length <= llm.TOOL_STUB);
  ok(full.reduce((a, c) => a + c.length, 0) <= llm.TOTAL_MAX && stubs.length >= 1, '3 有内容的结果合计 ' + full.reduce((a, c) => a + c.length, 0) + ' ≤ 总上限 ' + llm.TOTAL_MAX + '，其余 ' + stubs.length + ' 个只给空壳（总 ' + total + '）');
  ok(tm.every(c => { try { JSON.parse(c); return true; } catch (e) { return false; } }), '3 每条都是合法 JSON');
  ok(tm[0].length > 4000 && tm[0].length <= 6000, '3 前面的结果仍给足（' + tm[0].length + '）');
  ok(tm[tm.length - 1].length <= llm.TOOL_STUB && /"truncated":true/.test(tm[tm.length - 1]), '3 总量用尽后，最后一个只给空壳并标 truncated（' + tm[tm.length - 1].length + '）');
  const c15 = llm.toolContent(big(1), 1500);
  ok(c15.length <= 1500 && JSON.parse(c15).truncated === true, '3 toolContent(结果, 1500) 合法 JSON、≤1500 字、标 truncated');
  ok(llm.toolContent({ a: 1 }, 10) === '{"a":1}', '3 不超长原样返回');
  console.log(fails ? '\n结果：' + fails + ' 项不过' : '\n结果：全部通过');
  process.exit(fails ? 1 : 0);
})();
