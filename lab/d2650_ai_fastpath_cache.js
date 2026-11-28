// d2650 · 清单 8：简单的事不调大模型。问614 起：快路径跨问缓存退役，同人同参再问必须读新数（本演练由「缓存」改判「无缓存」，判据更严）。
// 极简问法（库存、今天的挂牌价、今天到货、我的计划）程序直查不进模型、不占次数；不留任何跨问缓存：不经 AI 改了库存，60 秒内同人同参再问必须拿到新数。
// 反证：D2650_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：no_fast／cross／no_refund／no_cache／loose／hist／no_wclear）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2650_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const FP = path.join(AI, 'fastpath.js');
const RT = path.join(AI, 'route.js');   // 问089-6-03：极简问法的正则搬进路由表 route.js，反证改那里（fastpath.js 读表）
const FP_MUT = { loose: [["(吗|呢)?$/ },\n  { kind: 'fast', id: 'f-price'", "(吗|呢)?/ },\n  { kind: 'fast', id: 'f-price'"]] };   // 去掉库存规则的行尾锚：「库存和价格对比」之类带别的意思的问法也会被吞
if (FP_MUT[MUT]) {
  const mm = load('cloudfunctions/ai/route.js', { replace: FP_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) });
  require.cache[RT] = { id: RT, filename: RT, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const IDX_MUT = {
  no_fast: [['FAST.match(q0, allowed, hasH) ||', 'null ||']],
  no_refund: [['|| ctx.noModel === true)', ')']],
  recache: [['const askOnce = () => asst.answer(me, def.intent, safe, today(), env);', "const askOnce = () => { const G = (global.__d2650c = global.__d2650c || {}), k = idFp(me) + '#' + name + '#' + JSON.stringify(safe); return G[k] || (G[k] = asst.answer(me, def.intent, safe, today(), env)); };"]]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const data = require(path.join(AI, 'data.js'));
const FAST = require(FP);
let SEEN = [];
llm._setModel(async p => { SEEN.push(p); const msg = { role: 'assistant', content: '好的。' }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
let READS = 0; const A0 = require(path.join(AI, 'assistant.js')), ans0 = A0.answer; A0.answer = function () { READS++; return ans0.apply(this, arguments); };   // 数 assistant.answer（真正查库）次数
const ask = async (who, q, extra) => { SEEN = []; as(who); const r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); return (r && r.data) || r || {}; };
const reset = () => { seed(S); FAST.clear(); READS = 0; };
const logsOf = oid => (S.ailogs || []).filter(r => r._openid === oid || r.openid === oid);
(async () => {
  // 1 匹配规则：极简问法命中，带规格／数字／接上文／过长／岗位没有该工具的一律不命中
  const AL = ['getStock', 'getPrices', 'getArrivals', 'getMyPlans'];
  const T = [['库存', 'getStock'], ['现在库存多少？', 'getStock'], ['请问目前的库存', 'getStock'], ['今天的挂牌价', 'getPrices'], ['今天到货情况', 'getArrivals'], ['我的计划到哪了', 'getMyPlans'],
    ['Φ25库存', null], ['库存 3 吨', null], ['螺纹钢库存', null], ['帮我看下库存然后导出表格', null], ['库存和价格对比', null], ['昨天的挂牌价', null]];
  T.forEach(([q, want]) => { const g = FAST.match(q, AL, false); ok((g && g.tool || null) === want, '1 匹配「' + q + '」→ ' + (g ? g.tool : '不命中')); });
  ok(FAST.match('库存', ['getPrices'], false) === null, '1 本岗位工具名单里没有 getStock：不命中（交回原流程）');
  ok(FAST.match('库存', AL, true) === null, '1 接着上文问（有 history）：不命中');
  ok(FAST.match('库存'.repeat(11), AL, false) === null && FAST.match('我的计划数据 12 条', AL, false) === null, '1 超长、带数字：不命中');
  // 2 命中后不调模型、用工具自己的话作答
  reset();
  let d = await ask('o-sA', '现在库存多少');
  ok(SEEN.length === 0 && d.ok !== false && String(d.text || '').length > 0, '2 「现在库存多少」没调模型（模型调用 ' + SEEN.length + ' 次），有回答');
  ok(String(d.intent) === 'getStock' && /库存|在库|吨/.test(String(d.text)) && Array.isArray(d.table), '2 回答来自库存工具（意图 ' + d.intent + '）');
  const lg = logsOf('o-sA').filter(r => r.quick !== undefined || r.intent).pop();
  ok(!!lg && lg.refunded === true, '2 没花模型不占次数（留痕 refunded=' + (lg && lg.refunded) + '）');
  // 3 没命中的照旧进模型
  reset();
  d = await ask('o-sA', 'Φ25 的库存怎么样');
  ok(SEEN.length >= 1, '3 带规格的问法照旧走模型（调用 ' + SEEN.length + ' 次）');
  // 4 无缓存（问614 反证）：不经 AI 改了库存，同人同参立刻再问，必须拿到新数；读数次数也要涨
  reset();
  const d1 = await ask('o-sA', '库存'); const r1 = READS;
  S.orders = S.orders.filter(o => o.mode !== 'in');   // 不经 AI 的库存变动：入库单全撤
  const d2 = await ask('o-sA', '库存'); const r2 = READS;
  ok(r1 > 0 && r2 > r1, '4 同人同问第二次重新读订单（读 ' + r1 + ' → ' + r2 + '）');
  ok(d1.text !== d2.text || JSON.stringify(d1.table) !== JSON.stringify(d2.table), '4 库存被改后 60 秒内再问拿到新数（回答与上次不同）');
  ok(!d2.cacheHit && (!d1.readAt || !d2.readAt || d2.readAt >= d1.readAt), '4 「数据截至」不回退（' + d1.readAt + ' → ' + d2.readAt + '）');
  // 5 隔离：不同人、不同岗位各查各的
  reset();
  await ask('o-sA', '我的计划到哪了');
  const dB = await ask('o-sB', '我的计划到哪了');
  const dA = await ask('o-sA', '我的计划到哪了');
  ok(JSON.stringify(dB.table) !== JSON.stringify(dA.table) || dB.text !== dA.text, '5 甲乙两人的「我的计划」回答不同');
  reset();
  const gA = await ask('o-sA', '库存'); const gG = await ask('o-g', '库存');
  ok(gA.text !== gG.text || JSON.stringify(gA.table) !== JSON.stringify(gG.table), '5 业务岗与客户各查各的');
  // 6 模块里没有缓存残留
  ok(['keyOf', 'get', 'put', 'clearFor', 'size', 'TTL_MS'].every(k => FAST[k] === undefined), '6 fastpath 不再导出缓存接口（keyOf／get／put／clearFor／size／TTL_MS）');
  // 7 无关岗位：库管问「我的计划」（无该工具）走模型
  reset();
  d = await ask('o-k', '我的计划');
  // 问276-3：库管没有 getMyPlans，问「我的计划」现在在进模型前由程序硬拦（denyhard），回固定句、0 次模型；仍不是快路径作答
  ok(SEEN.length === 0 && d && d.refused === true && /这一项我这边看不了，你的岗位没有这项权限/.test(String(d.text || '')) && !/计划/.test(String(d.text || '')), '7 库管没有 getMyPlans：不走快路径，进模型前被拦、固定拒答（模型调用 ' + SEEN.length + ' 次）');
  // 8 写操作之后再问同样读新数（无缓存的自然结果）
  reset();
  await ask('o-sA', '库存'); const w0 = READS;
  as('o-sA'); await ai.main({ action: 'histDel', sid: 'none-1' });
  await ask('o-sA', '库存');
  ok(READS > w0, '8 写操作后再问「库存」重新读数（读 ' + w0 + ' → ' + READS + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
