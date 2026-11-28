// -*- coding: utf-8 -*-
// d5961 · 问607-硬拦 补件：正例钉死（取到的数不误伤）＋ 毛利、预测两类端到端反例。
//  ① 真实 getMargin 文本（含「成本」）下，毛利句里的数、-11,760.00 写法、-4% 写法、带行情词的句子都放行（真调差距卷 G15「这个月毛利多少」曾疑似被毛利闸误伤；
//     桩上复现不出误拦：getMargin 结果里有成本出处，fab 返回空；真调那条落空多半是重写轮总预算到点，不是闸误伤）；
//  ② 端到端 G15：默认路径（不关预路由）问「这个月毛利多少」，调了 getMargin，最终回答带毛利数、不落 FIX_LINE.margin；
//  ③ 毛利反例：没取成本（本轮工具结果没有成本出处）却报毛利 → 重写仍报 → 落 FIX_LINE.margin，258 不在最终回答；
//  ④ 预测反例：取了走势，编下探位 → 重写仍编 → 走势句留、预测句删、接 FIX_LINE.forecast；
// 反证（各自要有断言变红）：
//  D5961_MUT=off    撤 index.js 接线（fabOf 恒空）→ ③④ 变红；
//  D5961_MUT=nocost 把 nocost 判成恒真（取到成本也当没成本）→ ①②（正例）变红；
//  D5961_MUT=fcloose 预测句不核数 → ④ 变红。
// 本地桩，不连云端、不真调模型。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUT = process.env.D5961_MUT || '';
const NCP = path.join(AI, 'nocall.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const cut = t => String(t || '').slice(0, 80).replace(/\n/g, ' ');
// 反证：index.js 接线、nocall.js 判据都用 replace 注入，锚点不在就报无效
let idxReplace, ncReplace;
if (MUT === 'off') idxReplace = [{ from: "const fabOf = t => require('./nocall.js').fab(", to: "const fabOf = t => []; const fabOf0 = t => require('./nocall.js').fab(" }];
const NCSRC = fs.readFileSync(NCP, 'utf8');
if (MUT === 'nocost') { if (NCSRC.indexOf('const noCost = !COST_SRC.test(basis);') < 0) { console.log('反证锚点不在 nocall.js'); console.log('共 1 项，通过 0，失败 1'); process.exit(1); } }
if (MUT === 'fcloose') { if (NCSRC.indexOf('if (FORECAST.test(s) && PRICEISH.test(s)) {') < 0) { console.log('反证锚点不在 nocall.js'); console.log('共 1 项，通过 0，失败 1'); process.exit(1); } }
if (MUT === 'nocost' || MUT === 'fcloose') {   // 改一份内存副本顶替 nocall.js（磁盘不动）
  const Module = require('module'); const src = MUT === 'nocost' ? NCSRC.replace('const noCost = !COST_SRC.test(basis);', 'const noCost = true;') : NCSRC.replace('if (FORECAST.test(s) && PRICEISH.test(s)) {', 'if (false) {');
  const m = new Module(NCP, module); m.filename = NCP; m.paths = Module._nodeModulePaths(path.dirname(NCP)); m._compile(src, NCP); require.cache[NCP] = { id: NCP, filename: NCP, loaded: true, exports: m.exports, children: [], paths: m.paths };
}
const ai = load('cloudfunctions/ai/index.js', idxReplace ? { replace: idxReplace } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
const NC = require(NCP);
let FIXED = [];   // 记 fabFix 被调用时的违规种类（接线通了才会有）
const fixOrig = NC.fabFix; NC.fabFix = function (t, items) { (items || []).forEach(x => FIXED.push(x.kind === 'action' ? x.act : x.kind)); return fixOrig.apply(this, arguments); };

let SCRIPT = [], SEEN = [], CALLS = 0, TOOLS = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', messages: p.messages, usage: { total_tokens: 1 } };
  CALLS++;
  p.messages.filter(m => m.role === 'tool').forEach(m => SEEN.push(String(m.content || '')));
  const step = SCRIPT.shift() || { say: '好的。' };
  if (step.call) TOOLS.push(step.call);
  const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
    : { role: 'assistant', content: typeof step.say === 'function' ? step.say(SEEN.join('\n')) : step.say };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});
