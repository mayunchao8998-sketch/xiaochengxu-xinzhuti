// d2654 · 清单 23：快慢思考的路由决定。查数走快；分析、比对、研判、多单核对走慢。
// 只做路由决定：混元快慢思考的参数名在仓库里查不到，真调用不发该字段（不猜参数名）；决定记进留痕并随 chatTools 传到 raw。
// 反证：D2654_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：all_fast／no_multi／no_pass／no_log）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const fs = require('fs');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2654_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const TP = path.join(AI, 'think.js');
const TH_MUT = {
  all_fast: [["if (SLOW.test(t)) return { mode: 'slow', why: 'analysis' };", '']],
  no_multi: [["if (MULTI_DOC.test(t)) return { mode: 'slow', why: 'multi-doc' };", '']]
};
if (TH_MUT[MUT]) { const mm = load('cloudfunctions/ai/think.js', { replace: TH_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[TP] = { id: TP, filename: TP, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const LP = path.join(AI, 'llm.js');
if (MUT === 'no_pass') { const mm = load('cloudfunctions/ai/llm.js', { replace: [{ from: ', deadline, think: p.think });', to: ', deadline });' }] }); require.cache[LP] = { id: LP, filename: LP, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const ai = load('cloudfunctions/ai/index.js', MUT === 'no_log' ? { replace: [{ from: 'output: clip(res.text, 2000), think: ctx.think,', to: 'output: clip(res.text, 2000),' }] } : undefined);
const llm = require(LP);
const TK = require(TP);
const D = (q, h) => TK.decide(q, !!h).mode;
(async () => {
  [['Φ25 的库存怎么样', 'fast'], ['今天的挂牌价', 'fast'], ['我的计划到哪了', 'fast'], ['待开票有几单', 'fast'],
   ['帮我对比一下三级螺纹和盘螺的价差', 'slow'], ['这批为什么亏了', 'slow'], ['分析一下本月毛利', 'slow'], ['核对 XS20261018001 和 XS20261018002 两单的重量', 'slow'], ['XS20261018001 和 XS20261018002 的重量', 'slow'], ['XS20261018001 的重量', 'fast'], ['要不要现在降价出库', 'slow'], ['发货表和结算单对不上，差多少', 'slow']
  ].forEach(([q, want]) => ok(D(q) === want, '1 「' + q + '」→ ' + D(q) + '（应 ' + want + '）'));
  ok(D('') === 'fast' && D(null) === 'fast' && D(undefined, true) === 'fast', '1 空问句按快');
  seed(S);
  let SEEN = [];
  llm._setModel(async p => { SEEN.push(p.think); const hasTool = p.messages.some(m => m.role === 'tool'); const msg = hasTool ? { role: 'assistant', content: '好的。' } : { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getStock', arguments: '{}' } }] }; return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } }; });
  const ask = async (who, q) => { SEEN = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
  await ask('o-sA', 'Φ25 的库存怎么样');
  ok(SEEN.length >= 1 && SEEN.every(x => x === 'fast'), '2 线上：查数问法每一步都带 fast（' + SEEN.join() + '）');
  await ask('o-sA', 'Φ25 的库存和 Φ16 对比一下哪个更划算');
  ok(SEEN.length >= 1 && SEEN.every(x => x === 'slow'), '2 线上：对比问法每一步都带 slow（' + SEEN.join() + '）');
  const lg = (S.ailogs || []).filter(r => (r.calls || []).some(c => c.think)).pop();
  ok(!!lg && (lg.calls || []).some(c => c.think === 'slow'), '3 留痕：模型调用记录里有 think=slow');
  // 真调用路径不发参数：raw 里 input 只含固定字段
  const src = fs.readFileSync(LP, 'utf8');
  const iS = src.indexOf('const input = {'), iE = src.indexOf('withDeadline(m.generateText(input)');   // f64906cd 起外面包了 withRetry，终点不再带 return
  ok(iS >= 0 && iE > iS, '4a 截段起终点都找得到（截不到会吞整文件）');
  const seg = src.slice(iS, iE);
  // 问900／问904（4bf7d8255、d49162fc4）：真调用默认发「关思考」字段 thinking:{type:"disabled"}——只许这一行（thinkFields）；路由标记 think（fast/slow）一个字不许进入参
  const ALLOW = 'Object.assign(input, thinkFields(opts && opts.thinkOn));';
  ok(seg.indexOf(ALLOW) >= 0 && !/think/.test(seg.replace(ALLOW, '')), '4 真调用路径（cloud.ai().generateText 的入参）不含路由 think 字段（只许关思考字段 thinkFields 一行）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
