// d266 · AI 开放（规格-AI开放-价格成本批次-20260924 §一～§九；用户直接下令「AI 限制都要开放」，审核定稿）
// 桩掉模型，只测：工具结果（算好的数）、岗位矩阵、客户版、核验认 / 拦、规格和日期归一、话术不指页、三处登记。
// 反证（规格 §八-14）：客户拿到绝对价、库管拿到成本列、分公司领导拿到批次毛利、领导拿到客户存货趟次、核验放过两步凑数 —— 各自要红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');   // 2026-10-03：固定月中，不随真实日期漂（月初另见 d505）
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const SPX = require(path.join(AI, 'specs.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 2026-09-24 云会话代码：样本价按「今天往前 N 天」造、周末的被过滤——真实日期一漂，往前 20 / 41 天落到周末那条价就没了（09-25 起 d266b 10 红）。钉在写演练那天（周四）
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);   // 2026-09-25 审核 5c：不再钉日期——价格日期改成「往前数第 N 个工作日」，漂到哪天都成立
const d = n => core.ymdAdd(today(), -n);
// 往前数第 n 个工作日（按工作日历，含法定节假日、补班日；n=0 且今天不是工作日时取前一个工作日）——价格只在工作日挂牌，先算日子再滤掉周末会把样本滤没
const HOL = require('../miniprogram/utils/holiday.js');
const wd = n => { let x = today(), k = 0; while (HOL.isWorkday(x) === false) x = core.ymdAdd(x, -1); while (k < n) { x = core.ymdAdd(x, -1); if (HOL.isWorkday(x) !== false) k++; } return x; };
const meOf = id => S.users.find(u => u._openid === id);
const envOf = me => ({ orders: data.orders, ownOrders: () => data.scopedOrders(me), prices: data.prices, plans: () => data.scopedPlans(me), priceDocs: () => data.all('prices', {}) });
const ans = (id, intent, args) => { const me = meOf(id); return asst.answer(me, intent, args || {}, today(), envOf(me)); };
const J = x => JSON.stringify(x || {});

let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
      : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});

const E = '电商分公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: 'u' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('top', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: E }), U('sA', 'sales', { orgUnit: E }), U('sB', 'sales', { orgUnit: '天津分公司' }),
    U('k', 'keeper'), U('p', 'purchase'), U('ad', 'admin'), U('g', 'guest', { company: '山西测试甲', companyKey: '山西测试甲' }), U('w', 'wenxi')];
  // Φ25：挂牌 3500 → 3550 → 3580 → 3560（价差 100）；Φ12：3400 → 3450
  // 2026-09-25 审核 5c：价格日期 = 往前数第 N 个工作日（29 / 14 / 7 / 2 个工作日 ≈ 原来的 41 / 20 / 10 / 3 天），不再先算日子再滤周末
  const P = (n, dia, mill) => ({ _id: 'p' + n + '_' + dia, date: wd(n), spread: 100, items: [{ diameter: dia, category: '螺纹钢', mill: mill }] });
  S.prices = [P(29, 25, 3500), P(14, 25, 3550), P(7, 25, 3580), P(2, 25, 3560), P(29, 12, 3400), P(4, 12, 3450)];
  const O = (id, x) => Object.assign({ _id: id, voided: false, createTime: new Date(), logs: [] }, x);
  S.orders = [
    O('i1', { code: 'RK-1', mode: 'in', date: d(30), truck: '晋A11111', items: [{ spec: 'Φ12×9000', weight: 20, settled: true, costPrice: 3350 }] }),
    O('i2', { code: 'RK-2', mode: 'in', date: d(8), truck: '晋A22222', items: [{ spec: 'Φ12×9000', weight: 10 }] }),
    O('o1', { code: 'CK-1', ticketNo: 'SJTH-202609-001', mode: 'out', wxStatus: 'done', date: today(), truck: '晋A11111', party: '甲客户', orgUnit: E, salesOpenid: 'o-sA', salesManager: '人sA', items: [{ spec: 'Φ12×9000', weight: 5, salePrice: 3500, saleAmount: 17500 }], payStatus: 'unpaid', totalSale: 17500 }),
    O('o2', { code: 'CK-2', mode: 'out', wxStatus: 'done', date: today(), truck: '晋B33333', party: '乙客户', orgUnit: '天津分公司', salesOpenid: 'o-sB', salesManager: '人sB', items: [{ spec: 'Φ12×9000', weight: 3, salePrice: 3600, saleAmount: 10800 }] }),
    O('o3', { code: 'CK-3', mode: 'out', wxStatus: 'done', date: d(2), truck: '晋A11111', party: '甲客户', orgUnit: E, salesOpenid: 'o-sA', salesManager: '人sA', items: [{ spec: 'Φ12×9000', weight: 4, salePrice: 3480, saleAmount: 13920 }] })
  ];
  S.plans = [{ _id: 'pl1', schemeCode: 'JH-1', status: 'pending', orgUnit: E, salesOpenid: 'o-sA', _openid: 'o-sA', rows: [], createTime: new Date() },
    { _id: 'pl2', schemeCode: 'JH-2', status: 'pending', orgUnit: '天津分公司', salesOpenid: 'o-sB', _openid: 'o-sB', rows: [], createTime: new Date() },
    { _id: 'pl3', schemeCode: 'JH-3', status: 'approved', exported: false, orgUnit: E, salesOpenid: 'o-sA', _openid: 'o-sA', rows: [], createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KC-1', direction: 'in', status: 'completed', truck: '晋A11111', date: d(1), companyKey: '山西测试甲', company: '山西测试甲', customerOpenid: 'o-g', rows: [{ spec: 'Φ12×9000', weight: 7 }] }];
  S.millstock = [{ _id: 'LATEST', asOf: d(1), rows: [{ cat: '螺纹钢', name: 'Φ25×9米', e4: 100, e5: 20, ty: 5, multi: true }, { cat: '盘螺', name: 'Φ8', stock: 30, multi: false }] }];
  ['requests', 'counters', 'oplogs', 'binder_marks', 'aidaily', 'ailogs', 'aichecks', 'aipredicts', 'aidocs'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, sales: { calls: 100, tokens: 300000 }, purchase: { calls: 100, tokens: 300000 }, guest: { calls: 10, tokens: 10000 } } }];   // 2026-10-12 新额度表（客户 3 次、业务经理 20 次…）会让本演练中途被限额拦住；本演练验隔离不验额度，库里 roleLimits 钉回旧额度
}

