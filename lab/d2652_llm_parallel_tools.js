// d2652 · 清单 16：一个问题同时查多处——工具调用并发。
// 一步里多个不同工具同时起跑，同一个工具的多个调用仍按先后串行；steps、写回对话的 tool 消息、outs（出处）一律按调用顺序，不按谁先返回；
// 一个调用抛错只影响它自己那格；单个调用走原来的串行路径。
// 反证：D2652_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：serial／no_sort／same_par／no_hook）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2652_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const LLM_MUT = {
  serial: [['if (prep.length > 1 && p.parallel !== false) {', 'if (false) {']],
  same_par: [['const prev = tailByName[it.name];', 'const prev = null;']]
};
const LP = path.join(AI, 'llm.js');
const llm = LLM_MUT[MUT] ? (() => { const mm = load('cloudfunctions/ai/llm.js', { replace: LLM_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); const ex = mm.exports || mm; require.cache[LP] = { id: LP, filename: LP, loaded: true, exports: ex, children: [], paths: [] }; return ex; })() : require(LP);
const IDX_MUT = {
  no_sort: [['.sort((x, y) => ((x.o.seq === undefined ? -1 : x.o.seq) - (y.o.seq === undefined ? -1 : y.o.seq)) || x.idx - y.idx)', '']],
  no_hook: [['runTool, runBatch, normArgs', 'runTool, normArgs']]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const asst = require(path.join(AI, 'assistant.js'));
const flush = () => new Promise(r => setImmediate(r));
const defer = () => { let res; const p = new Promise(r => { res = r; }); return { p, res }; };
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
(async () => {
  // ---- A 单元：llm.chatTools ----
  const run = async (callsSpec, tools) => {
    let step = 0; const seenMsgs = [];
    llm._setModel(async p => {
      step++; seenMsgs.push(p.messages.slice());
      const msg = step === 1 ? { role: 'assistant', content: '', tool_calls: callsSpec.map((c, i) => tc('c' + i, c.name, c.args)) } : { role: 'assistant', content: '完。' };
      return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
    });
    return { r: await llm.chatTools(Object.assign({ system: 's', user: 'u', tools: [], maxSteps: 3 }, tools)), seenMsgs };
  };
  // A1 两个不同工具：都起跑后才放行；后一个先返回
  { const gate = { a: defer(), b: defer() }; const log = []; let inflight = 0, maxIn = 0;
    const runTool = async (name) => { log.push('start ' + name); inflight++; maxIn = Math.max(maxIn, inflight); const v = await gate[name].p; inflight--; log.push('end ' + name); return { v: name, t: v }; };
    const pr = run([{ name: 'a' }, { name: 'b' }], { runTool });
    await flush();
    ok(log.join() === 'start a,start b' && maxIn === 2, '1 两个不同工具同时起跑（先后：' + log.join() + '，同时在途 ' + maxIn + '）');
    gate.b.res(2); await flush(); gate.a.res(1);
    const { r, seenMsgs } = await pr;
    ok(r.steps.map(s => s.tool).join() === 'a,b' && log.slice(2).join() === 'end b,end a', '1 b 先返回、a 后返回，steps 仍按调用顺序 a,b（返回顺序 ' + log.slice(2).join() + '）');
    const toolMsgs = seenMsgs[1].filter(m => m.role === 'tool');
    ok(toolMsgs.map(m => m.tool_call_id).join() === 'c0,c1' && /"v":"a"/.test(toolMsgs[0].content) && /"v":"b"/.test(toolMsgs[1].content), '1 写回对话的 tool 消息按调用顺序、各配各的调用号'); }
  // A2 同名两个调用：串行
  { const g1 = defer(); const log = []; let inflight = 0, maxIn = 0; let n = 0;
    const runTool = async (name) => { const k = ++n; log.push('start ' + name + k); inflight++; maxIn = Math.max(maxIn, inflight); if (k === 1) await g1.p; inflight--; log.push('end ' + name + k); return { k }; };
    const pr = run([{ name: 'a' }, { name: 'a', args: { x: 1 } }], { runTool });
    await flush();
    ok(log.join() === 'start a1' && maxIn === 1, '2 同一个工具的两次调用：第二次等第一次（' + log.join() + '）');
    g1.res(); const { r } = await pr;
    ok(log.join() === 'start a1,end a1,start a2,end a2' && r.steps.map(s => s.result.k).join() === '1,2', '2 先后串行，结果仍是 1,2'); }
  // A3 三个：a、b、a — a 的两次串行，b 与第一个 a 并发
  { const g = defer(); const log = []; let n = 0;
    const runTool = async (name) => { const k = ++n; log.push('start ' + name + k); if (name === 'b') await g.p; log.push('end ' + name + k); return { name, k }; };
    const pr = run([{ name: 'a' }, { name: 'b' }, { name: 'a', args: { y: 1 } }], { runTool });
    await flush();
    ok(/start b2/.test(log.join()) && log.indexOf('start a3') > log.indexOf('end a1') && log.indexOf('end b2') < 0, '3 异名并发、同名串行混合（' + log.join() + '）');
    g.res(); const { r } = await pr;
    ok(r.steps.map(s => s.tool).join() === 'a,b,a', '3 steps 按调用顺序 a,b,a'); }
  // A4 抛错：只影响自己那格
  { const runTool = async (name) => { if (name === 'bad') throw new Error('炸了'); return { fine: name }; };
    const { r } = await run([{ name: 'ok1' }, { name: 'bad' }, { name: 'ok2' }], { runTool });
    ok(r.steps.length === 3 && r.steps[1].result.ok === false && /炸了/.test(r.steps[1].result.error) && r.steps[0].result.fine === 'ok1' && r.steps[2].result.fine === 'ok2', '4 一个调用抛错：只那一格是失败结果，其余照常且顺序不乱'); }
  // A5 单个调用：走串行路径（不调 runBatch 钩子）
  { let hooked = 0; const runTool = async () => ({ one: 1 });
    const { r } = await run([{ name: 'a' }], { runTool, runBatch: async fns => { hooked++; return Promise.all(fns.map(f => f())); } });
    ok(hooked === 0 && r.steps.length === 1 && r.steps[0].result.one === 1, '5 只有一个调用：不进并发路径（钩子调用 ' + hooked + ' 次）'); }
  // ---- B 整链：线上 index.js ----
  seed(S);
  const origAnswer = asst.answer;
  let stockDone = defer(), priceStarted = defer(), overlap = false, stockPending = false;
  asst.answer = async function (me, intent, args, today, env) {
    if (intent === 'stock') { stockPending = true; await Promise.race([priceStarted.p, new Promise(r => setTimeout(r, 1500))]); const x = await origAnswer.apply(this, arguments); stockPending = false; stockDone.res(); return x; }
    if (intent === 'guidePrice') { overlap = stockPending; priceStarted.res(); return origAnswer.apply(this, arguments); }
    return origAnswer.apply(this, arguments);
  };
  let step = 0;
  llm._setModel(async p => {
    step++;
    const hasTool = p.messages.some(m => m.role === 'tool');
    const msg = !hasTool ? { role: 'assistant', content: '', tool_calls: [tc('s1', 'getStock', {}), tc('s2', 'getPrices', {})] } : { role: 'assistant', content: '好的。' };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  as('o-sA');
  let r0 = await ai.main({ action: 'assistant', question: '把 Φ16 的库存和挂牌价一起看看' }); const d = (r0 && r0.data) || r0 || {};
  ok(overlap === true, '6 线上：库存还没查完，挂牌价已经开始查（并发）');
  ok((d.steps || []).map(s => s.tool).join() === 'getStock,getPrices', '6 库存后返回，出处记录（steps）仍按调用顺序 getStock,getPrices（实际 ' + (d.steps || []).map(s => s.tool).join() + '）');
  ok(String(d.intent) === 'getStock,getPrices', '6 留痕意图按调用顺序（' + d.intent + '）');
  // 7 两个人同时问：互不串
  stockDone = defer(); priceStarted = defer(); overlap = false; stockPending = false; step = 0;
  const askAs = async (who, q) => { as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
  const [dA, dT] = [await askAs('o-sA', '把 Φ16 的库存和挂牌价一起看看'), await askAs('o-bT', '把 Φ16 的库存和挂牌价一起看看')];
  ok((dA.steps || []).map(s => s.tool).join() === 'getStock,getPrices' && (dT.steps || []).map(s => s.tool).join() === 'getStock,getPrices', '7 前后两个人的调用记录各是各的（' + (dA.steps || []).length + '、' + (dT.steps || []).length + ' 步）');
  asst.answer = origAnswer;
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
