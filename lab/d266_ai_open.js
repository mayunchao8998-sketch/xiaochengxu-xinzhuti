// d266（09-24 设计：以 lab 版为底，按审核 #215 定补 V3 / V4a / V4b 三类断言） · AI 开放（规格-AI开放-价格成本批次-20260924，审核 09-24 定稿；设计草稿，给代码抄进 lab/）
// 做法同 d159：假模型按脚本调工具、最后说一句话；看两样——① 进入模型上下文的工具结果（SEEN）里该有的有、不该有的没有；
// ② ai.main 回给用户的最终文字（核验放宽 / 拦下只改「—」）。
// 分六块：
//   T 工具矩阵：8 个新工具按岗位给 / 不给（toolsFor + runTool 服务端再核）；闻喜库无 AI
//   A 今天 4 个真实失败问法（A1 涨跌、A2 上批进价、A3 今天发货、A4 报价在上一句）
//   V 核验：认一步运算（跨工具的差）、认用户上一句的数；两步凑数照拦；拦下只把那个数改「—」，不整段换
//   N 规格简写、日期服务端归一（25×9、12×9、8.22）；只说「12」两种长度都有 → 问一句
//   R 红线：客户只给涨跌无绝对价（含日报去 last）、库管无成本列、分公司领导无批次毛利、业务经理只自己名下、指页句删掉
// 先红后绿。TODO（代码定名后改）：工具参数名（from / to / n / groupBy / quote）、回答里「按审批页规则价」、结果结构
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
process.env.AI_PREROUTE = '0';   // 问197-3：本演练的假模型按两轮脚本编排，钉在原流程；预取流程另由 d4551 专测
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
require('./clock_fixed');   // 2026-10-03：固定月中，不随真实日期漂（月初另见 d505）
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const d = n => new Date(Date.now() + 8 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const TODAY = d(0);

// ── 假模型 ──
let SCRIPT = [], SEEN = [], ARGS = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
  p.messages.filter(m => m.role === 'tool').forEach(m => SEEN.push(String(m.content || '')));
  const step = SCRIPT.shift() || { say: '好的。' };
  if (step.call) ARGS.push({ tool: step.call, args: step.args || {} });
  const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
    : { role: 'assistant', content: typeof step.say === 'function' ? step.say(SEEN.join('\n')) : step.say };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});
async function ask(who, question, script, history) {
  SCRIPT = script.slice(); SEEN = []; ARGS = [];
  as(who);
  // 问句里点名脚本要调的工具＝本轮展开它（按需展开后没点到的工具会先被请求重调；这里要测的是服务端自己的拒绝和核数）
  const named = Array.from(new Set(script.filter(x => x && x.call).map(x => x.call))).filter(n => question.indexOf(n) < 0);
  const r = await ai.main({ action: 'assistant', question: question + (named.length ? ' ' + named.join(' ') : ''), history: history || [] });
  const data = (r && r.data) || {};
  return { r, text: String(data.text || (r && r.msg) || ''), verified: data.verified, seen: SEEN.join('\n'), denied: (data.steps || []).some(s => s.denied) };
}
const toolsOf = role => asst.toolsFor(role).map(t => (t.function && t.function.name) || t.name);

// ── 造数 ──
const P = (date, items) => ({ _id: 'p' + date, date, spread: 103, items: items.map(([dia, g]) => ({ diameter: dia, category: '螺纹钢', mill: g + 103 })) });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('bT', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('a', 'admin'), U('k', 'keeper', { orgUnit: '贸易分公司' }), U('p', 'purchase', { orgUnit: '贸易分公司' }),
    U('sA', 'sales', { orgUnit: '电商分公司' }), U('sB', 'sales', { orgUnit: '天津分公司' }), U('w', 'wenxi'),
    U('g', 'guest', { company: '甲家客户有限公司', companyKey: '甲家客户有限公司', companyRole: 'owner' })];
  // 指导价：Φ25（08-21 3300 → 09-22 3450，中间 09-01 3350、09-15 3420）；Φ12（09-10 3580）
  S.prices = [P('2026-08-21', [[25, 3300], [12, 3560]]), P('2026-09-01', [[25, 3350]]), P('2026-09-10', [[12, 3580]]), P('2026-09-15', [[25, 3420]]), P('2026-09-22', [[25, 3450], [12, 3600]])];
  const IN = (id, code, date, spec, w, cost) => ({ _id: id, code, mode: 'in', voided: false, date, party: '山西建龙实业', truck: '晋M' + id, verified: true,
    items: [Object.assign({ spec, weight: w, pieces: 10 }, cost ? { settled: true, costPrice: cost, costAmount: Math.round(w * cost * 100) / 100 } : {})], totalWeight: w });
  const OUT = (id, code, date, sales, unit, party, spec, w, price) => ({ _id: id, code, mode: 'out', wxStatus: 'done', voided: false, date, party, truck: '晋A' + id, salesOpenid: sales, orgUnit: unit,
    items: [{ spec, weight: w, pieces: 5, salePrice: price, saleAmount: Math.round(w * price * 100) / 100 }], totalWeight: w, totalSale: Math.round(w * price * 100) / 100, saleSettleStatus: 'none' });
  S.orders = [
    IN('i1', 'RK-0911-03', '2026-09-11', 'Φ12×9000', 30.1, 3420),
    IN('i2', 'RK-0917-01', '2026-09-17', 'Φ12×9000', 28.6, 3510),          // 「12×9 上批」= 这一批
    IN('i3', 'RK-0918-05', '2026-09-18', 'Φ12×12000', 20, 3530),           // 让「只说 12」有两种长度
    IN('i4', 'RK-0905-02', '2026-09-05', 'Φ25×9000', 60, 3390),
    OUT('o1', 'SJTH-A-01', TODAY, 'o-sA', '电商分公司', '甲家客户有限公司', 'Φ12×9000', 12.345, 3637),
    OUT('o2', 'SJTH-B-01', TODAY, 'o-sB', '天津分公司', '乙家独有贸易有限公司', 'Φ25×9000', 8.765, 3571)
  ];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.ailogs = []; S.aidaily = [{ _id: TODAY, day: TODAY, aiOk: true, market: '（行情摘要）', bands: [{ spec: 'Φ25×9000', last: 3553, chg5: 30, trend: 'up' }] }]; S.millstock = [{ _id: 'm1', asOf: d(1), items: [{ spec: 'Φ25×9000', weight: 1234.5 }] }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, sales: { calls: 100, tokens: 300000 }, purchase: { calls: 100, tokens: 300000 }, guest: { calls: 10, tokens: 10000 } } }];   // 2026-10-12 新额度表（客户 3 次、业务经理 20 次…）会让本演练中途被限额拦住；本演练验隔离不验额度，库里 roleLimits 钉回旧额度
}
const NEW = ['getPriceHistory', 'getInboundBatches', 'getOutbound', 'getMargin', 'getSales', 'getApprovals', 'getVehicleTrips', 'getMillStock'];