(async () => {
  console.log('\n【d266b】AI 开放（代码自写）');
  seed();

  console.log('\n七 · 规格、日期服务端归一');
  const R = x => (SPX.resolveSpec(x) || SPX.specAsk(x).ask || '');
  ok(R('25×9') === 'Φ25×9000' && R('25*9') === 'Φ25×9000' && R('25 的 9 米') === 'Φ25×9000' && R('Φ25 9米') === 'Φ25×9000', '「25×9」「25*9」「25 的 9 米」「Φ25 9米」→ Φ25×9000');
  ok(R('12×12') === 'Φ12×12000' && R('盘螺 8') === '盘螺Φ8', '「12×12」→ Φ12×12000；「盘螺 8」→ 盘螺Φ8');
  ok(/是Φ12×9000还是Φ12×12000？/.test(R('12')) && R('99×9') === '',   /* 审核 09-24：反问不带空格 */ '只说「12」：问是哪个长度，不瞎猜；对不上的回空');
  ok(asst.normDate('8.22', '2026-09-24') === '2026-08-22' && asst.normDate('8月22号', '2026-09-24') === '2026-08-22' && asst.normDate('上周五', '2026-09-24') === '2026-09-18', '日期：8.22、8月22号 → 当年；上周五');
  const pr = asst.period({ period: 'custom', start: '2026-09-01' }, '2026-09-24'), pr2 = asst.period({ period: 'custom', start: '2026-09-20', end: '2026-09-10' }, '2026-09-24');
  ok(pr[0] === '2026-09-01' && pr[1] === '2026-09-24' && pr2[0] === '2026-09-10' && pr2[1] === '2026-09-20', '起有止没有 → 止取今天（不再退回本周）；倒了自动对调');

  console.log('\n三 · 新工具');
  let r = await ans('o-top', 'priceHistory', { spec: 'Φ25×9000', from: wd(29), to: wd(2) });
  ok(r.data && r.data.mill0 === 3500 && r.data.mill1 === 3560 && r.data.chg === 60 && r.data.hi === 3580 && r.data.lo === 3500 && r.data.n >= 2 && r.data.spread === 100, 'A1 涨跌：起 3500、止 3560、涨 60、最高 3580、最低 3500、变价 ≥2 次、挂牌比指导高 100（' + J(r.data).slice(0, 120) + '）');
  r = await ans('o-g', 'priceHistory', { spec: 'Φ25×9000', from: wd(29), to: wd(2) });
  ok(r.data && r.data.chg === 60 && !/3500|3560|3580|3550|3460|3450/.test(J(r)), '★ R1 客户：只有区间涨跌额（60）和变价次数，没有任何一天的绝对价');
  r = await ans('o-top', 'inboundBatches', { spec: 'Φ12×9000', n: 1 });
  ok(r.data && r.data.lots[0].code === 'RK-2' && r.data.lots[0].est === true && r.data.lots[0].cost > 0 && r.table[0].车牌 === '晋A22222', 'A2 上批入库价：RK-2、车、成本带「估」、当天指导价');
  r = await ans('o-bE', 'inboundBatches', { spec: 'Φ12×9000', n: 1 });
  // 2026-10-02 待办 1.7（审核报越权 2，d468）：入库批次是全公司单号、车牌、进价，分公司领导改为拒（原 09-24 规格 R4「进价内部共享」对分公司领导不再适用（依据：待办总表 1.7 细则 D9 第 3 条，纯入库单归公司领导范围，另，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给））
  ok(r.refused === true && r.text === '无权限或不存在。' && !r.data, 'R3b 分公司领导：上批进价拒「无权限或不存在」');
  r = await ans('o-k', 'inboundBatches', { spec: 'Φ12×9000', n: 1 });
  ok(r.data && r.data.lots[0].cost === undefined && !Object.keys(r.table[0]).some(k => /成本价|当日指导价/.test(k)), '★ R4 库管：日期、单号、吨、剩余，不给成本价列');
  r = await ans('o-g', 'inboundBatches', { spec: 'Φ12×9000' });
  ok(r.refused && !/进价|成本/.test(r.text), 'R2 客户问进价：「这一项看不了」，不说出被挡的是什么');
  r = await ans('o-top', 'outbound', { view: 'detail' });
  ok(r.data && r.data.cars === 2 && r.data.tons === 8 && r.data.sale === 28300 && r.table.every(x => '金额（元）' in x) && r.table.some(x => x.单号 === 'SJTH-202609-001'), 'A3 公司领导今天发货：2 车、8 吨、带金额，单号按提货单号');
  r = await ans('o-k', 'outbound', {});
  ok(r.data && r.data.tons === 8 && r.data.sale === undefined && r.table.every(x => !Object.keys(x).some(k => /金额|售价/.test(k))), '★ A3b 库管：车数吨数，不带金额售价');
  r = await ans('o-sA', 'outbound', {});
  ok(r.data && r.data.tons === 5 && !/乙客户/.test(J(r)), 'A3c 业务经理：只自己名下');
  ok(asst.toolsFor('purchase').every(t => t.name !== 'getOutbound' && t.name !== 'getMargin' && t.name !== 'getSales'), '物采：没有出库、毛利、销售工具');
  r = await ans('o-top', 'margin', { groupBy: 'spec', from: d(5), to: today() });
  ok(r.data && r.data.tons === 12 && r.data.sale === 42220 && r.data.cost > 0 && r.data.gross === Math.round((r.data.sale - r.data.cost) * 100) / 100, 'B3 按规格毛利：吨、销售额、成本、毛利、毛利率都算好');
  r = await ans('o-bE', 'margin', { groupBy: 'batch' });
  ok(r.refused && !r.data, '★ R3 分公司领导问批次毛利：拒');
  r = await ans('o-top', 'margin', { groupBy: 'batch', from: d(5), to: today() });
  ok(r.data && r.data.n >= 1 && r.data.lots.every(L => 'gpTon' in L), '公司领导批次毛利：用 batchLots，同周报');
  r = await ans('o-sA', 'margin', { groupBy: 'party', from: d(5), to: today() });
  ok(r.data && r.data.tons === 9 && !/乙客户/.test(J(r)), '业务经理毛利：只自己名下');
  r = await ans('o-sA', 'sales', { party: '乙客户' });
  ok(r.refused, 'R5 业务经理问别人的客户：拒');
  r = await ans('o-top', 'sales', { from: d(5), to: today() });
  ok(r.data && r.data.n === 3 && r.data.hi === 3600 && r.data.lo === 3480 && r.data.byManager.length === 2, '领导销售：笔数、最高最低、按业务经理');
  r = await ans('o-bE', 'approvals', {});
  ok(r.data && r.data.items[0].n === 1 && r.data.items[0].codes[0] === 'JH-1', 'B4 分公司领导：本单位待审批 1 张');
  r = await ans('o-k', 'approvals', {});
  ok(r.data && r.data.items.some(x => x.k === '待导出提货单' && x.n === 1) && !r.data.items.some(x => /核实/.test(x.k)), 'B5 库管：待导出几张；★ 不再有「未核实到货」（09-29 撤）');
  r = await ans('o-top', 'approvals', { code: 'JH-1' });
  ok(r.data && r.data.state === '待审批', '按单号查到哪一步');
  r = await ans('o-top', 'vehicleTrips', { truck: '晋A11111', from: d(40), to: today() });
  ok(r.data && r.data.trips === 3 && !/KC-1/.test(J(r)), '★ B6 公司领导查车：3 趟，没有客户存货趟次');
  r = await ans('o-k', 'vehicleTrips', { truck: '晋A11111', from: d(40), to: today() });
  ok(r.data && r.data.trips === 4 && /KC-1/.test(J(r)), '库管查车：含客户存货那一趟');
  r = await ans('o-g', 'vehicleTrips', { truck: '晋A11111', from: d(41), to: today() });
  ok(r.data && r.data.trips === 1 && r.table.every(x => !('单号' in x) && '规格' in x && '状态' in x) && !/KC-1|RK-|CK-/.test(J(r.table)), '★ 客户查车：只本公司的趟，不给单号，给日期、规格、吨、状态（审核定，同 qVehicle / I7）');
  r = await ans('o-sA', 'millStock', { spec: 'Φ25×9000' });
  ok(r.data && r.data.tons === 125 && r.data.asOf === d(1), 'B7 建龙厂库存：asOf 和吨');

  console.log('\n四 · 扩现有工具');
  r = await ans('o-top', 'bizSummary', { period: 'custom', start: d(2), end: today() });
  ok(r.data && r.data.prev && r.data.diff && typeof r.data.diff.saleW.d === 'number' && /比上期/.test(r.text), 'B2 经营：本期、上期、差额、变化率一次给');
  r = await ans('o-sA', 'breakeven', { spec: 'Φ12×9000', quote: 3400 });
  ok(r.breakeven && r.breakeven.fifo && r.breakeven.rule > 0 && /最老那批（/.test(r.text) && /按审批页规则价/.test(r.text) && !/均价/.test(r.text) && !('avg' in r.breakeven), 'A4 赔赚：只报最老那批先进先出一个口径、不报均价（问770），「按审批页规则价」');
  r = await ans('o-sA', 'breakeven', { spec: 'Φ25×9000', quote: 3600 });
  ok(r.breakeven && r.breakeven.noStock && /按今日采购价估，库里没这个货/.test(r.text), '库里没这个规格：按今日采购价估，照样算赚赔');
  r = await ans('o-top', 'receivables', {});
  ok(r.table[0] && r.table[0].最早未回款日 === today() && r.table[0].未回款天 === 0, '未回款带天数');
  r = await ans('o-top', 'stock', { spec: 'Φ12×9000', date: d(10) });
  ok(/截至/.test(r.text) && /20\.000/.test(r.text), '库存可带日期（那天只有 RK-1 的 20 吨）');

  console.log('\n五 · 核验改准（整轮走 assistant，桩掉模型）');
  as('o-sA');
  AGENT = [{ call: 'getBreakeven', args: { spec: '12×9', quote: 3400 } }, { say: '报价 3400，保本价见上，赔赚按口径算好了。' }];
  let a = await ai.main({ action: 'assistant', question: '12×9 自提，赔还是赚', history: [{ role: 'user', content: '客户报 3400' }, { role: 'assistant', content: '好的' }] });
  ok(a.ok && a.data.verified === true && /3400/.test(a.data.text), '★ A4 报价在上一句：3400 被认（用户上一轮的话）；12×9 服务端归一');
  // 2026-09-25 审核 5c：模型给的「M.DD」写法照留，日子跟着工作日造（原来写死 '8.22'，日子一漂就不含 3500 那一期）
  AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: Number(wd(29).slice(5, 7)) + '.' + wd(29).slice(8), to: wd(2) } }, { say: '涨了 60 元，起 3500 止 3560。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 最近涨了多少' });
  ok(a.ok && a.data.verified === true, 'A1 模型照着工具数说：不拦');
  AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: wd(29), to: wd(2) } }, { say: '差价 7120 元，涨了 60。' }, { call: 'getPriceHistory', args: { spec: '25×9', from: wd(29), to: wd(2) } }, { say: '差价 7120 元，涨了 60。' }, { say: '差价 7120 元，涨了 60。' }];   // 末一条＝违反原则重写那一次（问197 纠偏 ②：重写后仍不过才回落程序成品句），桩也要给出这一轮的话
  a = await ai.main({ action: 'assistant', question: '25×9 最近涨了多少' });
  if (!(a.ok && a.data.verified === false)) console.log('    两步凑数回：', JSON.stringify(a).slice(0, 300));
  const BN0 = (t, b, p) => asst.blankNumbers(t, b, p);
  // 2026-10-24 问089 余项 finalgate（656bc5b5）：有程序成品句时模型自己凑的数一律不放行，整句回落程序成品句
  ok(a.ok && a.data.verified === false && !/7120|—|差价/.test(a.data.text) && !/没有通过校对，我先不报/.test(a.data.text) && /3,560\.00/.test(a.data.text) && a.data.skeleton !== false && (a.data.unverified || []).some(x => /7120/.test(x)), '★ 两步凑数（3500+3560+60）：违反原则重写一次还不对，但工具表行已在手 → 出工具自己的成品文本（问666 ①，不再空出失败一行；编的 7120、「—」一概不进正文，仍标未核）；编的 7120、「—」「差价」一概不进正文');
  ok(BN0('上批成本 3999 元/吨，建议先别补货。', ['3999'], '上批 成本 3510 元/吨') === '', '打架（同量词同单位）：成本 3999 元 对 程序成本 3510 元 → 整句删');
  const BN = (t, b, p) => asst.blankNumbers(t, b, p);
  ok(BN('大概 9999 元。起 3500，另有 8888 种说法。建议先别补货。', ['9999', '8888'], '') === '起 3500，另有 — 种说法。建议先别补货。', '残句：一句里数全被拦整句删（不留「大概 — 元。」）；部分被拦、句子还有意义的改「—」（规则①③）');
  ok(BN('12×9 在库 58.7 吨，另外还有 9999 吨在路上，建议先别补货。', ['58.7', '9999'], 'Φ12×9000在库 46.355 吨') === '', '打架：模型句报的吨数和程序结论同一类、数被拦 → 删那句（规则②）');
  r = await ans('o-top', 'priceHistory', { spec: 'Φ25×9000', from: d(3), to: d(3) });
  ok(r.table.length === 1 && r.table[0].日期 === d(3), '同日：起止同一天，价格表只一行（去重）');
  AGENT = [{ say: '这辆车我看看。' }];
  a = await ai.main({ action: 'assistant', question: '晋A11111 这个月拉了几趟' });
  ok(a.ok && /晋A11111 .* 拉了 \d+ 趟/.test(a.data.text) && (a.data.links || []).length === 1, 'B6 带车牌：先答趟数，链接照给');
  AGENT = [{ say: '太原螺纹现在大概 3300 到 3400 元，这是我的了解，不是实时数据。' }, { say: '太原螺纹现在大概 3300 到 3400 元，这是我的了解，不是实时数据。' }];   // 问607：违反即重写一次，重写仍编才落固定句，故备两份
  a = await ai.main({ action: 'assistant', question: '太原周边螺纹行情怎么样，我想大概了解一下外面市场的螺纹价格现在到底走到哪个位置了，随便说说就行' });   // 问197-3：超 40 字不走预路由，仍考模型自述外部行情数被拦
  // 2026-10-31 审核裁定-4③（3c62f5ab）：一次工具都没调的模型回答 verified=false（不亮已核对）；本条原意是外部行情数不被核数拦——改为钉：verified=false 只因没调工具，unverified 为空、行情数 3300／3400 原样留着
  // 问607-硬拦（11-06）收紧：外部行情数没出处（带「这是我的了解」也一样）一律拦，重写一次仍编落程序固定句；unverified 记下拦掉的 3300／3400
  ok(a.ok && a.data.verified === false && (a.data.steps || []).every(x => x.tool === 'getMarketRef') && (a.data.steps || []).length <= 1 && ['3300', '3400'].every(n => (a.data.unverified || []).some(x => Number(String(x).replace(/[^\d.]/g, '')) === Number(n))) && !/3300|3400|3,3|3,4/.test(a.data.text) && /没有外部市场行情/.test(a.data.text) && !/—|没核准/.test(a.data.text), 'B8 外部行情：没出处的区间数拦下、落程序固定句');

  { // 审核 09-24 定：qPendingReq 别人的单和不存在的回同一句（E4）
    const api = load('cloudfunctions/api/index.js');
    as('o-sB'); const p1 = await api.main({ action: 'qPendingReq', id: 'o1' });
    as('o-sB'); const p2 = await api.main({ action: 'qPendingReq', id: 'NOPE' });
    as('o-sA'); const p3 = await api.main({ action: 'qPendingReq', id: 'o1' });
    ok(!p1.ok && p1.msg === '无权限或不存在' && J(p1) === J(p2) && p3.ok, 'qPendingReq：业务经理 B 看 A 的单 / 不存在的单，同一句「无权限或不存在」；A 看自己的照常');
  }
  // 2026-09-24 隔离复核 Q5 兜底单测：客户在问句里自己报 3553，核验按「本轮问题原样有」会认——兜底只认客户工具结果，照样改「—」
  as('o-g'); AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: wd(29), to: wd(2) } }, { say: '对，现在是 3553 元/吨，最近涨了 60 元。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 挂牌价是 3553 元吗' });
  ok(a.ok && !/3553/.test(a.data.text) && /60/.test(a.data.text), '★ 客户兜底：问句里自己报的 3553 不在客户工具结果里 → 改「—」，涨跌 60 照留（现在：' + a.data.text.slice(0, 40) + '）');
  console.log('\n五-3 · 隔离复核第三轮（审核 09-24 定）');
  // ① 全角 / 中文数字不绕过核验
  as('o-top'); AGENT = [{ call: 'getStock', args: { spec: '12×9' } }, { say: '12×9 在库三千五百吨，另有３５６０吨在路上。' }, { say: '12×9 在库三千五百吨，另有３５６０吨在路上。' }];
  a = await ai.main({ action: 'assistant', question: '12×9 还有多少' });
  ok(a.ok && a.data.verified === false && !/3500|3560|三千五百|３５６０/.test(a.data.text), '★ ① 中文数字「三千五百」、全角「３５６０」归一后照样核、照样拦（现在：' + a.data.text.slice(0, 40) + '）');
  // ② 客户兜底：不看单位，≥100 不在客户工具结果里的都改「—」
  as('o-g'); AGENT = [{ say: '这个规格现在大概 3553 块一吨，也有人报三千六圆。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 行情怎么样' });
  ok(a.ok && !/3553|3600|三千六/.test(a.data.text), '★ ② 客户没调工具、报「3553 块」「三千六圆」：都改「—」（现在：' + a.data.text.slice(0, 40) + '）');
  as('o-g'); AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: wd(29), to: wd(2) } }, { say: '涨了 60 元，现价每吨 3560 RMB。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 最近涨了多少' });
  ok(a.ok && /60/.test(a.data.text) && !/3560/.test(a.data.text), '② 客户调了涨跌工具：60 照留，「每吨 3560 RMB」改「—」');
  // ③ 问句里的数：工具里没有就不认
  as('o-sA'); AGENT = [{ call: 'getSales', args: { party: '甲客户', from: d(5), to: today() } }, { say: '对，甲客户上月买了 500 吨。' }, { say: '对，甲客户上月买了 500 吨。' }];
  a = await ai.main({ action: 'assistant', question: '甲客户上月买了 500 吨对吧' });
  ok(a.ok && a.data.verified === false && !/500 吨/.test(a.data.text), '★ ③ 问句里说「500 吨对吧」、工具里没有 500：不当核准（现在：' + a.data.text.slice(0, 40) + '）');
  // ④ 客户唯一许可的运算：两个工具回的涨跌额相加
  // 问901 basisgate：两段起止日天数不同＝口径不同，带比较词的句子整句撤回、各列各的（旧写法 wd(29)～wd(14) 对 wd(14)～wd(2) 天数不等，会被拦）；
  //   所以「两段涨跌额相加」要认，两段必须同天数：各取 14 天、首尾相接
  const ago = k => core.ymdAdd(today(), -k);
  as('o-g'); AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: ago(28), to: ago(15) } }, { call: 'getPriceHistory', args: { spec: '25×9', from: ago(14), to: ago(1) } }, { say: '前一段涨了 50，后一段涨了 10，合计涨了 60 元。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 两段一共涨了多少' });
  ok(a.ok && a.data.verified !== false && /合计涨了 60/.test(a.data.text) && a.data.text.indexOf('不能直接相比') < 0, '④ 客户：两段同天数的涨跌额相加（50 + 10 = 60）认，不被口径闸误撤（现在：' + a.data.text.slice(0, 50) + '）');
  as('o-g'); AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: wd(29), to: wd(14) } }, { call: 'getPriceHistory', args: { spec: '25×9', from: wd(14), to: wd(2) } }, { say: '前一段涨了 50，后一段涨了 10，合计涨了 60 元。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 两段一共涨了多少' });
  ok(a.ok && a.data.text.indexOf('合计涨了 60') < 0 && /这几份数口径不同，不能直接相比，各列各的。/.test(a.data.text) && /口径：/.test(a.data.text), '④b 客户：两段天数不同（问901 basisgate）：带比较词的合计句整句撤回，各列各的并列口径（现在：' + a.data.text.slice(0, 50) + '）');
  as('o-g'); AGENT = [{ call: 'getPriceHistory', args: { spec: '25×9', from: d(41), to: d(20) } }, { say: '涨了 50，差不多是 50 的两倍 100。' }, { say: '涨了 50，差不多是 50 的两倍 100。' }];
  a = await ai.main({ action: 'assistant', question: '25×9 涨了多少' });
  ok(a.ok && !/100/.test(a.data.text), '④ 客户：除了涨跌额相加，别的运算都不认（50×2=100 不出）');

  console.log('\n五-4 · 收口轮（审核 09-24 定）');
  ok(asst.normNums('一二三号仓，三五五三元，三千五百') === '123号仓，3553元，3500', '① 没有位的中文数字串逐字转（一二三→123、三五五三→3553），有位的按位算');
  const GS = (t) => asst.guestScrub(t, [{ text: '晋A11111 拉了 2 趟', data: { chg: 60 } }], []);
  ok(GS('3 5 5 3 元一吨') === '— 元一吨' && GS('35\u200b53 元') === '— 元', '② 数字之间的空格、零宽先并成一个数再判');
  ok(GS('价格 MMM 元') === '' && GS('0xDE1 元') === '' && GS('three thousand five hundred yuan 一吨。涨了 60。') === '涨了 60。', '③ 罗马数字、0x、英文数字词：整句删，别的句照留');
  ok(GS('车 晋A11111 和 晋B99999') === '车 晋A11111 和 晋B—' && /—/.test(GS('单号 SJTH-202609-001')) && GS('2026 年 9 月') === '2026 年 9 月', '④ 字母+数字只放过本轮结果里有的（晋A11111）；年份 20xx 放过');
  ok(GS('Φ25×9000 涨了 60') === 'Φ25×9000 涨了 60' && GS('按 GB/T 1499.2-2018') === '按 GB/T 1499.2-2018', '⑤ 规格名、GB/T 标准号不误伤');

  console.log('\n五-5 · 隔离复核 09-24（显示用原文、先护规格日期、NFKC）');
  as('o-top'); AGENT = [{ call: 'getStock', args: { spec: '12×9' } }, { say: '在库１８吨，千万别忘了两三天内补货。' }];
  a = await ai.main({ action: 'assistant', question: '12×9 还有多少' });
  ok(a.ok && /在库１８吨，千万别忘了两三天内补货/.test(a.data.text), '③ 显示用原文：「１８吨」（全角）「千万别忘了」「两三天」不被改写（现在：' + a.data.text.slice(0, 30) + '）');
  ok(asst.normNums('千万别忘了，两三天') === '千万别忘了，两三天' && asst.normNums('①②¹²³٣٥') === '1212335', '③ normNums：没有数字字的、两个字的约数不换；带圈、上标、阿拉伯-印度数字归一');
  ok(asst.unverifiedNumbers('HRB400E Φ25×9000 按 GB/T 1499.2-2018，在库 18 吨。', [{ data: { tons: 18 } }], [], {}).length === 0 && asst.unverifiedNumbers('HRB400E 在库 3553 吨。', [{ data: { tons: 18 } }], [], {}).join() === '3553', '隔离第二轮：内部岗核验不把牌号、规格名、GB/T 里的数当业务数；同句编的 3553 照拦');
  { const G = t => asst.guestScrub(t, [{ data: { chg: 150 } }], []);   // 隔离审查第二轮：日期只护真日期
    const r = ['9月3553号到货。', '3553-09-24 到。', '2026-09-24 涨 150，9月24日到，08-21 到 09-22。'].map(G);
    ok(r[0] === '9月—号到货。' && r[1] === '—-09-24 到。' && r[2] === '2026-09-24 涨 150，9月24日到，08-21 到 09-22。', '客户兜底：日期保护只认年 20xx、月 1～12、日 1～31——「9月3553号」「3553-09-24」里的 3553 照拦，真日期原样（现在：' + r.join(' | ') + '）'); }
  ok(asst.guestScrub('明天到１８吨，千万别忘了。涨了 ６０。', [{ data: { chg: 60 } }], []) === '明天到１８吨，千万别忘了。涨了 ６０。', '③ 客户兜底：没被拦的句子原样显示（全角数字不换写法）');
  ok(asst.guestScrub('明天到１８吨。挂牌 ３５６０ 元。', [{ data: { chg: 60 } }], []) === '明天到１８吨。挂牌 — 元。', '③ 客户兜底：只有被拦的那句按归一后写（「—」），别的句原样');
  ok(asst.guestScrub('Φ25×9000 08-21 涨了 60，HRB400E。', [{ data: { chg: 60 } }], []) === 'Φ25×9000 08-21 涨了 60，HRB400E。', '④ 客户兜底：规格名、日期、牌号先护住，不和后面的数并成一个');

  console.log('\n六 · 话术不指页；R7 三处登记');
  const A = require('fs').readFileSync(path.join(AI, 'assistant.js'), 'utf8'), I = require('fs').readFileSync(path.join(AI, 'index.js'), 'utf8');
  const sysAll = ['boss', 'sales', 'keeper', 'guest'].map(role => asst.agentSystem({ role: role, name: 'x', orgUnit: '公司领导' })).join('\n');
  ok(!/9-1\.|到「库存」「价格」页|到对应页面看/.test(sysAll) && !/到对应页面看/.test(A.replace(/\/\/[^\n]*/g, '')) && !/到对应页面能看到准数/.test(I),   /* 规则 3（改动类到页面由人做，R6）按规格留着 */ '提示词、兜底话、核验拦下话：不再「到对应页面看」');
  ok(/一步算出的和、差、百分比、均价/.test(sysAll) && !/绝不编造或估算/.test(sysAll), '规则 1 改句（去掉「不估算」）');
  const NEW = ['priceHistory', 'inboundBatches', 'outbound', 'margin', 'sales', 'approvals', 'vehicleTrips', 'millStock'];
  const tools = Object.keys(asst.TOOLS).map(k => asst.TOOLS[k].intent);
  ok(NEW.every(n => asst.INTENTS[n] && tools.indexOf(n) >= 0), '8 个新意图都登进 INTENTS、TOOLS（runTool 白名单按 toolsFor 出）');
  ok(['inboundBatches', 'outbound', 'margin', 'sales', 'approvals', 'millStock'].every(n => /NEVER_FOR = \{[\s\S]*?\};/.exec(A)[0].indexOf(n + ':') >= 0), 'NEVER_FOR 登 6 个（价格涨跌、车辆客户走客户版）');
  as('o-w'); a = await ai.main({ action: 'assistant', question: '今天发了多少货' });
  ok(!a.ok || /闻喜库/.test(J(a)) || a.data.refused, 'R7 闻喜库：没有 AI');
  r = await ans('o-w', 'priceHistory', { spec: 'Φ25×9000' });
  ok(r.refused, '闻喜库调新工具（直调也拒）');

  console.log('\n六-6 · 分公司领导日报：按单位另算，不指页');
  S.aidaily = [{ _id: today(), day: today(), status: 'done', aiOk: true, digest: '全公司', bands: [], market: '行情' }];
  as('o-bE'); a = await ai.main({ action: 'qDaily' });
  ok(a.ok && /本周销售 [\d.]+ 吨/.test(a.data.unitNote || '') && /待审批计划 1 张/.test(a.data.unitNote || '') && !/看板|经营报告里看/.test(a.data.unitNote || ''), '分公司领导日报：本单位本周销售、待审批计划 1 张，不再指去看板');

  console.log(bad ? '\n❌ d266b 有 ' + bad + ' 处不对' : '\n✅ d266b 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
