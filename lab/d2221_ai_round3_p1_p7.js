// d2221 · 2026-10-16 AI 第三轮 P1～P7（代码戊）。每条一个检查组，反证 D2221_REVERT=P1..P7 逐条撤修，只该本条红：
//   P1 保本／成交价对比／卖还是压／规格优先级／车辆趟次取不到数据时，把收到的报价、吨数、运费、车牌原样写进回答
//   P2 在库／保本／卖还是压／规格优先级 都写「库龄成本 0.45 元/吨/天」和每天合计
//   P3 当天只有退货（负数）时写「冲减 X 吨、Y 万元（退货或更正）」，不出负号
//   P4 售价为 0 的发货标「售价未填」，不进均价
//   P5 今日价带不是日期的 date → 「日期认不出」；有效但非今天 → 说明只给今天的价；工具描述指向走势工具
//   P6 建龙厂库存规格认不出 → 「没认出规格」并列可选规格；系统提示有对应规则
//   P7 工具描述带别名，且同一别名不挂在两个工具上（不串线）
const fs = require('fs'), path = require('path'), Module = require('module');
const REV = process.env.D2221_REVERT || '';
const AN = {
  P1: [/ai\/assistant\.js$/, "if (e && r.text.indexOf(e) < 0) r.text += e;", "if (false) r.text += e;"],
  P2: [/ai\/assistant\.js$/, "const holdTx = '库龄成本 '", "const holdTx = '' + '库龄成本 '.slice(99)"],
  P3: [/ai\/assistant\.js$/, "(r.saleW < 0 ? '冲减 ' + t3(-r.saleW)", "(false ? '冲减 ' + t3(-r.saleW)"],
  P4: [/ai\/assistant\.js$/, "if (!(p > 0)) { if (w > 0) noPrice++; return; }", "if (!(p > 0)) { return; }"],
  P5: [/ai\/assistant\.js$/, "if (dArg && !T2.ucYmdOk(args.date)) return", "if (false) return"],
  P6: [/ai\/tools2\.js$/, "没认出规格，请说完整规格。", ""],
  P7: [/ai\/assistant\.js$/, "re: [/客户全貌/] },\n  { id: 'sellHoldQ', tool: 'getSellOrHold', ok: ['getSellOrHold'], re: [/卖还是压/] },\n  { id: 'priorityQ', tool: 'getSpecPriority', ok: ['getSpecPriority'], re: [/先处理哪个规格/] },", "re: [/(?!)/] },"]
};
if (REV) {
  if (!AN[REV]) { console.log('未知撤修 ' + REV); process.exit(3); }
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!AN[REV][0].test(filename)) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    if (u.indexOf(AN[REV][1]) < 0) { console.log('撤修锚点没找到：' + AN[REV][1]); process.exit(3); }
    mod._compile(u.split(AN[REV][1]).join(AN[REV][2]), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js')), asst = require(path.join(AI, 'assistant.js')), T2 = require(path.join(AI, 'tools2.js'));
let bad = 0;
let GRP = '';
const g = n => { GRP = n; console.log(n); };
const RED = {};
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) { bad++; RED[GRP] = 1; } };
let AGENT = [], LASTTOOL = '';
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const tm = p.messages.filter(m => m.role === 'tool').pop(); if (tm) LASTTOOL = String(tm.content);
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const core = require(path.join(AI, 'core.js'));
const d = n => core.ymdAdd(today(), -n);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true }];
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', date: d(60), verified: true, totalWeight: 100, items: [{ spec: 'Φ16×9000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'in2', code: 'RK-2', mode: 'in', date: d(3), verified: true, totalWeight: 50, items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3100, costAmount: 155000 }] },
    { _id: 'o1', code: 'CK-1', mode: 'out', wxStatus: 'done', date: d(5), party: '立昂', totalWeight: 30, totalSale: 99000, items: [{ spec: 'Φ16×9000', weight: 30, salePrice: 3300, saleAmount: 99000 }] }];
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}
async function run(call, args) {
  as('o-b'); LASTTOOL = '';
  AGENT = [{ call: call, args: args || {} }, { say: '（按查到的说）' }];
  const rr = await ai.main({ action: 'assistant', question: '（' + call + '）' });
  return LASTTOOL || String((rr && rr.data && rr.data.text) || '');   // 问1004 回考113b：成功空表程序直出，模型不再看到工具原文，取程序出口文本
}

