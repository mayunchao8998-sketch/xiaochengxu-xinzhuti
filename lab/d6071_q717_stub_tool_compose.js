// -*- coding: utf-8 -*-
// d6071 · 问717 治慢（工具说明层）：成文类往返（无工具步、预取成文、收尾）送空壳工具占位。
//   依据：真调 217 次往返，同样 20 字成稿，带工具说明 3.6～4.5 秒、不带 15～21 秒（G10 同句：3.6 秒对 17.4 秒），无工具时模型长思考。
//   1 chatTools 无工具（预取成文）：真云端 generateText 的 tools 是空壳 answerInText 一个
//   2 有真工具：只发真工具，不夹空壳
//   3 模型去调空壳且没文字：回「直接文字回答」再问一次，拿第二次的文字；空壳调用不流到 runTool
//   4 连调两次空壳：不执行任何工具、按空回抛「模型返回为空」
//   5 步数用完的收尾往返也带空壳
//   6 演练假模型收到的 tools 仍是原样（空数组），空壳走 stubTool 字段；AI_NO_STUB=1 关掉后真通道也不发
// 撤修反证：m1 chatTools 不传 stub → 1、5、6 红；m2 stubOn 恒假 → 1、3、5 红；m3 去掉「再问一次」→ 3 红；m4 不去掉残留调用 → 4 红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok } = Q;
const L = require('./load');
const SDK = require('./stubs/wx-server-sdk.js');
const F = 'cloudfunctions/ai/llm.js';
const call = (name) => ({ id: 'c' + Math.random().toString(36).slice(2, 6), type: 'function', function: { name, arguments: '{}' } });
async function suite(mods) {
  const LL = L.load(F, mods);
  const seen = []; let script = [];
  SDK.ai = () => ({ createModel: () => ({ generateText: async input => {
    seen.push(JSON.parse(JSON.stringify(input)));
    const r = script.shift() || { text: '好' };
    const msg = r.calls ? { role: 'assistant', content: r.text || '', tool_calls: r.calls } : { role: 'assistant', content: r.text || '' };
    return { text: r.text || '', messages: input.messages.concat([msg]), usage: { total_tokens: 10 } };
  } }) });
  LL._setModel(null);
  const names = i => ((seen[i] && seen[i].tools) || []).map(t => t.function.name);
  const run = async (p, sc) => { seen.length = 0; script = sc; let ran = 0; try { const r = await LL.chatTools(Object.assign({ system: 's', user: 'u', runTool: async () => { ran++; return {}; } }, p)); return { r, ran }; } catch (e) { return { e, ran }; } };
  // 1 无工具
  let x = await run({ tools: [], maxSteps: 1 }, [{ text: '成稿' }]);
  ok(x.r && x.r.text === '成稿' && names(0).join() === 'answerInText', '1 无工具成文：tools=' + names(0).join());
  // 2 有真工具
  x = await run({ tools: [{ name: 'getStock', description: 'd', parameters: { type: 'object', properties: {} } }], maxSteps: 1 }, [{ text: '成稿' }]);
  ok(names(0).join() === 'getStock', '2 有真工具只发真工具：' + names(0).join());
  // 3 调空壳无文字 → 再问
  x = await run({ tools: [], maxSteps: 1 }, [{ calls: [call('answerInText')] }, { text: '第二次成稿' }]);
  ok(x.r && x.r.text === '第二次成稿' && seen.length === 2 && x.ran === 0 && seen[1].messages.some(m => m.role === 'tool'), '3 调空壳后再问一次拿文字（调用 ' + seen.length + ' 次，runTool ' + x.ran + ' 次）');
  // 4 连调两次空壳
  x = await run({ tools: [], maxSteps: 1 }, [{ calls: [call('answerInText')] }, { calls: [call('answerInText')] }]);
  ok(!!x.e && /返回为空/.test(String(x.e.message)) && x.ran === 0, '4 连调空壳按空回抛、不执行工具（' + (x.e && x.e.message) + '，runTool ' + x.ran + ' 次）');
  // 5 步数用完收尾
  x = await run({ tools: [{ name: 'getStock', description: 'd', parameters: { type: 'object', properties: {} } }], maxSteps: 1 }, [{ calls: [call('getStock')] }, { text: '收尾' }]);
  ok(x.r && x.r.text === '收尾' && names(1).join() === 'answerInText', '5 收尾往返带空壳：' + names(1).join());
  // 6 假模型通道
  const got = []; LL._setModel(p => { got.push(p); return { text: '好', messages: p.messages.concat([{ role: 'assistant', content: '好' }]), usage: { total_tokens: 1 } }; });
  await LL.chatTools({ system: 's', user: 'u', tools: [], maxSteps: 1, runTool: async () => ({}) });
  ok(got.length === 1 && (!got[0].tools || got[0].tools.length === 0) && got[0].stubTool && got[0].stubTool.function.name === 'answerInText', '6 假模型 tools 仍空、stubTool 带上');
  LL._setModel(null);
  process.env.AI_NO_STUB = '1';
  try { x = await run({ tools: [], maxSteps: 1 }, [{ text: '成稿' }]); ok(!seen[0].tools, '6b AI_NO_STUB=1 真通道不发空壳'); } finally { delete process.env.AI_NO_STUB; }
}
Q.seed();
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 chatTools 不传 stub', () => suite({ replace: [{ from: 'rawHedged(TEXT, msgs, { stub: true, tools,', to: 'rawHedged(TEXT, msgs, { tools,' }, { from: "{ stub: true, maxSteps: 1, deadline }", to: "{ maxSteps: 1, deadline }" }] }));
  await Q.proof('m2 stubOn 恒假', () => suite({ replace: [{ from: "const stubOn = opts => !!(opts && opts.stub) &&", to: "const stubOn = opts => false && !!(opts && opts.stub) &&" }] }));
  await Q.proof('m3 去掉再问一次', () => suite({ replace: [{ from: 'if (stubCalled(res) && !String((res && res.text) || \'\').trim()) {', to: 'if (false) {' }] }));
  await Q.proof('m4 不去掉残留调用', () => suite({ replace: [{ from: 'return stubCalled(res) ? unstub(res) : res;', to: 'return res;' }] }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6071 有 ' + bad + ' 处不对' : '\n✅ d6071 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
