// 问088 L307 「你能看到什么」：按岗位把可读范围列出来。清单由程序按 assistant.INTENTS 的岗位表生成，不进模型、不占额度。
const Q_RE = /你(?:都|究竟)?能(?:看|查|读)(?:到|见)?(?:什么|哪些|啥)|我(?:都)?能(?:看|查|读)(?:到|见)?(?:什么|哪些|啥)|我的(?:权限|可读范围)|可读范围|你能给我看什么/;
// 类别 → 对应的意图；任一意图对该岗位开放即算可读
const CATS = [
  ['库存', ['stock', 'runout', 'holding']],
  ['待出库', ['outbound']],
  ['客户', ['customer', 'custOverview']],
  ['报价', ['guidePrice', 'marketRef']],
  ['提货计划', ['myPlans', 'planDraft', 'planProgress']],
  ['进价', ['inboundBatches', 'fnPurchase']],
  ['到货', ['arrivals']],
  ['欠款', ['receivables', 'unbilled']],
  ['毛利', ['bizSummary', 'margin']],
  ['额度', ['credit', 'fnCash']],
  ['全员流水', ['funnel', 'approvalStats', 'reconEx', 'priceSim', 'lowSale', 'custChange', 'histTrend', 'shipShift']],
  ['车辆行程', ['vehicleTrips']],
  ['价格涨跌', ['priceHistory']]
];
const NEEDS_TOP = ['额度'];   // 分公司／科室领导：额度类不可读（同 answer 里的额度口径）
function match(q) { return Q_RE.test(String(q || '')); }
function build(role, intents, opt) {
  const unitBoss = !!(opt && opt.unitBoss);
  const can = [], cannot = [];
  CATS.forEach(c => {
    let ok = c[1].some(i => intents[i] && intents[i].roles.indexOf(role) >= 0);
    if (ok && unitBoss && NEEDS_TOP.indexOf(c[0]) >= 0) ok = false;
    (ok ? can : cannot).push(c[0]);
  });
  return { role: String((opt && opt.roleName) || role), can, cannot };
}
module.exports = { match, build, CATS, Q_RE };