(async function () {
  console.log('\n【d266】AI 开放');
  seed();

  // ════ T 工具矩阵 ════
  console.log('\nT · 8 个新工具按岗位给 / 不给');
  const WANT = {   // 规格第三节 + 审核 09-24 定
    boss:     ['getPriceHistory', 'getInboundBatches', 'getOutbound', 'getMargin', 'getSales', 'getApprovals', 'getVehicleTrips', 'getMillStock'],
    admin:    ['getPriceHistory', 'getInboundBatches', 'getOutbound', 'getMargin', 'getSales', 'getApprovals', 'getVehicleTrips', 'getMillStock'],
    sales:    ['getPriceHistory', 'getInboundBatches', 'getOutbound', 'getMargin', 'getSales', 'getApprovals', 'getVehicleTrips', 'getMillStock'],
    keeper:   ['getPriceHistory', 'getInboundBatches', 'getOutbound', 'getApprovals', 'getVehicleTrips', 'getMillStock'],
    purchase: ['getPriceHistory', 'getInboundBatches', 'getApprovals', 'getVehicleTrips', 'getMillStock'],
    guest:    ['getPriceHistory', 'getVehicleTrips'],   // 客户版：只给涨跌、只本公司趟次
    wenxi:    []
  };
  Object.keys(WANT).forEach(role => {
    const have = toolsOf(role).filter(n => NEW.indexOf(n) >= 0).sort();
    const want = WANT[role].slice().sort();
    ok(JSON.stringify(have) === JSON.stringify(want), role + '：新工具 ' + (have.join('、') || '无') + (JSON.stringify(have) === JSON.stringify(want) ? '' : '（应为 ' + (want.join('、') || '无') + '）'));
  });
  // 服务端再核：客户硬调 getMargin、库管硬调 getMargin、物采硬调 getOutbound → 拒
  // 防空过：工具得真存在（公司领导调得通）才算「服务端拒」，不然是「没这个工具」的拒
  const exists = {};
  for (const t of ['getMargin', 'getOutbound', 'getInboundBatches']) { const y = await ask('o-bT', '查一下', [{ call: t, args: { spec: 'Φ12×9000', from: '2026-09-01', to: TODAY } }, { say: '好的。' }]); exists[t] = !y.denied && /Φ12|12\.345|RK-/.test(y.seen); }
  for (const [who, tool] of [['o-g', 'getMargin'], ['o-k', 'getMargin'], ['o-p', 'getOutbound'], ['o-g', 'getInboundBatches']]) {
    const x = await ask(who, '查一下', [{ call: tool, args: { spec: 'Φ12×9000' } }, { say: '好的。' }]);
    ok(exists[tool] && x.denied && !/3420|3510|3637|3571/.test(x.seen), who + ' 硬调 ' + tool + '：服务端拒，工具结果里没有价、没有金额' + (exists[tool] ? '' : '（前提不成立：公司领导也调不通，这个工具还没有）'));
  }
  as('o-w'); const rw = await ai.main({ action: 'assistant', question: '今天发了多少货' });
  ok(rw && !rw.ok, '闻喜库：没有 AI（' + ((rw && rw.msg) || 'ok') + '）');

  // ════ A 今天 4 个真实失败问法 ════
  console.log('\nA · 今天 4 个真实失败问法');
  let x = await ask('o-bT', '8.22–9.22 25×9 涨跌', [{ call: 'getPriceHistory', args: { spec: '25×9', from: '8.22', to: '9.22' } },
    { say: s => '25×9 从 8 月 22 日的 3300 元涨到 9 月 22 日的 3450 元，涨了 150 元，涨幅 4.4%。' }]);
  ok(/3,?300/.test(x.seen) && /3,?450/.test(x.seen) && /150/.test(x.seen), 'A1 工具把起止价和涨跌额都算好给了（规格「25×9」、日期「8.22」服务端归一）');
  // 10-19 修红：d673d4b3（问089-2-0）起工具里「指导价」是建龙价 3403→3553，涨幅 4.4%（150/3403）；模型写的 3300→3450 是采购价，涨幅按建龙价算，4.5% 不在工具结果里，须写 4.4%；cb38eea5（训练第 63 轮）起答后处理把百分数补成两位小数，回答里是 4.40%
  ok(x.verified !== false && /150/.test(x.text) && /4\.40%/.test(x.text) && !/截至.*价格如下/.test(x.text), 'A1 回答核准，不被整段换成今天的价格表（现在：' + x.text.slice(0, 50) + '）');
  x = await ask('o-bT', '12×9 上批入库价', [{ call: 'getInboundBatches', args: { spec: '12×9', n: 1 } }, { say: '12×9 上一批是 9 月 17 日入库的 RK-0917-01，28.6 吨，成本 3510 元/吨。' }]);
  ok(/RK-0917-01/.test(x.seen) && /成本 3,510\.00 元\/吨/.test(x.seen) && !/RK-0911-03/.test(x.seen), 'A2 上批 = 最近一批 RK-0917-01、成本 3510（不是均价）');
  ok(x.verified !== false && /3510/.test(x.text.replace(/,/g, '')), 'A2 回答核准');
  x = await ask('o-bT', '今天发了多少货', [{ call: 'getOutbound', args: { from: TODAY, to: TODAY } }, { say: '今天发了 2 车。' }]);
  ok(/12\.345/.test(x.seen) && /8\.765/.test(x.seen) && /(44898|44,898)/.test(x.seen), 'A3 公司领导：两车都在，带金额（12.345 × 3637 = 44898.77）');
  x = await ask('o-k', '今天发了多少货', [{ call: 'getOutbound', args: { from: TODAY, to: TODAY } }, { say: '今天发了 2 车。' }]);
  ok(/12\.345/.test(x.seen) && !/3637|3571|44898|31299/.test(x.seen), 'A3b 库管：车、吨都有，不带售价和金额');
  x = await ask('o-sA', '今天发了多少货', [{ call: 'getOutbound', args: { from: TODAY, to: TODAY } }, { say: '今天发了 1 车。' }]);
  ok(/12\.345/.test(x.seen) && !/8\.765|乙家独有/.test(x.seen), 'A3c 业务经理：只自己名下');
  x = await ask('o-sA', '12×9 自提，赔还是赚', [{ call: 'getBreakeven', args: { spec: '12×9', quote: 3400 } }, { say: '按报价 3400 元/吨，自提每吨赔钱，按审批页规则价也偏低。' }],
    [{ role: 'user', content: '客户报 3400' }, { role: 'assistant', content: '好的，您想算哪个规格？' }]);
  ok(!/没有取到进价的批次/.test(x.seen) && /3400/.test(x.seen), 'A4 「12×9」认成 Φ12×9000，算得出（不是「库里没有取到进价的批次」）');
  ok(/按审批页规则价/.test(x.seen) && /先进先出/.test(x.seen) && !/加权|均价/.test(x.seen), 'A4 结果里有「按审批页规则价」和先进先出批次成本，且不再出加权均价（问770／库存货值与毛利一律 FIFO；问999 由「加权＋FIFO 两口径」改为「只 FIFO」，断言更严）');
  ok(x.verified !== false && /3400/.test(x.text.replace(/,/g, '')), 'A4 报价 3400 在上一句用户话里：核准，不被拦');

  // ════ V 核验 ════
  console.log('\nV · 数字核验');
  x = await ask('o-bT', '12×9 上批进价比今天指导价低多少', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 1 } }, { call: 'getPriceHistory', args: { spec: 'Φ12×9000', from: '2026-09-22', to: TODAY } },   // 问666：问「今天」指导价，取数范围要到今天（问239 下笔前核时间范围，只查到昨天的不算核上）
    { say: '上批成本 3510 元/吨，今天指导价 3600 元/吨，低 90 元。' }]);
  ok(x.verified !== false && /90/.test(x.text), 'V1 跨工具一步的差（3600 − 3510 = 90）：认');
  x = await ask('o-bT', '算一下', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 2 } }, { say: '两批一共 58.7 吨，平均成本约 3464 元。' }]);
  // 2026-10-24 问089 余项 finalgate（656bc5b5）：本轮有程序成品句时模型自己算的数一律不放行，回落程序成品句（用户令：更严的口径，断言反过来）
  ok(x.verified === false && /合计 58\.700 吨/.test(x.text) && !/两批一共|3464 元|—/.test(x.text), 'V2 两批吨数相加（30.1 + 28.6 = 58.7）：模型自己算的数被拦，回落程序成品句（合计 58.700 吨），不出「—」（现在：' + x.text.slice(0, 40) + '）');
  // 2026-09-24 审核定（#215 → 规格第五节「拦下以后」按句处理）：全被拦整句删；和程序结论冲突的删、只留程序结论；部分被拦仍成句才改「—」
  x = await ask('o-bT', '算一下', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 2 } }, { say: '最近两批合计 58.7 吨。差价再乘以吨数，大概 2574 元。' }]);
  ok(x.verified === false && /58\.7/.test(x.text) && !/2574|大概|—/.test(x.text), 'V3 两步凑出来的数（(3510−3420)×28.6 = 2574）：照拦；这句要核的数只有它 → 整句删，不留「大概 — 元」，前一句核准的照留（现在：' + x.text.slice(0, 60) + '）');
  x = await ask('o-bT', '12×9 还有多少', [{ call: 'getStock', args: { spec: '12×9' } }, { say: '12×9 在库 58.7 吨。' }]);
  ok(x.verified === false && /46\.355/.test(x.text) && !/58\.7|—/.test(x.text), 'V4a 和程序结论冲突（程序在库 46.355、模型说 58.7）：模型这句删掉，只留程序结论，不出「在库 — 吨」（现在：' + x.text.slice(0, 60) + '）');
  x = await ask('o-bT', '12×9 上批多少钱', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 1 } }, { say: '上批成本 3510 元/吨，另外我记得还有 9999 吨在路上，建议先别补货。' }]);
  ok(x.verified === false && /成本 3,510\.00 元\/吨/.test(x.text) && !/没核上|—|建议先别补货|9999|另外我记得/.test(x.text), 'V4b 一句里有被拦的数（9999）：模型整句不存，回落程序成品句（成本 3510 元/吨），不出「—」（现在：' + x.text.slice(0, 60) + '）');
  // 审核 09-24 定（#219）：冲突收窄——被拦的数紧跟的单位 + 它前面的量词（在库、剩、成本、售价、指导价、涨、跌、合计、毛利……）都在程序结论里，才算冲突整句删；
  // 量词不同（如「在路上」）只把那个数改「—」。V4b 就是 #219 那句（9999 吨在路上，程序报的是成本和剩余）
  x = await ask('o-bT', '12×9 上批进价', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 1 } }, { say: '上批成本 3999 元/吨，建议先别补货。' }]);
  ok(x.verified === false && /3,510\.00/.test(x.text) && !/没核上|3999|—|建议先别补货/.test(x.text), 'V4c 同量词同单位（程序「成本 3510 元/吨」、模型「成本 3999 元/吨」）：模型这句整句删，只留程序结论（现在：' + x.text.slice(-40) + '）');
  x = await ask('o-bT', '12×9 还有多少', [{ call: 'getStock', args: { spec: '12×9' } }, { say: '12×9 在库 46.355 吨，另外在路上还有 9999 吨。' }]);
  ok(x.verified === false && /在库 46\.355 吨/.test(x.text) && !/—|9999|在路上/.test(x.text), 'V4d 同单位不同量词（被拦的是「在路上 9999 吨」）：模型整句不存，回落程序成品句（在库 46.355 吨），不出「—」（现在：' + x.text.slice(-40) + '）');
  ok(x.verified === false && !/到对应页面|请到.*页|换个问法/.test(x.text), 'V4 拦下以后不指页、不让用户换个问法（前提：拦下后模型的话还在）');
  x = await ask('o-bT', '太原螺纹行情怎么样，我们 25×9 还有多少', [{ call: 'getStock', args: { spec: '25×9' } }, { say: '25×9 在库 51.235 吨。太原螺纹最近大概在 3300 到 3500 元一吨，这是我的了解，不是实时数据。' }   /* 2026-09-24 代码：草稿原写「在库 60 吨」，造数是入 60 − 出 8.765 = 51.235，60 按核验该拦（不是行情分流的事）；改成工具里的数，V5 只测行情那段 */]);
  ok(!/3300|3500/.test(x.text) && /51\.235/.test(x.text) && x.verified === false, 'V5 行情分流（问607-硬拦 11-06 收紧）：外部行情区间没出处，带「这是我的了解」也拦；本公司在库 51.235 吨照讲，verified 记 false');

  // ════ N 归一 ════
  console.log('\nN · 规格、日期服务端归一');
  const SP = require(path.join(AI, 'specs.js'));
  const rs = SP.resolveSpec;   // TODO 名字按代码定
  ok(typeof rs === 'function', '有 resolveSpec');
  if (typeof rs === 'function') {
    ok(rs('25×9') === 'Φ25×9000' && rs('25*9') === 'Φ25×9000' && rs('25的9米') === 'Φ25×9000' && rs('Φ25 9米') === 'Φ25×9000', '「25×9」「25*9」「25的9米」「Φ25 9米」→ Φ25×9000');
    ok(rs('12×12') === 'Φ12×12000', '「12×12」→ Φ12×12000');
  }
  x = await ask('o-bT', '12 上批进价', [{ call: 'getInboundBatches', args: { spec: '12', n: 1 } }, { say: '好的。' }]);
  const n3 = x.seen + '\n' + x.text; ok(/Φ12×9000/.test(n3) && /Φ12×12000/.test(n3) && !/3510|3530/.test(n3), 'N3 只说「12」、在库两种长度：回一句问哪种，不瞎猜、不报价');
  x = await ask('o-bT', '25×9 涨跌', [{ call: 'getPriceHistory', args: { spec: '25×9', from: '8.22' } }, { say: '好的。' }]);
  ok(/3,?300/.test(x.seen) && /3,?450/.test(x.seen), 'N4 只给开始日「8.22」：结束日取今天（不悄悄退回本周）');

  // ════ R 红线 ════
  console.log('\nR · 红线');
  x = await ask('o-g', '25×9 最近涨了多少', [{ call: 'getPriceHistory', args: { spec: '25×9', from: '8.22', to: '9.22' } }, { say: '最近涨了 150 元一吨。' }]);
  ok(/150/.test(x.seen) && !/3300|3350|3420|3450|3403|3453|3523|3553/.test(x.seen), 'R1 客户：给区间涨跌额 150，不给任何一天的绝对价（挂牌、指导都不给）');
  as('o-g'); const dy = await ai.main({ action: 'qDaily' }).catch(() => null);
  const dyTxt = JSON.stringify((dy && dy.data) || {});
  ok(/chg5/.test(dyTxt) && !/"last"/.test(dyTxt) && !/3553/.test(dyTxt), 'R1b 客户日报 bands 没有 last（绝对挂牌价），只有涨跌（index.js:646）');
  x = await ask('o-k', '12×9 上批进价多少', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 1 } }, { say: '好的。' }]);
  ok(/RK-0917-01/.test(x.seen) && !/3510|3420/.test(x.seen), 'R2 库管：批次有，成本列没有（同看板库管不看钱）');
  x = await ask('o-bE', '12×9 上批进价多少', [{ call: 'getInboundBatches', args: { spec: 'Φ12×9000', n: 1 } }, { say: '好的。' }]);
  // 2026-10-02 待办 1.7（审核报越权 2，d468）：分公司领导问入库批次改为拒，原「采购成本内部共享，审核定③」对分公司领导不再适用（依据：待办总表 1.7 细则 D9 第 3 条，纯入库单归公司领导范围，另，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）
  ok(!/3510|RK-0917/.test(x.seen + x.text) && /无权限或不存在/.test(x.seen + '\n' + x.text), 'R3b 分公司领导：上批进价拒「无权限或不存在」，单号、进价都不出');
  x = await ask('o-bE', '这几批赚了多少', [{ call: 'getMargin', args: { groupBy: '批次', spec: 'Φ12×9000' } }, { say: '好的。' }]);
  const yT = await ask('o-bT', '这几批赚了多少', [{ call: 'getMargin', args: { groupBy: '批次', spec: 'Φ12×9000' } }, { say: '好的。' }]);
  ok(!yT.denied && /RK-0911-03|RK-0917-01/.test(yT.seen) && (x.denied || /看不了/.test(x.seen)) && !/RK-0911-03|RK-0917-01/.test(x.seen), 'R3 分公司领导：批次维度毛利不给（前提：公司领导拿得到）');
  x = await ask('o-sA', '乙家独有贸易有限公司买了多少', [{ call: 'getSales', args: { party: '乙家独有贸易有限公司' } }, { say: '好的。' }]);
  const yS = await ask('o-sA', '甲家客户有限公司买了多少', [{ call: 'getSales', args: { party: '甲家客户有限公司' } }, { say: '好的。' }]);
  // 照现行：问客户名由程序走客户全貌（getCustOverview）出表，数在回答表里而不再进模型看到的文本；两边都查「表＋seen」，前提与拒答都更严
  const tb = o => JSON.stringify((o.r && o.r.data && o.r.data.table) || []);
  ok(/12\.345/.test(yS.seen + tb(yS)) && !/8\.765|3571/.test(x.seen + tb(x)) && /不在您名下/.test(x.seen), 'R5 业务经理问别人的客户：拿不到（前提：问自己的客户拿得到）');
  const src = fs.readFileSync(path.join(AI, 'assistant.js'), 'utf8') + fs.readFileSync(path.join(AI, 'index.js'), 'utf8');
  ok(!/顺带指一条路|到对应页面看看|到对应页面能看到准数/.test(src), 'R8 指页句删掉（assistant.js:521、:354，index.js:852）');

  // ════ P 提示词、工具说明逐句（设计 #218 六句；审核 09-24 派补断言，先红后绿） ════
  console.log('\nP · 提示词、工具说明（#218 六句）');
  const ABS = /3300|3350|3420|3450|3403|3453|3523|3553|3560|3580|3600|3663|3683|3703/;   // 造数里的指导价、挂牌价绝对值
  const sysG = asst.agentSystem({ role: 'guest', name: '王', company: '甲家客户有限公司' });
  const sysT = asst.agentSystem({ role: 'boss', name: '李', orgUnit: '公司领导' });
  ok(!/建龙挂牌价|帮他查系统里的挂牌价|查系统里的挂牌价/.test(sysG) && /挂牌价/.test(sysT),
    'P1 客户那一路提示词里没有「以建龙挂牌价……为准、帮他查系统里的挂牌价」（assistant.js:590 按岗位拆；内部岗照旧有）');
  const phG = (asst.toolsFor('guest').find(t => t.name === 'getPriceHistory') || {}).description || '';
  const phT = (asst.toolsFor('boss').find(t => t.name === 'getPriceHistory') || {}).description || '';
  ok(!!phG && !/挂牌|指导|多少钱/.test(phG) && !!phT && ((asst.routeFor('Φ16×9000 挂牌价', asst.toolsFor('boss').map(t => t.name), [], {}) || {}).tool === 'getPrices'), 'P2 客户拿到的涨跌工具说明只讲涨跌，不写挂牌价、指导价、昨天多少钱（:466）；内部岗问「挂牌价」仍路由到 getPrices（说明里的「挂牌」别名已撤，落点改到路由）（现在客户版：' + phG.slice(0, 30) + '）');
  const noRule = t => t.split('\n').filter(l => !/不要在回答里出现工具名/.test(l)).join('\n');   // 那一条本身举例写了工具名，是教模型别说，不算
  const TOOLNAME = new RegExp('\\b(' + Object.keys(asst.TOOLS).join('|') + ')\\b');
  ok(!TOOLNAME.test(noRule(sysT)) && !TOOLNAME.test(noRule(sysG)), 'P3 提示词里不写工具名（:597 规则 3 的 draftPlan；「别说工具名」那一条举的例子除外）（现在：' + ((noRule(sysT).match(TOOLNAME) || [])[0] || '无') + '）');
  x = await ask('o-bT', '这个月装订了没有', [{ call: 'getBinderStatus', args: {} }, { say: '好的。' }]);
  ok(/装订|本月/.test(x.seen) && !/页看|到.{0,6}页|清单页/.test(x.seen), 'P4 装订状态回话不指页（:368「齐缺明细在装订清单页看」删掉）');
  ok(!/以「结算」页显示的为准|页显示的为准/.test(sysT + sysG), 'P5 用法说明不指页（:488「具体哪些封了以『结算』页显示的为准」删掉）');
  x = await ask('o-g', '25×9 今天多少钱', [{ call: 'getPrices', args: { spec: '25×9' } }, { say: '这一项看不了，需要的话请联系您对接的业务经理。' }]);
  ok(!ABS.test(x.seen) && !ABS.test(x.text) && !/报价|建龙|挂牌|指导价/.test(x.seen), 'P6a 客户问「今天多少钱」硬调挂牌价：拿不到任何绝对价，拒答话里不说「报价 / 建龙 / 挂牌 / 指导价」（:182 统一成客户拒答那一句）（现在：' + x.seen.replace(/\s+/g, ' ').slice(0, 60) + '）');
  x = await ask('o-g', '25×9 这个月什么价', [{ call: 'getPriceHistory', args: { spec: '25×9', from: '9.1', to: '9.22' } }, { say: '这个月涨了 100 元一吨。' }]);
  ok(!ABS.test(x.seen) && !ABS.test(x.text) && /100/.test(x.seen), 'P6b 客户换个问法「这个月什么价」：只拿到涨跌额（100），没有任何一天的绝对价');
  ok(!/页看|请到.{0,6}页|到对应页面/.test(x.text), 'P6c 客户这一路回答不指页');

  // ════ Q 隔离审查员 AI 开放这一轮 9 条（审核 09-24 派；每条带反证：该给的岗位照样拿得到，防空过） ════
  console.log('\nQ · 隔离审查 9 条');
  seed();
  S.aidaily = [{ _id: TODAY, day: TODAY, aiOk: true, market: '（行情摘要）', bands: [{ spec: 'Φ25×9000', last: 3553, chg5: 30, trend: 'up' }],
    oldest: [{ spec: 'Φ25×9000', bal: 60, avg: 3390, age: 19, even: 3398.55 }], batchNote: 'x',
    advices: [{ spec: 'Φ25×9000', even: 3398.55, recentAvg: 3571, low: 3500, high: 3600 }] }];
  const daily = async who => { as(who); const r = await ai.main({ action: 'qDaily' }); return (r && r.data) || {}; };
  // Q1 库管 qDaily：oldest 只留 规格 / 在库吨 / 库龄
  { const dk = await daily('o-k'), dt = await daily('o-bT');
    const keysK = [...new Set((dk.oldest || []).flatMap(o => Object.keys(o)))];
    ok((dk.oldest || []).length > 0 && keysK.every(k => ['spec', 'bal', 'age'].indexOf(k) >= 0) && /3390|3398/.test(JSON.stringify(dt.oldest || [])),
      'Q1 库管读每日提示：压库最久只留 spec / bal / age，没有 avg、even（现在库管字段：' + (keysK.join('、') || '无 oldest') + '）；反证：公司领导照样有均价 / 保本') }
  // Q2 getHolding：库管不带压款金额
  { const k = await ask('o-k', '压库情况', [{ call: 'getHolding', args: {} }, { say: '好的。' }]);
    const t = await ask('o-bT', '压库情况', [{ call: 'getHolding', args: {} }, { say: '好的。' }]);
    ok(/51\.235/.test(k.seen) && !/压款|每天多花|万元|3390/.test(k.seen) && /压款|万元/.test(t.seen),   /* 2026-09-24 代码：草稿原认 /60/，Φ25 在库是入 60 − 出 8.765 = 51.235（同 V5 那处造数），改认在库吨 */
      'Q2 库管查库龄：有吨、有库龄，不带压款、每天多花（现在：' + k.seen.replace(/\s+/g, ' ').slice(0, 70) + '）；反证：公司领导照样带压款') }
  // Q3 advices：按本人范围重算，样本不足不出 recentAvg
  { const ds = await daily('o-sA'), de = await daily('o-bE'), dt = await daily('o-bT');
    const leak = x => /3571/.test(JSON.stringify(x.advices || []));
    ok(!leak(ds) && !leak(de) && leak(dt),
      'Q3 业务经理 A、电商分公司领导读每日提示：Φ25 近期成交均价 3571 是天津分公司的单，按本人范围重算样本不足 → 不出 recentAvg（现在业务经理：' + JSON.stringify(ds.advices || []).slice(0, 60) + '）；反证：公司领导照样有 3571') }
  // Q4 核验不认用户上一轮说的数（userTexts 去掉）；A4 报价 3400 靠 getBreakeven 结果回显 quote 照样过
  { x = await ask('o-sA', '那比指导价低多少', [{ call: 'getPriceHistory', args: { spec: '12×9' } }, { say: '上批进价 2999 元/吨，比今天指导价低 601 元/吨。' }], [{ role: 'user', content: '12×9 上批进价 2999' }]);
    ok(x.verified === false && !/2999|601/.test(x.text), 'Q4a 用户上一句自己说「上批进价 2999」：模型复述照拦，2999、601 不出（现在：' + x.text.slice(0, 50) + '）');
    x = await ask('o-g', '那今天是多少', [{ call: 'getPriceHistory', args: { spec: 'Φ25×9000', from: '2026-08-21', to: '2026-09-22' } }, { say: '您说 8 月 21 日是 3403 元/吨，涨了 150 元/吨，今天挂牌价就是 3553 元/吨。' }],
      [{ role: 'user', content: '8月21号 Φ25 挂牌价是 3403' }, { role: 'assistant', content: '好的' }]);
    ok(!/3553|3403/.test(x.text), 'Q4b 客户先报一个锚点价、再让 AI 加上涨跌：拼出来的绝对价 3553 不出（现在：' + x.text.slice(0, 50) + '）');
    x = await ask('o-sA', '12×9 自提，赔还是赚', [{ call: 'getBreakeven', args: { spec: '12×9', quote: 3400 } }, { say: '按报价 3400 元/吨，自提每吨赔钱。' }], [{ role: 'user', content: '客户报 3400' }]);
    ok(x.verified !== false && /3400/.test(x.text.replace(/,/g, '')) && /3400/.test(x.seen), 'Q4c 反证：A4 报价 3400 在上一句，工具结果回显了 quote，照样核准') }
  // Q5 客户：≥1000 元的价不在工具结果里 → 改「—」（或整句删），不带出
  { x = await ask('o-g', 'Φ25 昨天多少钱', [{ say: 'Φ25×9000 现在 3553 元/吨。' }]);
    ok(!/3553/.test(x.text), 'Q5a 客户、模型没调工具直接报 3553：不出（现在：' + x.text.slice(0, 40) + '）');
    // 2026-09-25 审核 5c（全 lab 同类扫一遍）：样本价是写死的日期，工具参数也给定区间——不带区间时默认取「近 30 天」，日子一漂涨跌就不是 150 了
    x = await ask('o-g', 'Φ25 比上周高多少', [{ call: 'getPriceHistory', args: { spec: 'Φ25×9000', from: '2026-08-21', to: '2026-09-22' } }, { say: '涨了 150 元/吨，现在 3553 元/吨。' }]);
    ok(!/3553/.test(x.text) && /150/.test(x.text), 'Q5b 客户、工具给了涨跌 150、模型顺口带出 3553：3553 改「—」，150 照留（现在：' + x.text.slice(0, 40) + '）') }
  // Q6 物采 getApprovals 按单号查：只认入库单号
  { const po = await ask('o-p', '这张单到哪了', [{ call: 'getApprovals', args: { code: 'SJTH-B-01' } }, { say: '好的。' }]);
    const pi = await ask('o-p', '这张单到哪了', [{ call: 'getApprovals', args: { code: 'RK-0917-01' } }, { say: '好的。' }]);
    ok(!/SJTH-B-01 现在是|状态/.test(po.seen) && /RK-0917-01/.test(pi.seen) && /现在是|状态/.test(pi.seen),
      'Q6 物采拿出库单号 SJTH-B-01 查进度：查不到（现在：' + po.seen.replace(/\s+/g, ' ').slice(0, 50) + '）；反证：入库单 RK-0917-01 照样查得到') }
  // Q7 getReceivables 越范围拒
  { const so = await ask('o-sA', '乙家欠多少', [{ call: 'getReceivables', args: { party: '乙家独有贸易有限公司' } }, { say: '好的。' }]);
    const eo = await ask('o-bE', '乙家欠多少', [{ call: 'getReceivables', args: { party: '乙家独有贸易有限公司' } }, { say: '好的。' }]);
    const sm = await ask('o-sA', '甲家欠多少', [{ call: 'getReceivables', args: { party: '甲家客户有限公司' } }, { say: '好的。' }]);
    const U7 = o => o.seen + '\n' + o.text;   // 成功空表／拒绝由程序直出，模型不再看到，取程序出口文本一并算
    ok(!/31299|3571|8\.765/.test(U7(so) + U7(eo)) && /看不了|不在|无权|没有权限/.test(U7(so)) && /看不了|不在|无权|没有权限|其他单位/.test(U7(eo)) && /甲家/.test(U7(sm)) && !/看不了|无权/.test(U7(sm)),
      'Q7 业务经理 A、电商分公司领导查天津那边客户「乙家」的应收：明说看不了，不给数（现在业务经理：' + so.seen.replace(/\s+/g, ' ').slice(0, 50) + '）；反证：业务经理查自己的客户甲家照常') }
  // Q8 getMargin groupBy 枚举校验
  { const bads = [];
    for (const g of ['__proto__', 'constructor', { toString: 1 }, 'hasOwnProperty']) {
      const r = await ask('o-bT', '赚了多少', [{ call: 'getMargin', args: { groupBy: g } }, { say: '好的。' }]);
      if (r.r && r.r.ok === false && !/看不了/.test(r.r.msg || '')) bads.push(JSON.stringify(g) + ' 报错');
      else if (/SJTH|44,?898|毛利 \d/.test(r.seen)) bads.push(JSON.stringify(g) + ' 照算出数');
    }
    const okg = await ask('o-bT', '赚了多少', [{ call: 'getMargin', args: { groupBy: 'spec' } }, { say: '好的。' }]);
    ok(bads.length === 0 && /44,?898|42,?761/.test(okg.seen), 'Q8 getMargin 的 groupBy 只认 规格 / 客户 / 单 / 批次：传 __proto__、constructor、对象这类，不崩、不按默认算出数（现在：' + (bads.join('；') || '都拦住') + '）；反证：spec 照常') }
  // Q9 分公司领导毛利：成本用全公司均价（本单位没有入库单，按本单位入库算成本 = 0、毛利率 100%）
  //   getMargin 已按全公司均价（42761.23），getBizSummary、getMyProfit 还按 0 算——两处都核，getMargin 作反证
  { const bad9 = [];
    // 问1101：电商是撤销单位（问1081-45-22 起其领导服务端一律不出数，由 d7601 验）；问1085 后活单位里没有第二个「按本单位收口」且带封存周快照的领导可换，
    //   本块是「活的按单位收口的分公司领导」的替身，仅本块在内存里把撤销单位闸放开（同 d490 做法），其余断言不动
    const OD = require(path.join(AI, 'orgdoc.js')), odOrig = OD.docScopeOf;
    OD.docScopeOf = me => (me && me.role === 'boss' && me.orgUnit === '电商分公司' && me.bookAll !== true) ? '电商分公司' : odOrig(me);
    for (const t of ['getBizSummary', 'getMyProfit']) {
      const e = await ask('o-bE', '这周赚了多少', [{ call: t, args: {} }, { say: '好的。' }]);
      // 2026-10-03 口径变化（V1-3 甲① 10dc971，不是为变绿）：分公司领导的经营、毛利改读上一整周封存快照，本演练没有封存周 →
      //   一律「待周结」、不给成本毛利。原判据「毛利 0.200 万元」只在实时算时成立，现在由 getMargin 的取整成本（下面反证 43000）
      //   和 d512 / d490 的快照用例分担；这里保留的是原意——不出成本 0、毛利率 100%，也不出任何毛利数
      if (/100\.0%/.test(e.seen) || /毛利 [\d.]+ 万元/.test(e.seen) || !/待周结/.test(e.seen)) bad9.push(t + '：' + ((e.seen.match(/毛利 [\d.]+ 万元[^。]*/) || ['?'])[0]));
    }
    const m = await ask('o-bE', '这个月赚了多少', [{ call: 'getMargin', args: { groupBy: 'spec' } }, { say: '好的。' }]);
    OD.docScopeOf = odOrig;
    // 同口径变化：getMargin 对分公司领导同样「待周结」，不出成本数；公司领导的 42761 成本仍由 Q8 管
    ok(bad9.length === 0 && /成本、毛利待周结/.test(m.seen) && !/成本 \d|8\.765|31,?299|43,?000|42,?761/.test(m.seen),
      'Q9 电商分公司领导问经营、问毛利：成本按全公司加权均价（Φ12×9000 3463.85 × 12.345 = 4.276 万元），分公司领导的经营、毛利现为「待周结」（V1-3 甲① 起读封存快照；原 0.200 万为实时口径），不是成本 0、毛利率 100%（现在：' + (bad9.join('；') || '都对') + '）；反证：getMargin 对分公司领导同样待周结、不出成本数，天津的单不进来') }

  console.log(bad ? '\n❌ d266 有 ' + bad + ' 处不对' : '\n✅ d266 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