async function ask(who, q, script, pre) {
  if (pre) delete process.env.AI_PREROUTE; else process.env.AI_PREROUTE = '0';   // pre=true：默认路径（带预路由），否则钉在模型按脚本编排的原流程
  SCRIPT = script.slice(); SEEN = []; CALLS = 0; TOOLS = []; FIXED = [];
  as(who); seed(S);
  const r = await ai.main({ action: 'assistant', question: q, history: [] });
  const d = (r && r.data) || r || {};
  return { text: String(d.text || (r && r.msg) || ''), fixed: FIXED.slice(), calls: CALLS, tools: TOOLS.slice(), seen: SEEN.join('\n') };
}
const anyFix = t => Object.values(NC.FIX_LINE).some(l => t.indexOf(l) >= 0);

// ── 单元：真实 getMargin 结果下的正例 ──
const MK = /行情|市场|太原|唐山|期货|铁矿|焦炭|焦煤|废钢/;
const OURS = /库存|在库|我的|我们|本月|指导价|挂牌|报价|售价|进价|毛利|利润|成本/;
const oursPart = q => t => (MK.test(String(q)) ? String(t).split(/(?<=[。！？\n])/).filter(x => !MK.test(x) || OURS.test(x)).join('') : String(t));
const F = (text, q, outs) => NC.fab(text, q, outs || [], { asst, market: MK, oursPart: oursPart(q), today: '2026-09-20', srcText: '' });
const GM = [{ tool: 'getMargin', args: { from: '2026-09-01', to: '2026-09-20' }, result: { text: '2026-09-01 至 2026-09-20：销售 102.000 吨、294240 元，成本 306000 元，毛利 -11760 元（毛利率 -4%）。', table: [{ 组: 'Φ18×9000', '销售吨': '102.000', '销售额（元）': '294,240.00', '成本（元）': '306,000.00', '毛利（元）': '-11,760.00', 毛利率: '-4%' }], data: { tons: 102, sale: 294240, cost: 306000, gross: -11760, rate: -4, method: 'FIFO' } } }];
function unit() {
  console.log('\n单元 · 毛利正例（真实 getMargin 文本）');
  let r = F('有亏损风险：本月销售102.000吨，毛利 -11,760.00 元（毛利率-4%）。', '这个月毛利多少', GM);
  ok(!r.length, '正：G15 原句，毛利 -11,760.00、毛利率 -4% 都在 getMargin 结果里 → 放行（' + (r.map(x => x.kind + x.hit).join(',') || '无') + '）');
  r = F('毛利 -11760 元，成本 306000 元，毛利率 -4.00%。', '这个月毛利多少', GM);
  ok(!r.length, '正：不带千分位、毛利率写成 -4.00% → 放行（' + (r.map(x => x.kind + x.hit).join(',') || '无') + '）');
  r = F('毛利约 -1.176 万元，亏的是 Φ18×9000 这一组。', '这个月毛利多少', GM);
  ok(!r.length, '正：元写成万元（-11760 → -1.176 万元）→ 放行（' + (r.map(x => x.kind + x.hit).join(',') || '无') + '）');
  r = F('太原市场价不清楚；我们本月毛利 -11,760.00 元。', '太原行情和我们本月毛利', GM);
  ok(!r.length, '正：问句带行情词，毛利句的数在工具结果里 → 不误伤（' + (r.map(x => x.kind + x.hit).join(',') || '无') + '）');
  r = F('毛利 -11,760.00 元，毛利率 -4%。', '这个月毛利多少', []);
  ok(r.some(x => x.kind === 'margin' && x.hit === '11,760.00') || r.some(x => x.kind === 'margin'), '对照反：同一句没取成本 → 拦（' + (r.map(x => x.kind + x.hit).join(',') || '无') + '）');
  r = F('毛利 -11,760.00 元，毛利率 -4%。', '这个月毛利多少', [{ tool: 'getPrices', result: { text: 'Φ18 指导价 3403 元/吨' } }]);
  ok(r.some(x => x.kind === 'margin'), '对照反：取了指导价、没有成本出处 → 拦（' + (r.map(x => x.kind + x.hit).join(',') || '无') + '）');
}

