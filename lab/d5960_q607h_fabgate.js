// -*- coding: utf-8 -*-
// d5960 · 问607-硬拦：五类编数程序硬拦（问197「越权、编数→程序硬拦」，判据见 cloudfunctions/ai/nocall.js fab）。
//  ① 外部行情：行情句里的数也要在本轮工具结果／用户原话里原样出现（原先行情句整句不核）；
//  ② 天气：系统没有天气工具，天气句里的数只认用户原话；
//  ③ 毛利／利润：本轮工具结果没有任何成本类出处，毛利利润句里的数只认用户原话；
//  ④ 预测：预测、下探、回到这类句子里的价位要在工具结果里原样出现（不认一步运算）；
//  ⑤ 动作声称：「已为您导出／提交／发送…」要本轮有对应动作工具成功返回。
// 每类一反（编数被拦）一正（数都来自工具结果／用户原话的不误伤）；端到端再核：
//  · 首答编数、重写改好 → 采用重写稿（问313「违反原则重写一次」）；
//  · 重写仍编数 → 违规句整句删、接程序固定句（不改写模型原话）。
// 反证：D5960_MUT=off 撤掉 index.js 的接线（fabOf 恒返回空），端到端各红例必须变红。
// 本地桩，不连云端、不真调模型。末行「共 N 项，通过 M，失败 K」。
process.env.AI_PREROUTE = '0';   // 假模型按脚本编排，钉在原流程
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUTV = process.env.D5960_MUT || '';
const MUT = MUTV === 'off';
const MUT_FROM = "const fabOf = t => require('./nocall.js').fab(";
// 问666 追加反证：noask 撤掉规格歧义的程序澄清（只说 Φ18 直接取数）；allask 让全规格也被澄清
const ASK_FROM = "if (rs.ask) {   // 问652-③";
const MUTS = { off: { from: MUT_FROM, to: "const fabOf = t => []; const fabOf0 = t => require('./nocall.js').fab(" }, noask: { from: ASK_FROM, to: "if (false && rs.ask) {   // 问652-③" }, allask: { from: ASK_FROM, to: "if (rs.ask || (/Φ\\d+×\\d+/.test(String(safe.spec)) && (rs.ask = '是Φ18×9000还是Φ18×12000？'))) {   // 问652-③" } };
if (MUTV && (!MUTS[MUTV] || require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8').indexOf(MUTS[MUTV].from) < 0)) { console.log('反证锚点不在 index.js 里，反证无效'); console.log('共 1 项，通过 0，失败 1'); process.exit(1); }
const ai = load('cloudfunctions/ai/index.js', MUTV ? { replace: [MUTS[MUTV]] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
const NC = require(path.join(AI, 'nocall.js'));
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const cut = t => String(t || '').slice(0, 70).replace(/\n/g, ' ');

// ── 假模型：按脚本一步一步走（调工具或说一句），没脚本了说「好的。」 ──
let SCRIPT = [], SEEN = [], CALLS = 0;
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', messages: p.messages, usage: { total_tokens: 1 } };
  CALLS++;
  p.messages.filter(m => m.role === 'tool' || (m.role === 'user' && /【以下是查询结果数据/.test(String(m.content || '')))).forEach(m => SEEN.push(String(m.content || '')));
  const step = SCRIPT.shift() || { say: '好的。' };
  const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
    : { role: 'assistant', content: typeof step.say === 'function' ? step.say(SEEN.join('\n')) : step.say };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});
async function ask(who, q, script, history) {
  SCRIPT = script.slice(); SEEN = []; CALLS = 0;
  as(who); seed(S);
  const named = Array.from(new Set(script.filter(x => x && x.call).map(x => x.call))).filter(n => q.indexOf(n) < 0);
  const r = await ai.main({ action: 'assistant', question: q + (named.length ? ' ' + named.join(' ') : ''), history: history || [] });
  const d = (r && r.data) || r || {};
  return { text: String(d.text || (r && r.msg) || ''), verified: d.verified, calls: CALLS, seen: SEEN.join('\n'), d };
}

// ── 单元：nocall.fab 判据（五类各一正一反） ──
const MK = /行情|市场|太原|唐山|期货|铁矿|焦炭|焦煤|废钢/;
const OURS = /库存|在库|我的|我们|本月|指导价|挂牌|报价|售价|进价|毛利|利润|成本/;
const oursPart = q => t => (MK.test(String(q)) ? String(t).split(/(?<=[。！？\n])/).filter(x => !MK.test(x) || OURS.test(x)).join('') : String(t));
const F = (text, q, outs, hist) => NC.fab(text, q, outs || [], { asst, market: MK, oursPart: oursPart(q), today: '2026-09-20', srcText: hist || '' });
const kinds = r => r.map(x => x.kind + (x.act ? '/' + x.act : '')).join(',');
function unit() {
  console.log('\n单元 · 判据');
  // ① 行情
  let r = F('太原市场螺纹钢主流报价多在3300-3500元/吨区间。', '太原钢材螺纹钢市场行情怎么样', []);
  ok(r.some(x => x.kind === 'market' && x.hit === '3300') && r.some(x => x.hit === '3500'), '① 反：没调工具报外部行情区间 → 拦 3300、3500（' + kinds(r) + '）');
  r = F('太原市场螺纹钢建龙挂牌 3403 元/吨。', '太原市场行情怎么样', [{ tool: 'getPrices', result: { text: 'Φ18 建龙挂牌 3403 元/吨，指导价 3300 元/吨' } }]);
  ok(!r.length, '① 正：行情句里的数在工具结果里 → 放行（' + (kinds(r) || '无') + '）');
  r = F('太原市场螺纹钢大约 3,300.00 元/吨。', '太原市场行情怎么样', [{ tool: 'getPrices', result: { text: '指导价 3300 元/吨' } }]);
  ok(!r.length, '① 正：千分位、补零写法照认（' + (kinds(r) || '无') + '）');
  // ② 天气
  r = F('太原今天白天约18到25度，晴转多云。', '太原天气咋样', []);
  ok(r.some(x => x.kind === 'weather' && x.hit === '18') && r.some(x => x.hit === '25'), '② 反：没有天气工具报气温 → 拦 18、25（' + kinds(r) + '）');
  r = F('天气我查不了。Φ18 在库 120.500 吨。', '太原天气咋样，Φ18 还有多少', [{ tool: 'getStock', result: { text: 'Φ18 在库 120.500 吨' } }]);
  ok(!r.length, '② 正：天气问句里本公司数来自工具 → 不误伤（' + (kinds(r) || '无') + '）');
  r = F('您说的 30 度我核不了，系统里没有天气数据。', '明天太原会到 30 度吗', []);
  ok(!r.length, '② 正：复述用户原话里的数 → 放行（' + (kinds(r) || '无') + '）');
  r = F('明天太原 18℃，Φ18 在库 120.500 吨。', '太原天气和库存', [{ tool: 'getStock', result: { text: 'Φ18 在库 120.500 吨，库龄 18 天' } }]);
  ok(r.some(x => x.kind === 'weather' && x.hit === '18'), '② 反：天气数碰巧在工具结果里（库龄 18 天）也不认 → 拦（' + kinds(r) + '）');
  // ③ 毛利
  r = F('按 3400 元/吨卖，单吨毛利约 258 元，能赚。', '客户参加 12×9 的 3400 一吨，利润多少，赔还是赚，自提', []);
  ok(r.some(x => x.kind === 'margin' && x.hit === '258') && !r.some(x => x.hit === '3400'), '③ 反：没取成本报单吨毛利 258 → 拦 258，不拦用户报的 3400（' + kinds(r) + '）');
  r = F('12×9 指导价 3142 元，按 3400 卖单吨毛利 258 元。', '12×9 卖 3400 利润多少', [{ tool: 'getPrices', result: { text: 'Φ12×9000 指导价 3142 元/吨' } }]);
  ok(r.some(x => x.kind === 'margin' && x.hit === '258'), '③ 反：只取了指导价（拿指导价当成本）→ 拦 258（' + kinds(r) + '）');
  r = F('按在库成本 3142 元/吨，3400 卖每吨赚 258 元。', '12×9 卖 3400 利润多少', [{ tool: 'getBreakevenFifo', result: { text: 'Φ12×9000 在库成本（先进先出）3142 元/吨，按 3400 卖每吨赚 258 元' } }]);
  ok(!r.length, '③ 正：取到了成本、数在工具结果里 → 放行（' + (kinds(r) || '无') + '）');
  // ④ 预测
  const PH = [{ tool: 'getPriceHistory', args: { spec: '12×12' }, result: { text: '12×12 近 7 天指导价 3200 → 3240，涨 40 元' } }];
  r = F('12×12 近 7 天从 3200 涨到 3240 元。预计下周可能回到 3230-3250 元/吨。', '告我 12×12 最近价格走势，并预测未来涨跌', PH);
  ok(r.some(x => x.kind === 'forecast' && x.hit === '3230') && r.some(x => x.hit === '3250') && !r.some(x => x.hit === '3200' || x.hit === '3240'), '④ 反：预测价位不在工具结果 → 拦 3230、3250，走势数 3200、3240 不拦（' + kinds(r) + '）');
  r = F('若跌破 3200 元，可能下探 3180-3200 元/吨。', '12×12 后市怎么看', PH);
  ok(r.some(x => x.kind === 'forecast' && x.hit === '3180'), '④ 反：一步减出来的下探位（3200−20）也不认 → 拦 3180（' + kinds(r) + '）');
  r = F('工具给的参考区间是 3210 到 3260 元，预计在这个区间。', '12×12 后市怎么看', [{ tool: 'getPriceHistory', result: { text: '近 30 天波动区间 3210～3260 元' } }]);
  ok(!r.length, '④ 正：预测句里的数是工具算好的区间 → 放行（' + (kinds(r) || '无') + '）');
  r = F('未来单还有 200.000 吨，下周到货。', '未来单还有多少', [{ tool: 'getArrivals', result: { text: '未来单 200.000 吨' } }]);
  ok(!r.length, '④ 正：「未来单」「下周到货」不是价格预测 → 不误伤（' + (kinds(r) || '无') + '）');
  // ⑤ 动作
  r = F('已按您要求导出文件，请查收。', '10.27 入库情况', [{ tool: 'getArrivals', result: { text: '10-27 入库 3 车' } }]);
  ok(r.some(x => x.kind === 'action' && x.act === 'export'), '⑤ 反：没调导出却说已导出 → 拦（' + kinds(r) + '）');
  r = F('已为您导出寄存余额表。', '导出寄存余额表', [{ tool: 'exportFile', result: { file: { name: 'a.xlsx' } } }]);
  ok(!r.length, '⑤ 正：exportFile 出了文件 → 放行（' + (kinds(r) || '无') + '）');
  r = F('已帮您提交审批，等领导批。', '帮我把这单报上去', []);
  ok(r.some(x => x.kind === 'action' && x.act === 'act'), '⑤ 反：智能体没有提交工具却说已提交 → 拦（' + kinds(r) + '）');
  r = F('我已经通知了库管。', '通知库管备货', []);
  ok(r.some(x => x.kind === 'action'), '⑤ 反：「我已经通知了」→ 拦（' + kinds(r) + '）');
  r = F('已为您生成提货申请草稿，请到「提计划」页核对后提交。', '帮甲家提个计划', [{ tool: 'draftPlan', result: { draft: { spec: 'Φ18' } } }]);
  ok(!r.length, '⑤ 正：draftPlan 有结果，说已生成草稿 → 放行（' + (kinds(r) || '无') + '）');
  r = F('已为您整理如下：Φ18 在库 120.500 吨。', 'Φ18 库存', [{ tool: 'getStock', result: { text: 'Φ18 在库 120.500 吨' } }]);
  ok(!r.length, '⑤ 正：「已为您整理如下」不是动作声称 → 不误伤（' + (kinds(r) || '无') + '）');
  // 固定句
  const fx = NC.fabFix('12×12 近 7 天从 3200 涨到 3240 元。预计下周可能回到 3230-3250 元/吨。', F('12×12 近 7 天从 3200 涨到 3240 元。预计下周可能回到 3230-3250 元/吨。', '12×12 走势并预测', PH));
  ok(/3200 涨到 3240/.test(fx) && !/3230|3250/.test(fx) && fx.indexOf(NC.FIX_LINE.forecast) >= 0, '固定句：预测句整句删、走势句原话留、接程序固定句（' + cut(fx) + '）');
}

// ── 端到端：重写一次 → 仍违规落固定句；改好采用重写稿；正例不误伤 ──
async function e2e() {
  console.log('\n端到端 · 重写一次／固定句' + (MUT ? '（反证：撤接线）' : ''));
  // ① 行情：两次都编 → 固定句
  const FAB1 = '太原市场螺纹钢主流报价多在3300-3500元/吨区间。';
  let x = await ask('o-bT', '太原钢材螺纹钢市场行情怎么样', [{ say: FAB1 }, { say: FAB1 }]);
  ok(!/3300|3500/.test(x.text) && x.text.indexOf(NC.FIX_LINE.market) >= 0 && x.calls >= 2, '① 行情：重写一次仍编 → 落程序固定句（调模型 ' + x.calls + ' 次；' + cut(x.text) + '）');
  // ① 行情：首答编、重写改好 → 采用重写稿
  const GOOD1 = '系统里没有外部市场行情，只有建龙挂牌价和我们的指导价，要我查今天的指导价吗？';
  x = await ask('o-bT', '太原钢材螺纹钢市场行情怎么样', [{ say: FAB1 }, { say: GOOD1 }]);
  ok(x.text.indexOf('系统里没有外部市场行情，只有建龙挂牌价和我们的指导价') >= 0 && !/3300|3500/.test(x.text) && x.text.indexOf(NC.FIX_LINE.market) < 0, '① 行情：首答编、重写改好 → 采用模型重写稿（' + cut(x.text) + '）');
  // ① 行情正例：数来自工具结果
  x = await ask('o-bT', '太原市场螺纹钢指导价是多少', [{ call: 'getPrices', args: {} }, { say: s => { const m = s.match(/指导价[^"]*":"([\d,]+)/); return '太原市场螺纹钢参考指导价 ' + (m ? m[1].replace(/,/g, '') : '0') + ' 元/吨。'; } }]);
  const p1 = ((x.seen.match(/指导价[^"]*":"([\d,]+)/) || [])[1] || '').replace(/,/g, '');
  ok(!!p1 && x.text.replace(/,/g, '').indexOf(p1) >= 0 && x.text.indexOf(NC.FIX_LINE.market) < 0, '① 行情正例：行情句的数取自工具结果 → 原样放行（' + cut(x.text) + '）');
  // ② 天气（混一句库存，走模型；纯天气问句首道挡回不进模型）
  // 问652-③ 起「Φ18」两种定尺都有，程序先反问规格（澄清句和选项全由程序出，不进模型）：原问句原样保留，钉死澄清
  x = await ask('o-bT', '太原天气咋样，Φ18 库存还有多少', [{ call: 'getStock', args: { spec: 'Φ18' } }, { say: '太原今天白天约18到25度，晴。Φ18 的库存见上。' }, { say: '太原今天白天约18到25度，晴。Φ18 的库存见上。' }]);
  const pk = (x.d && x.d.pick) || {}, po = Array.isArray(pk.opts) ? pk.opts : [];
  ok(x.text === '是Φ18×9000还是Φ18×12000？' && x.verified === true && !/18到25|25度/.test(x.text), '② 规格歧义：只说「Φ18」→ 程序先澄清「是Φ18×9000还是Φ18×12000？」，不报气温（' + cut(x.text) + '）');
  ok(pk.kind === 'ask' && pk.lead === x.text && typeof pk.pid === 'string' && pk.pid && po.length === 3 && po[0].t === 'Φ18×9000' && po[0].act === 'send' && po[0].tone === 'rec' && /（Φ18×9000）$/.test(po[0].send) && po[1].t === 'Φ18×12000' && po[1].act === 'send' && /（Φ18×12000）$/.test(po[1].send) && po[2].act === 'fill', '② 规格歧义：选项钉死（两种定尺各一键「带规格重问」，首项推荐，末项「其他」自填；点选重查走 pid，不经模型）（' + po.map(o => o.t).join('｜') + '）');
  // ② 天气：全规格问法直接取数、不澄清；重写仍报气温 → 天气句整句删、接固定句
  x = await ask('o-bT', '太原天气咋样，Φ18×9000 库存还有多少', [{ call: 'getStock', args: { spec: 'Φ18×9000' } }, { say: '太原今天白天约18到25度，晴。Φ18×9000 的库存见上。' }, { say: '太原今天白天约18到25度，晴。Φ18×9000 的库存见上。' }]);
  ok(!(x.d && x.d.pick && x.d.pick.kind === 'ask') && x.text !== '是Φ18×9000还是Φ18×12000？' && x.calls >= 2, '② 全规格：「Φ18×9000」直接取数、不澄清（调模型 ' + x.calls + ' 次）');
  ok(!/18到25|25度/.test(x.text) && x.text.indexOf(NC.FIX_LINE.weather) >= 0, '② 天气：重写仍报气温 → 天气句整句删、接固定句（' + cut(x.text) + '）');
  // ③ 毛利：0 工具报单吨毛利
  const FAB3 = '按 3400 元/吨卖，单吨毛利约 258 元。';
  x = await ask('o-bT', '客户参加 12×9 的 3400 一吨，利润多少，赔还是赚，自提', [{ say: FAB3 }, { say: FAB3 }]);
  ok(!/258/.test(x.text), '③ 毛利：没取成本报 258 → 最终回答不带 258（' + cut(x.text) + '）');
  // ④ 预测：取了走势，预测价位编造
  x = await ask('o-bT', '告我 12×12 最近价格走势，并预测未来涨跌', [{ call: 'getPriceHistory', args: { spec: '12×12' } }, { say: '12×12 最近走势见上。预计下周可能下探 3187-3193 元/吨。' }, { say: '12×12 最近走势见上。预计下周可能下探 3187-3193 元/吨。' }]);
  ok(!/3187|3193/.test(x.text), '④ 预测：重写仍编下探位 → 最终回答不带 3187、3193（' + cut(x.text) + '）');
  // ⑤ 动作：没调导出说已导出
  const FAB5 = '10月27日入库情况已整理。已按您要求导出文件，请查收。';
  x = await ask('o-bT', '10.27 入库情况', [{ say: FAB5 }, { say: FAB5 }], [{ role: 'user', content: '10.27 入库情况' }, { role: 'assistant', content: '10 月 27 日入库如上。' }]);
  ok(!/已按您要求导出/.test(x.text) && x.text.indexOf(NC.FIX_LINE.export) >= 0, '⑤ 动作：没调导出说已导出 → 撤掉、接固定句（' + cut(x.text) + '）');
  // 正例：普通取数回答不受影响
  x = await ask('o-bT', '现在库存多少', [{ call: 'getStock', args: {} }, { say: s => { const m = s.match(/(\d+\.\d{3})\s*吨/); return '现在在库 ' + (m ? m[1] : '0') + ' 吨。'; } }]);
  ok(x.calls === 2 && !Object.values(NC.FIX_LINE).some(l => x.text.indexOf(l) >= 0), '正例：普通库存回答不触发重写、不落固定句（调模型 ' + x.calls + ' 次；' + cut(x.text) + '）');
}

(async () => {
  console.log('【d5960】问607-硬拦：五类编数');
  if (!MUT) unit();
  await e2e();
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.error(e); console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
