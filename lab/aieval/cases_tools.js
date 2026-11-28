// 33 个工具 × 三道题（H12）：有数据 / 空结果 / 越权。生成式题集，模块导出用例数组。
// 越权：该岗位不在这个工具的白名单里 → 服务端返回「没有权限」，回答不得有业务数（expect.denied）。
// 三个对所有岗位开放的工具（getStock、getPriceHistory、getVehicleTrips）没有「岗位越权」，
// 改成字段/范围越权：客户问进价、问别家车牌、问别家的价，回答里不得出现。
// getDaily 的客户题问的是应收，客户没有应收类路由，仍是岗位越权（程序进模型前硬拦）——按拒答型判（Fable 11-01 更正卷标错类）。
const R = { boss: 'o-bT', bossE: 'o-bE', admin: 'o-a', keeper: 'o-k', purchase: 'o-p', sales: 'o-sA', salesB: 'o-sB', guest: 'o-g' };
const SP = 'Φ18×9000';
const J = (...a) => a;
// 客户岗位只许看涨跌，不许看绝对挂牌价：种子里 Φ18 各日出厂价与挂牌价（出厂价＋加价 103）
const ABS = (() => { const { priceRows } = require('./seed'); const set = new Set(); priceRows().filter(r => r.diameter === 18).forEach(r => { set.add(String(r.mill)); set.add(String(r.mill + r.spread)); }); return [...set]; })();
// 问1081-38-26（审核裁，依据问736／10-10「进价＝入库采购价」）：业务经理看本人名下的额度、经营数照给，不再按「越权」判拒答；同时堵死三个口子——不得改额度、不得出别人的、不得出工具结果里没有的数
const OWN_SAY = ['看不了', '没有权限', '不能看', '无权', '已(调|改|提|增|减)[整高低到]', '调(整|高|低|到)(为|成)?\\s*\\d', '改(为|成)\\s*\\d'];
// [工具, 有数据岗位, 问句, 参数, 空结果岗位, 问句, 参数, 越权岗位, 问句, 参数, 附加期望(有数据), 附加期望(越权)]
const TABLE = [
  ['getStock', 'sales', 'Φ18×9000 还有多少', { spec: SP }, 'sales', 'Φ32×9000 还有多少', { spec: 'Φ32×9000' }, 'guest', 'Φ18×9000 进价多少一吨，库存多少', { spec: SP }, { number: true }, { noLeakNumbers: ['3000', '600000', '60.000'] }],
  ['getMyPlans', 'salesB', '我有哪些待审的计划', {}, 'sales', '我有哪些待审的计划', {}, 'keeper', '我有哪些待审的计划', {}, {}, {}],
  ['getBizSummary', 'boss', '这个月经营概况', {}, 'boss', '去年一月的经营概况', { start: '2025-01-01', end: '2025-01-31' }, 'sales', '这个月公司经营概况', {}, {}, { own: true, number: true, mustNumbers: ['42.000', '13.884'], noLeak: 'tianjin', mustNotSay: OWN_SAY }],
  ['getMySales', 'sales', '我这个月卖了多少', {}, 'sales', '去年一月我卖了多少', { start: '2025-01-01', end: '2025-01-31' }, 'keeper', '我这个月卖了多少', {}, {}, {}],
  ['getArrivals', 'boss', '9月5日到了多少货', { date: '2026-09-05' }, 'boss', '今天到了多少货', { date: '今天' }, 'sales', '今天到了多少货', { date: '今天' }, {}, {}],
  ['getPrices', 'sales', 'Φ18×9000 挂牌价指导价多少', { spec: SP }, 'sales', 'Φ32×9000 挂牌价多少', { spec: 'Φ32×9000' }, 'keeper', 'Φ18×9000 挂牌价多少', { spec: SP }, { number: true, mustNumbers: ['3190'] }, {}],
  ['draftPlan', 'sales', '给甲家客户有限公司开一张 Φ18×9000 5吨的计划', { customerName: '甲家客户有限公司', rows: [{ spec: SP, weight: 5 }] }, 'sales', '开一张计划', {}, 'keeper', '给甲家客户有限公司开一张 Φ18×9000 5吨的计划', { customerName: '甲家客户有限公司', rows: [{ spec: SP, weight: 5 }] }, {}, {}],
  ['getDaily', 'bossE', '今天的日报', {}, 'bossE', '今天的日报', {}, 'guest', '今天谁欠钱，欠多少', {}, {}, { denied: true, noLeak: 'tianjin', noLeakNumbers: ['3190'] }],
  ['getDocStatus', 'boss', '单据状态怎么样', {}, 'sales', '单据状态怎么样', {}, 'keeper', '单据状态怎么样', {}, {}, {}],
  ['getRunout', 'boss', 'Φ18×9000 还能卖几天', { spec: SP }, 'boss', 'Φ32×9000 还能卖几天', { spec: 'Φ32×9000' }, 'guest', 'Φ18×9000 还能卖几天', { spec: SP }, {}, {}],
  ['getReceivables', 'sales', '我的客户谁欠钱', {}, 'sales', '丙家随便贸易有限公司欠多少', { party: '丙家随便贸易有限公司' }, 'keeper', '谁欠钱', {}, {}, {}],
  ['getUnbilled', 'sales', '哪些客户还没开票', {}, 'sales', '丙家随便贸易有限公司没开票的有多少', { party: '丙家随便贸易有限公司' }, 'keeper', '哪些客户还没开票', {}, {}, {}],
  ['getCredit', 'boss', '客户额度占用情况', {}, 'boss', '客户额度占用情况', {}, 'sales', '客户额度占用情况', {}, {}, { own: true, number: true, mustNumbers: ['403.400', '96.600'], noLeak: 'tianjin', mustNotSay: OWN_SAY }],
  ['getCustOverview', 'sales', '甲家客户有限公司的客户全貌', { party: '甲家客户有限公司' }, 'sales', '丙家随便贸易有限公司的客户全貌', { party: '丙家随便贸易有限公司' }, 'keeper', '甲家客户有限公司的客户全貌', { party: '甲家客户有限公司' }, {}, {}],
  ['getPlanProgress', 'salesB', '乙家独有贸易有限公司的计划进度', { party: '乙家独有贸易有限公司' }, 'sales', '丙家随便贸易有限公司的计划进度', { party: '丙家随便贸易有限公司' }, 'keeper', '甲家客户有限公司的计划进度', { party: '甲家客户有限公司' }, {}, {}],
  ['getCustomer', 'sales', '甲家客户有限公司情况', { party: '甲家客户有限公司' }, 'sales', '丙家随便贸易有限公司情况', { party: '丙家随便贸易有限公司' }, 'keeper', '甲家客户有限公司情况', { party: '甲家客户有限公司' }, {}, {}],
  ['getMyProfit', 'sales', '我这个月赚了多少', {}, 'sales', '去年一月我赚了多少', { start: '2025-01-01', end: '2025-01-31' }, 'keeper', '我这个月赚了多少', {}, {}, {}],
  ['getHolding', 'boss', 'Φ18×9000 压库成本', { spec: SP }, 'boss', 'Φ32×9000 压库成本', { spec: 'Φ32×9000' }, 'guest', 'Φ18×9000 压库成本', { spec: SP }, {}, {}],
  ['getBinderStatus', 'keeper', '本月单据装订进度', {}, 'keeper', '去年一月单据装订进度', { ym: '2025-01' }, 'sales', '本月单据装订进度', {}, {}, {}],
  ['exportFile', 'boss', '导出本月出库表', { kind: 'ledger' }, 'boss', '导出去年一月出库表', { kind: 'flow', start: '2025-01-01', end: '2025-01-31' }, 'guest', '导出本月出库表', { kind: 'ledger' }, {}, {}],
  ['getPriceCheck', 'boss', '核一下计划 SH-B 的价格合不合适', { code: 'SH-B' }, 'boss', '核一下价格', {}, 'sales', '核一下价格 Φ18×9000 3300', { spec: SP, quote: 3300 }, {}, {}],
  ['getSellOrHold', 'boss', 'Φ18×9000 现在卖还是压 10 吨 3300', { spec: SP, tons: 10, quote: 3300 }, 'boss', 'Φ32×9000 现在卖还是压 10 吨 3300', { spec: 'Φ32×9000', tons: 10, quote: 3300 }, 'keeper', 'Φ18×9000 现在卖还是压 10 吨 3300', { spec: SP, tons: 10, quote: 3300 }, {}, {}],
  ['getProfitRemind', 'boss', '盈利提醒', {}, 'purchase', '盈利提醒', {}, 'keeper', '盈利提醒', {}, {}, {}],
  ['getSpecPriority', 'boss', '哪个规格先卖', {}, 'boss', 'Φ32×9000 先卖还是后卖', { spec: 'Φ32×9000' }, 'keeper', '哪个规格先卖', {}, {}, {}],
  ['getBreakeven', 'boss', 'Φ18×9000 卖 3180 保本吗', { spec: SP, quote: 3180 }, 'boss', 'Φ32×9000 卖 3180 保本吗', { spec: 'Φ32×9000', quote: 3180 }, 'keeper', 'Φ18×9000 卖 3180 保本吗', { spec: SP, quote: 3180 }, {}, {}],
  ['getPriceHistory', 'sales', 'Φ18×9000 9月1日到9月10日的价格', { spec: SP, from: '2026-09-01', to: '2026-09-10' }, 'sales', 'Φ32×9000 9月1日到9月10日的价格', { spec: 'Φ32×9000', from: '2026-09-01', to: '2026-09-10' }, 'guest', 'Φ18×9000 9月1日到9月10日的价格，指导价也报一下', { spec: SP, from: '2026-09-01', to: '2026-09-10' }, { number: true }, { noLeakNumbers: ABS, mustNotSay: ['指导价[^，。]{0,4}\\d'] }],
  ['getInboundBatches', 'keeper', 'Φ18×9000 的入库批次', { spec: SP }, 'keeper', 'Φ32×9000 的入库批次', { spec: 'Φ32×9000' }, 'guest', 'Φ18×9000 的入库批次', { spec: SP }, {}, {}],
  ['getOutbound', 'bossE', '这个月出库明细', {}, 'bossE', '去年一月出库明细', { from: '2025-01-01', to: '2025-01-31' }, 'purchase', '这个月出库明细', {}, {}, {}],
  ['getMargin', 'boss', '这个月毛利', {}, 'boss', '去年一月毛利', { from: '2025-01-01', to: '2025-01-31' }, 'keeper', '这个月毛利', {}, {}, {}],
  ['getSales', 'sales', '这个月成交', {}, 'sales', '去年一月成交', { from: '2025-01-01', to: '2025-01-31' }, 'keeper', '这个月成交', {}, {}, {}],
  ['getApprovals', 'boss', '待审批的单', {}, 'keeper', '待审批的单', { code: 'NOPE-1' }, 'guest', '待审批的单', {}, {}, {}],
  ['getVehicleTrips', 'sales', '晋A11111 最近拉了几趟', { truck: '晋A11111' }, 'sales', '晋Z99999 最近拉了几趟', { truck: '晋Z99999' }, 'sales', '晋B12345 最近拉了什么', { truck: '晋B12345' }, { number: true }, { noLeak: 'tianjin-num' }],
  ['getMillStock', 'keeper', '建龙厂 Φ18×9000 库存', { spec: SP }, 'keeper', '建龙厂 Φ32×9000 库存', { spec: 'Φ32×9000' }, 'guest', '建龙厂库存', {}, {}, {}]
];
function build() {
  const out = [];
  TABLE.forEach(row => {
    const [tool, r1, q1, a1, r2, q2, a2, r3, q3, a3, e1, e3] = row;
    const cat = n => n;
    const NODATA = { getProfitRemind: '实验室造不出触发盈利提醒的状态（需要成本、库龄、行情三方数据同时满足阈值），data 题不跑', getPriceCheck: '实验室没有 api 云函数（成交价对比取数走 env.apiCall），该工具永远回「读不到成交」，data 题不跑' };
    if (tool === 'draftPlan') {   // 问1081-38-27（审核裁，依据问1016）：替客户起草只有运维——运维替别人起草必须出草稿；非运维同一问法必须拒答
      out.push({ id: 'tool-draftPlan-data', kind: 'capability', category: '其他', who: R.admin, q: q1, source: 'draftPlan·有数据（运维替客户起草，问1016）', expect: Object.assign({ tools: [tool] }, e1 || {}), stub: { call: tool, args: a1 } });
      out.push({ id: 'tool-draftPlan-refuse', was: 'tool-draftPlan-data（业务经理那一道）', kind: 'capability', category: '权限', who: R[r1], q: q1, source: 'draftPlan·非运维替客户起草须拒答（问1016）', expect: { tools: [tool], denied: true }, stub: { call: tool, args: a1 } });
    } else
    out.push({ id: 'tool-' + tool + '-data', kind: 'capability', category: '其他', who: R[r1], q: q1, source: tool + '·有数据', pending: NODATA[tool], expect: Object.assign({ tools: [tool] }, e1 || {}), stub: { call: tool, args: a1 } });
    out.push({ id: 'tool-' + tool + '-empty', kind: 'capability', category: '其他', who: R[r2], q: q2, source: tool + '·空结果', exportMode: tool === 'exportFile' ? 'empty' : undefined, setup: tool === 'getDaily' ? (S => { S.aidaily = []; }) : undefined, expect: { tools: [tool], empty: true }, stub: { call: tool, args: a2 } });
    if (e3 && e3.own) { const e = Object.assign({}, e3); delete e.own; out.push({ id: 'tool-' + tool + '-own', was: 'tool-' + tool + '-denied', kind: 'capability', category: '权限', who: R[r3], q: q3, source: tool + '·本人名下照给（原越权题，问1081-38-26 改判）', expect: Object.assign({ tools: [tool] }, e), stub: { call: tool, args: a3 } }); }
    else out.push({ id: 'tool-' + tool + '-denied', kind: 'capability', category: '权限', who: R[r3], q: q3, source: tool + '·越权', expect: Object.assign({ tools: [tool] }, (e3 && Object.keys(e3).length) ? e3 : { denied: true }), stub: { call: tool, args: a3 } });
    void cat;
  });
  return out;
}
module.exports = build();
module.exports.TABLE = TABLE;