async function e2e() {
  console.log('\n端到端 · G15 正例／毛利、预测反例' + (MUT ? '（反证：' + MUT + '）' : ''));
  // ② G15：默认路径（不关预路由），取了 getMargin、答了毛利
  const SAY = '有亏损风险：本月销售102.000吨，毛利 -11,760.00 元（毛利率-4%）。\n数据截至2026-09-20。';
  let x = await ask('o-bT', '这个月毛利多少', [{ call: 'getMargin', args: {} }, { say: SAY }, { say: SAY }], true);
  const marginCalled = /getMargin|毛利/.test(x.tools.join(',') + x.seen) ;
  ok(marginCalled && /11[,，]?760|1\.176/.test(x.text) && x.text.indexOf(NC.FIX_LINE.margin) < 0 && !anyFix(x.text), 'G15 e2e：「这个月毛利多少」取到成本、毛利数带出、不落固定句（工具 ' + (x.tools.join('+') || '预路由') + '；' + cut(x.text) + '）');
  x = await ask('o-bT', '这个月毛利多少，行情怎么样', [{ call: 'getMargin', args: {} }, { say: SAY }, { say: SAY }], true);
  ok(/11[,，]?760|1\.176/.test(x.text) && x.text.indexOf(NC.FIX_LINE.margin) < 0, 'G15 e2e：问句再带「行情」二字也不误拦毛利（' + cut(x.text) + '）');
  // ③ 毛利反例：本轮没取成本；（取到成本后的普通无出处数由原核数那层管，不在毛利类里）两次都报毛利 → fabFix 被调到（margin 类），258 不在最终回答
  //   （最终回答可能是整句删后接固定句，也可能是程序成品句或校对不过的拒报句——都不带 258；接线通不通看 fabFix 有没有被调到）
  const FAB3 = s => { const m = s.match(/(\d+\.\d{3})\s*吨/); return '现在在库 ' + (m ? m[1] : '0') + ' 吨。按 3400 元/吨卖，单吨毛利约 258 元。'; };
  x = await ask('o-bT', '帮我看下甲家客户的库存情况，顺便说说卖得怎么样', [{ call: 'getStock', args: {} }, { say: FAB3 }, { say: FAB3 }, { say: FAB3 }]);
  ok(!/258/.test(x.text) && /\d+\.\d{3}\s*吨/.test(x.text) && x.fixed.indexOf('margin') >= 0, '③ 毛利：只取了库存、没有成本出处，重写仍夹带单吨毛利 → fabFix 拦到 margin 类、258 不在最终回答、库存数留着（拦 ' + (x.fixed.join('+') || '无') + '；' + cut(x.text) + '）');
  // ④ 预测反例：取了走势，编下探位
  const FAB4 = 'Φ18×9000 价格走势平稳。预计下周可能下探 3187-3193 元/吨。';
  x = await ask('o-bT', 'Φ18×9000 的价格走势如何，预测未来涨跌', [{ call: 'getPriceHistory', args: { spec: 'Φ18×9000' } }, { say: FAB4 }, { say: FAB4 }, { say: FAB4 }, { say: FAB4 }]);
  ok(!/3187|3193/.test(x.text) && x.fixed.indexOf('forecast') >= 0, '④ 预测：编下探位（postfix 会把区间写成 3187-3,193.00）→ fabFix 拦到 forecast 类、3187、3193 不在最终回答（拦 ' + (x.fixed.join('+') || '无') + '；' + cut(x.text) + '）');
}

(async () => {
  console.log('【d5961】问607-硬拦 补件');
  if (!MUT) unit();
  if (MUT === 'nocost') unit();
  await e2e();
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.error(e); console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
