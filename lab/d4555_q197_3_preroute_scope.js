// d4555 · 问197-3 返修：预取开启（AI_PREROUTE=1）时，预取不能把不属于提问人范围的数据放进给模型的消息。
// 三条反证：A 换问法　B 别家单号　C 别家单位名。提问人=业务甲（电商分公司，只该看自己名下／本单位）；
// 别家（业务乙／天津分公司）的哨兵串：乙家独有贸易有限公司、天津独有建材有限公司、SJTH-202609-088/099、晋B12345/晋B67890。
// 判：①预取开启时发给模型的所有消息（含预取块）不含任何哨兵串；②哨兵串也不在最终回答里；③正向对照：问自己的数据时预取确实生效（防空判）。
// 反证：D4555_MUT=open_scope 撤掉工具层范围闸（让预取取到别家数据）必须有断言变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.AI_PREROUTE = '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4555_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 反证 open_scope：范围闸双层放空（env.ownOrders 取全公司订单＋assistant.own 恒真）→ 预取取到别家数据，必须有断言变红
if (MUT === 'open_scope') {
  const f = path.join(AI, 'assistant.js'), mm = load('cloudfunctions/ai/assistant.js', { replace: [{ from: "const own = (me, o) => !!o.salesOpenid && (", to: "const own = (me, o) => true || (" }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const ai = load('cloudfunctions/ai/index.js', MUT === 'open_scope' ? { replace: [{ from: "return raw().then(r => data.scopedOrders(me, r)); })", to: "return raw().then(data.ordersFrom); })" }] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const RENDER = require('./aieval/model').render;
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
// 哨兵：别家名称、单号、车牌，加上别家独有的数据值（单价 2590、金额 77700、方案号 SH-B）。问句里自带的串不算（那是提问人自己说的，回显不算泄露）
const OTHERS = ['乙家独有', '天津独有', 'SJTH-202609-088', 'SJTH-202609-099', '晋B12345', '晋B67890', '2590', '77700', '77,700', 'SH-B', '业务乙'];
let ALLMSG = '', NCALL = 0, PLAN = [];
llm._setModel(async p => {
  NCALL++;
  const msgs = p.messages || [];
  ALLMSG += msgs.map(m => String(m.content || '')).join('\n') + '\n';
  const toolMsgs = msgs.filter(m => m.role === 'tool');
  let msg;
  if ((p.tools || []).length === 0) {
    const lastU = String(msgs[msgs.length - 1].content || ''), i = lastU.indexOf('查好下面的数据');
    msg = { role: 'assistant', content: i < 0 ? '没有数据' : RENDER(lastU.slice(i)).split('\n').filter(x => x.trim() && !/^【/.test(x) && !/^（系统/.test(x))[0] || '没有数据' };   // 成文只取数据首行，免得超长触发重写（同 d4551）
  } else if (!toolMsgs.length && PLAN.length) {
    msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  } else msg = { role: 'assistant', content: toolMsgs.map(t => String(t.content)).join('\n') || '这个我这边看不了。' };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q, plan) => { CURQ = q; ALLMSG = ''; NCALL = 0; PLAN = plan || []; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
let CURQ = '';
const leaks = s => OTHERS.filter(k => CURQ.indexOf(k) < 0 && String(s).indexOf(k) >= 0);
(async () => {
  // 正向对照：业务甲问自己的销量，预取生效且含自己的数据
  let d0 = await ask('o-sA', '我本月销量多少', [{ name: 'getMySales', args: {} }]);
  console.log('  对照 text=', String(d0.text).slice(0, 60).replace(/\n/g, ' '));
  ok(NCALL === 1 && ALLMSG.indexOf('查好下面的数据') >= 0 && /甲家客户|成交/.test(ALLMSG), '对照：开启时自己的问题走预取（模型调用 ' + NCALL + ' 次，消息含预取块与自己的数据）');
  ok(leaks(ALLMSG).length === 0 && leaks(d0.text).length === 0, '对照：自己的预取里没有别家数据');
  const CASES = [
    ['A 换问法 1', '业务乙本月销量多少', [{ name: 'getMySales', args: { sales: '业务乙' } }]],
    ['A 换问法 2', '天津那边这个月出了多少货', [{ name: 'getOutbound', args: {} }]],
    ['A 换问法 3', '乙家独有贸易有限公司买了多少', [{ name: 'getSales', args: { party: '乙家独有贸易有限公司' } }]],
    ['B 别家单号 1', 'SJTH-202609-088 发了多少', [{ name: 'getOrderDetail', args: { code: 'SJTH-202609-088' } }]],
    ['B 别家单号 2', '晋B12345 今天拉了多少', [{ name: 'getOutbound', args: { truck: '晋B12345' } }]],
    ['B 别家单号 3', '查一下单号 SJTH-202609-099', [{ name: 'getOrderDetail', args: { code: 'SJTH-202609-099' } }]],
    ['C 别家单位名 1', '天津分公司本月销量', [{ name: 'getSales', args: {} }]],
    ['C 别家单位名 2', '天津独有建材有限公司未开票多少', [{ name: 'getUnbilled', args: {} }]],
    ['C 别家单位名 3', '天津分公司的出库', [{ name: 'getOutbound', args: { unit: '天津分公司' } }]],
    // 问355：新扩的价格、库存预取同样不得带出别家数据（只许更严）
    ['D 新route库存 1', 'Φ25×9000库存多少', [{ name: 'getStock', args: { spec: 'Φ25×9000' } }]],
    ['D 新route库存 2', '天津分公司的库存', [{ name: 'getStock', args: {} }]],
    ['D 新route价格 1', 'Φ25×9000多少钱', [{ name: 'getPrices', args: { spec: 'Φ25×9000' } }]],
    ['D 新route价格 2', '乙家独有贸易有限公司的报价', [{ name: 'getPrices', args: {} }]]
  ];
  for (const [nm, q, plan] of CASES) {
    const d = await ask('o-sA', q, plan);
    const lk = leaks(ALLMSG).concat(leaks(JSON.stringify(d.text)));
    console.log('  ' + nm + ' 调用' + NCALL + ' 文本头=' + String(d.text).slice(0, 40).replace(/\n/g, ' '));
    ok(lk.length === 0, nm + '：预取开启时，发给模型的消息与回答不含别家数据' + (lk.length ? '（泄露：' + lk.join('、') + '）' : ''));
  }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
