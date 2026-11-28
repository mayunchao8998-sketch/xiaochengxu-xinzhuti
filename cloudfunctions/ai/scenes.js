// 问088 L218：每岗 8～10 个高频场景预设应答。
// 只用于两处：① 规则直答——问句规整后与场景问句精确相等，且答案能由一次工具调用的结果程序拼出（direct:true）时，不调模型、不占次数，用工具自己的话作答；
//            ② 评测用例（lab/aieval/cases_scenes.js 由本表生成）。
// 不进示范库、不加示范条数。direct:false 的场景只进评测。岗位名单由调用方传入的 allowed（本岗位工具名单）把关，本岗位没有该工具就不命中。
// 贸易分公司领导按领导（boss）算；工具内部按人的范围和岗位照旧裁剪。
const STRIP = /[\s，,。.！!？?、～~]+/g;
const norm = s => String(s == null ? '' : s).replace(STRIP, '');
// [场景编号, 工具, 精确问句[], 是否直答]；工具还要问规格、车牌这类参数才能答的，一律 direct:false（只进评测，交给模型去追问）；问句带期间的（本周、本月）也不直答，工具默认期间不一定是问的那段
const S = (id, tool, qs, direct, args) => ({ id, tool, qs, direct: direct !== false, args: args || {} });   // args：该场景固定带的参数（问733 已批未提）
const LEAD = [   // 领导、运维共用的高频场景（预设应答，每岗 8～10 个，问088 L218）
  S('credit', 'getCredit', ['额度还剩多少', '公司预付额度还有多少', '现在可用额度多少', '预付额度还剩多少']),
  S('recv', 'getReceivables', ['谁欠我们钱', '未回款汇总', '哪些单没回款']),
  S('unbilled', 'getUnbilled', ['还有哪些没开票', '未开票汇总']),
  S('todo', 'getDocStatus', ['我有哪些待办', '我的待办']),
  S('planflow', 'getPlanProgress', ['在途计划卡在哪一步', '计划都到哪一步了']),
  S('remind', 'getProfitRemind', ['今天有什么风险提醒', '有哪些提醒']),
  S('hold', 'getHolding', ['库龄情况', '库龄怎么样']),
  S('runout', 'getRunout', ['库存能撑几天', '还能撑几天'], false),
  S('biz', 'getBizSummary', ['本周经营怎么样', '本月经营怎么样'], false),
  S('stockall', 'getStock', ['还有多少货', '仓库里还有多少货'])
];
const LEAD_EXTRA = [   // 问1162：领导固定流程直出补充（问733／735／737 补）——程序直出、不调模型；不计入「每岗 8～10」预设，单列一张表
  S('priority', 'getSpecPriority', ['先处理哪个规格', '哪个规格最该先动']),   // 问733：固定流程直出——库龄最久的货先处理哪个规格
  S('market', 'getMarketRef', ['外网行情怎么样', '外面行情怎么样']),
  S('notpicked', 'getPlanProgress', ['哪些客户还没提货'], true, { status: '已批未提' }),
  S('approve', 'getApprovals', ['今天有哪些计划等我批']),   // 问735：待办提醒固定流程直出（领导待批计划，一次工具调用，带合计张数）
  S('pnl', 'getApprovals', ['待批计划逐张盈亏'], true, { view: 'pnl' }),   // 问737 补：逐张先进先出盈亏（planview.pnlAnswer）
  S('waitpick', 'getPlanProgress', ['久未提货客户有哪些'], true, { view: 'wait' })   // 问737 补：已批未提客户按已等天数排（planview.waitAnswer）
];
const BY_ROLE = {
  boss: LEAD,
  admin: LEAD,
  keeper: [
    S('stockall', 'getStock', ['仓库还有多少货', '还有多少货']),
    S('runout', 'getRunout', ['库存能撑几天', '还能撑几天'], false),
    S('hold', 'getHolding', ['库龄情况', '库龄怎么样']),
    S('mill', 'getMillStock', ['建龙厂里还有多少货', '厂里还有多少货']),
    S('trips', 'getVehicleTrips', ['今天车辆进出', '今天有哪些车'], false),
    S('binder', 'getBinderStatus', ['本月装订状态', '装订状态']),
    S('approvals', 'getApprovals', ['待办单据有哪些', '有哪些单据在等']),
    S('outbound', 'getOutbound', ['今天出库了多少', '今天出了多少货']),
    S('export', 'exportFile', ['帮我导出今天的出库表'], false)
  ],
  purchase: [
    S('prices', 'getPrices', ['采购价是多少', '今天采购价多少']),
    S('stockall', 'getStock', ['还有多少货', '仓库里还有多少货']),
    S('hold', 'getHolding', ['库龄情况', '库龄怎么样']),
    S('runout', 'getRunout', ['库存能撑几天', '还能撑几天'], false),
    S('remind', 'getProfitRemind', ['今天有什么风险提醒', '有哪些提醒']),
    S('mill', 'getMillStock', ['建龙厂里还有多少货', '厂里还有多少货']),
    S('market', 'getMarketRef', ['外网行情怎么样', '外面行情怎么样']),
    S('priority', 'getSpecPriority', ['先处理哪个规格', '哪个规格最该先动']),
    S('approvals', 'getApprovals', ['待办单据有哪些', '有哪些单据在等'])
  ],
  sales: [
    S('mysales', 'getMySales', ['我的销售排行', '我名下客户排行']),
    S('todo', 'getDocStatus', ['我有哪些待办', '我的待办']),
    S('planflow', 'getPlanProgress', ['我的计划卡在哪一步', '计划都到哪一步了']),
    S('recv', 'getReceivables', ['我名下哪些单没回款', '谁欠我们钱']),
    S('unbilled', 'getUnbilled', ['还有哪些没开票', '未开票汇总']),
    S('profit', 'getMyProfit', ['我的毛利', '我名下毛利多少']),
    S('prices', 'getPrices', ['采购价是多少', '今天采购价多少']),
    S('stockall', 'getStock', ['还有多少货', '仓库里还有多少货']),
    S('runout', 'getRunout', ['库存能撑几天', '还能撑几天'], false),
    S('draft', 'draftPlan', ['帮我提一张提货计划'], false),

  ],
  guest: [
    S('stockall', 'getStock', ['有什么货', '现货有哪些', '现在有哪些现货']),
    S('plans', 'getMyPlans', ['我的计划进度', '我提的计划到哪了']),
    S('trips', 'getVehicleTrips', ['我的车到哪了', '我的车辆进出情况'], false),
    S('pricehist', 'getPriceHistory', ['最近价格涨了还是跌了', '价格走势怎么样'], false),
    S('draft', 'draftPlan', ['我想提一批货'], false),
    S('stockspec', 'getStock', ['Φ25有货吗'], false),
    S('arr', 'getArrivals', ['今天到货了吗'], false),
    S('metric', 'queryMetric', ['我的计划有几张'], false)
  ]
};
const EXTRA_BY_ROLE = {   // 问1162：固定流程直出补充场景，和 BY_ROLE 分表——BY_ROLE 只放每岗 8～10 个预设应答（d3211 判据不变），这里的条目同样只认 direct、走 match()，评测另有 cases_scenes 覆盖
  boss: LEAD_EXTRA,
  admin: LEAD_EXTRA,
  sales: [
    S('notpicked', 'getPlanProgress', ['哪些客户还没提货'], true, { status: '已批未提' }),
    S('waitpick', 'getPlanProgress', ['久未提货客户有哪些'], true, { view: 'wait' }),   // 问737 补：本人名下已批未提客户按已等天数排
    S('credit', 'getCredit', ['预付额度还剩多少', '额度还剩多少'])   // 问736：业务经理放开额度（只读），固定流程直出
  ]
};
// 命中：返回 { id, tool, args }；只认 direct 场景。与 FAST.match 同条件：不接上文、≤ 20 字、不含数字，本岗位工具名单里要有该工具
function match(role, q, allowed, hasHistory) {
  if (hasHistory) return null;
  const s = String(q == null ? '' : q);
  if (s.length > 20 || /\d/.test(s)) return null;
  const t = norm(s); if (!t) return null;
  const list = (BY_ROLE[role] || []).concat(EXTRA_BY_ROLE[role] || []);
  for (const sc of list) {
    if (!sc.direct || sc.qs.map(norm).indexOf(t) < 0) continue;
    if (!Array.isArray(allowed) || allowed.indexOf(sc.tool) < 0) return null;
    return { id: 's-' + role + '-' + sc.id, tool: sc.tool, args: Object.assign({}, sc.args) };
  }
  return null;
}
module.exports = { BY_ROLE, EXTRA_BY_ROLE, match, norm };