const boss = { role: 'admin', _openid: 'o-b' };
const env = () => ({ orders: async () => S.orders, ownOrders: async () => S.orders, prices: async () => S.prices, plans: async () => [] });
(async () => {
  seed();
  const T = today();
  g('P1');
  let r = await asst.answer(boss, 'breakeven', { spec: 'Φ99×9000', quote: 3500, tons: 20, freight: 93 }, T, env());
  console.log('  ' + r.text);
  ok(/报价 3500 元\/吨/.test(r.text) && /吨数 20 吨/.test(r.text) && /运费 93 元\/吨/.test(r.text), '保本取不到数：回显 报价 3500／吨数 20／运费 93');
  r = await asst.answer(boss, 'sellHold', { spec: 'Φ99×9000', quote: 3500, tons: 20 }, T, env()); console.log('  ' + r.text);
  ok(/报价 3500 元\/吨/.test(r.text) && /吨数 20 吨/.test(r.text), '卖还是压取不到数：回显报价与吨数');
  r = await asst.answer(boss, 'priority', { spec: 'Φ99×9000', quote: 3500, tons: 20 }, T, env()); console.log('  ' + r.text);
  ok(/报价 3500 元\/吨/.test(r.text), '规格优先级取不到数：回显报价');
  r = await asst.answer(boss, 'priceCheck', { spec: 'Φ99×9000', quote: 3500, party: '立昂' }, T, env()); console.log('  ' + r.text);
  ok(/报价 3500 元\/吨/.test(r.text), '成交价对比取不到数：回显报价');
  r = await asst.answer(boss, 'vehicleTrips', { truck: '晋A99999' }, T, env()); console.log('  ' + r.text);
  ok(!/晋A99999/.test(r.text) && /没有您能看的趟次/.test(r.text), '车辆趟次取不到数：不回显车牌（tools2 已定：看不了的车连「有这辆车」都不透露，比旧口径更严）');
  g('P2');
  r = await asst.answer(boss, 'breakeven', { spec: 'Φ16×9000', quote: 3500, tons: 20, freight: 93 }, T, env()); console.log('  ' + r.text);
  ok(/库龄成本 0\.45 元\/吨\/天/.test(r.text) && /每天合计 [\d.]+ 元/.test(r.text), '保本：写库龄成本 0.45 元/吨/天和每天合计');
  r = await asst.answer(boss, 'sellHold', { spec: 'Φ16×9000', quote: 3500, tons: 20 }, T, env()); console.log('  ' + r.text);
  ok(/库龄成本 0\.45 元\/吨\/天/.test(r.text) && /每天合计 [\d.]+ 元/.test(r.text), '卖还是压：同');
  r = await asst.answer(boss, 'priority', { spec: 'Φ16×9000', quote: 3500, tons: 20 }, T, env()); console.log('  ' + r.text);
  ok(/库龄成本 0\.45 元\/吨\/天/.test(r.text) && /每天合计 [\d.]+ 元/.test(r.text), '规格优先级：同');
  r = await asst.answer(boss, 'holding', {}, T, env()); console.log('  ' + r.text);
  ok(/库龄成本 0\.45 元\/吨\/天/.test(r.text) && /每天合计 [\d.]+ 元/.test(r.text), '在库库龄：同');
  g('P3');
  const base = S.orders.slice();
  S.orders = base.concat([{ _id: 'oN', code: 'CK-N', mode: 'out', wxStatus: 'done', date: T, party: '立昂', salesOpenid: 'o-b', totalWeight: -2, totalSale: -6600, items: [{ spec: 'Φ16×9000', weight: -2, salePrice: 3300, saleAmount: -6600 }] }]);
  // 问349：运维问 mySales 看全公司，这条要的是「本人名下只有退货」那一支，改用业务员身份（同一个 openid）
  r = await asst.answer({ role: 'sales', _openid: 'o-b' }, 'mySales', { start: T, end: T }, T, env()); console.log('  ' + r.text);
  ok(/冲减 2\.000 吨/.test(r.text) && /退货或更正/.test(r.text) && !/-\d/.test(r.text), '当天只有退货（成本核算未就绪那一支）：冲减 2.000 吨（退货或更正），无负号');
  g('P4');
  S.orders = base.concat([{ _id: 'oP', code: 'CK-P', mode: 'out', wxStatus: 'done', date: T, party: '立昂', salesOpenid: 'o-b', totalWeight: 20, totalSale: 66000, items: [{ spec: 'Φ16×9000', weight: 20, salePrice: 3300, saleAmount: 66000 }] },
    { _id: 'oZ', code: 'CK-Z', mode: 'out', wxStatus: 'done', date: T, party: '立昂', salesOpenid: 'o-b', totalWeight: 10, totalSale: 0, items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 0, saleAmount: 0 }] }]);
  r = await asst.answer(boss, 'mySales', { start: T, end: T }, T, env()); console.log('  ' + r.text);
  ok(/售价未填/.test(r.text) && /3300\.00 元\/吨/.test(r.text), '售价 0 的一笔标「售价未填」，均价只按填了的 20 吨算（3300.00）');
  S.orders = base;
  g('P5');
  let tx = await run('getPrices', { date: '9月31日' }); console.log('  ' + tx);
  ok(/认不出/.test(tx), '不是日期（走工具）：认不出明说');
  r = await asst.answer(boss, 'guidePrice', { date: '9月31日' }, T, env()); console.log('  ' + r.text);
  ok(/日期认不出/.test(r.text) && r.data && r.data.badDate === true, '不是日期（直接答）：日期认不出，带 badDate');
  tx = await run('getPrices', { date: d(3) }); console.log('  ' + tx);
  ok(/只给今天的价/.test(tx), '有效但非今天：说明只给今天的价');
  ok(/getPriceHistory/.test(String(asst.TOOLS ? asst.TOOLS.getPrices.description : require(path.join(AI, 'assistant.js')).TOOLS.getPrices.description)), '工具描述指向 getPriceHistory');
  g('P6');
  S.millstock = [{ _id: 'LATEST', asOf: T, rows: [{ cat: '螺纹钢', name: 'Φ20×9米', multi: false, stock: 100 }, { cat: '螺纹钢', name: 'Φ20×12米', multi: false, stock: 40 }] }];
  r = await T2.ANSWER.millStock(boss, { spec: '乱七八糟' }); console.log('  ' + r.text);
  ok(/没认出规格/.test(r.text) && /Φ20×9000/.test(r.text) && r.data && r.data.unknownSpec === true && r.data.options.length === 2, '认不出规格：写「没认出规格」并列出可选规格（Φ20×9000、Φ20×12000）');
  const sysTxt = fs.readFileSync(path.join(AI, 'assistant.js'), 'utf8');
  ok(/5-6-2\./.test(sysTxt) && /没认出规格/.test(sysTxt.slice(sysTxt.indexOf("'5-6-2.")).slice(0, 600)), '系统提示有 5-6-2 规则');
  g('P7');
  const TOOLS = require(path.join(AI, 'assistant.js')).TOOLS || {};
  const al = { getPrices: '今天多少钱', getCustOverview: '客户全貌', getSellOrHold: '卖还是压', getSpecPriority: '先处理哪个规格' };
  // 2026-10-24 别名整段已从说明删除（L155/L110）。同义问法在程序路由里仍能路由到原工具的，断言改到「路由到原工具」；
  //   路由里没有的（客户全貌／卖还是压／先处理哪个规格）只靠模型读说明，桩里验不了——断言原样保留、继续红，交回审核裁定，不放宽
  // 2026-10-24 审核裁定：「客户全貌／卖还是压／先处理哪个规格」补进 routeFor 路由（说明里的别名已撤）。一、同义问法路由到原工具；二、别名不串线；三、非本岗身份问同一句不得路由到该工具；反证 D2221_REVERT=P7 撤路由三条必红
  const allT = Object.keys(TOOLS), ROUTED = { getPrices: 'Φ16×9000 今天多少钱', getCustOverview: '客户全貌', getSellOrHold: 'Φ16×9000 100吨 卖还是压', getSpecPriority: '先处理哪个规格' };
  const names = role => asst.toolsFor(role).map(t => t.name);
  Object.keys(al).forEach(k => {
    const rr = asst.routeFor(ROUTED[k], allT, [], { today: '2026-10-16' }); ok(!!rr && rr.tool === k, k + ' 同义问法「' + al[k] + '」路由到原工具（说明里的别名已撤，落点改到路由）');
    ok(Object.keys(TOOLS).filter(n => TOOLS[n].description.indexOf(al[k]) >= 0).length <= 1, '别名「' + al[k] + '」没有挂在两个工具上（不串线）');
  });
  const OK_ROLE = { getCustOverview: ['boss', 'admin', 'sales'], getSellOrHold: ['boss', 'admin', 'purchase', 'sales'], getSpecPriority: ['boss', 'admin', 'purchase', 'sales'] };
  const NO_ROLE = { getCustOverview: ['purchase', 'keeper', 'guest'], getSellOrHold: ['keeper', 'guest'], getSpecPriority: ['keeper', 'guest'] };
  Object.keys(OK_ROLE).forEach(k => {
    OK_ROLE[k].forEach(role => { const rr = asst.routeFor(ROUTED[k], names(role), [], { today: '2026-10-16' }); ok(!!rr && rr.tool === k, k + ' 本岗（' + role + '）问「' + al[k] + '」路由到它'); });
    NO_ROLE[k].forEach(role => {
      ok(names(role).indexOf(k) < 0, k + ' 非本岗（' + role + '）工具表里本来就没有它');
      const rr = asst.routeFor(ROUTED[k], names(role), [], { today: '2026-10-16' }); ok(!rr || rr.tool !== k, k + ' 非本岗（' + role + '）问「' + al[k] + '」不得路由到它（加路由不扩权）');
    });
  });
  // 误中：别的问法不得被这三条抢走
  ['这个月毛利一共多少', '立昂建材有限公司拿了多少货', 'Φ16×9000 还有多少', '建龙厂里还有货吗'].forEach(q => { const rr = asst.routeFor(q, allT, [], { today: '2026-10-16' }); ok(!rr || ['getCustOverview', 'getSellOrHold', 'getSpecPriority'].indexOf(rr.tool) < 0 || /拿了多少货/.test(q), '别的问法不被新增三条抢走：' + q + ' → ' + (rr ? rr.tool : '无')); });
  console.log('RED=' + Object.keys(RED).join(',') + ' ' + (bad ? ('d2221 ❌ ' + bad + ' 项不过' + (REV ? '（撤修 ' + REV + '）' : '')) : ('d2221 ✅ 全过' + (REV ? '（撤修模式，不该全过）' : ''))));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
