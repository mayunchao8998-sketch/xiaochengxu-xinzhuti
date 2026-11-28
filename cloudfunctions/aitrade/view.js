// AI 贸易 · 岗位投影（手册 02 §6、01 T05）：projectForActor 把一份分析版本裁成该身份能看的事实清单。
// 白名单制：表里没有的字段一律不出；每个事实带稳定 key（f1、f2…），模型和解释只能通过 key 引用数字（04 M02）。
// 列表 / 详情、模型输入、生成解释、通知摘要四个出口都用同一份投影，不各裁各的。
'use strict';
const ids = require('./ids');

const FULL = ['boss', 'admin'];            // admin 只在 SYSTEM_FAILURE 的技术键上放行，见 TECH
const ALL_BIZ = ['boss', 'unit', 'sales', 'purchase', 'keeper'];
// field → [label, kind, 允许的投影身份]。boss＝公司领导（含贸易分公司）；unit＝分公司/科室领导
const T = {
  availableMilli: ['可售量', 'milli', ALL_BIZ], shortMilli: ['缺口量', 'milli', ALL_BIZ], gapMilli: ['补货缺口', 'milli', ['boss', 'unit', 'purchase']],
  confirmedUncoveredMilli: ['确认未覆盖需求', 'milli', ['boss', 'unit', 'sales', 'purchase']], forecastNeedMilli: ['预计需求', 'milli', ['boss', 'unit', 'purchase']],
  targetNeedMilli: ['目标量', 'milli', ['boss', 'unit', 'purchase']], inboundMilli: ['在途未配货', 'milli', ['boss', 'unit', 'purchase']],
  uncoveredMilli: ['未覆盖需求', 'milli', ALL_BIZ], allocatedMilli: ['可配货量', 'milli', ALL_BIZ],
  physicalMilli: ['实物数量', 'milli', ['boss', 'unit', 'keeper']], layerMilli: ['账面数量', 'milli', ['boss', 'unit', 'keeper']], diffMilli: ['差异量', 'milli', ['boss', 'unit', 'keeper']],
  ageLabel: ['库龄口径', 'text', ['boss', 'unit', 'keeper']], oldestDays: ['最老层库龄(天)', 'int', ['boss']], ageBand: ['库龄档', 'text', ['boss', 'unit']],
  daysSinceOutbound: ['距上次出库(天)', 'int', ['boss']],
  currentFenPerTon: ['当前价(元/吨)', 'price', ['boss', 'purchase']], lowLineFenPerTon: ['历史低位线(元/吨)', 'price', ['boss', 'purchase']], priceDays: ['价格样本天数', 'int', ['boss', 'purchase']], priceSourceDay: ['价格来源日', 'text', ['boss', 'purchase']],
  availableFen: ['可用现金', 'fen', ['boss']], level: ['需求等级', 'level', ['boss', 'unit', 'sales', 'purchase']]
};
const ADMIN_FUND = ['availableFen'];     // 运维额外可见的事实（只有额度类）
const S = {
  quantityMilli: ['方案数量', 'milli', ALL_BIZ], saleFen: ['预计销售额', 'fen', ['boss', 'sales']], costFen: ['成本/采购额', 'fen', ['boss', 'purchase']],
  grossFen: ['毛利', 'fen', ['boss']], fundingFen: ['资金成本', 'fen', ['boss']], knownOtherCostFen: ['已知其他费用', 'fen', ['boss']],
  contributionFen: ['扣已知费用后收益', 'fen', ['boss']], maxBuyPriceFenPerTon: ['最高采购价(元/吨)', 'price', ['boss', 'purchase']],
  cumulativeContributionFen: ['累计收益', 'fen', ['boss']], incrementalContributionFen: ['今天起增量', 'fen', ['boss']],
  commitmentFen: ['承诺金额', 'fen', ['boss']], downsideFen: ['不利情景损失', 'fen', ['boss']], referenceValueFen: ['未卖部分参考估值', 'fen', ['boss']]
};
// 客户（02 §6）：只看本公司允许的订单/需求/可售货；字段名暂定，等 A1 事实来源（CUSTOMER_PLAN_HELP 信号）落地后按实际来源校名
const CHECK_OK = ['配置阈值待领导确认', '安排销售核实销路', '核实物理数量', '确认是否与已有需求重复', '核实销售价与交付条件', '向供应方询价并录入真实条件', '核实是否有真实需求', '核实补货（不是确定可采购吨数）', '观察，不自动采购；需真实询价与需求支撑', '规则组合，不是最优投资组合', '诊断后有界重试并回核', '核对单据数量', '核对申请状态'];   // 规则自己产出的核对项（rules.js 里的字面量）
const G = { companyOrderMilli: ['本公司订单量', 'milli'], companyDemandMilli: ['本公司需求量', 'milli'], publicAvailableMilli: ['可售货量', 'milli'] };
const TECH = { source: ['故障来源', 'text'], code: ['故障类别', 'text'] };
const LEVEL = { confirmed_order: '确认订单', verified_intent: '已核实意向', repeat_history: '历史复购', inquiry: '询价' };
const TYPE_LABEL = { OLD_STOCK_SALE: '老库存找销路', DEMAND_STOCK_MATCH: '需求匹配现货', QUICK_TRADE: '快卖采购', REPLENISH_GAP: '补货缺口', HOLD_OPPORTUNITY: '囤货观察', PLAN_CHANGE: '计划变化', STOCK_CHECK: '库存核实', MATERIALS_CHECK: '资料核实', CUSTOMER_PLAN_HELP: '计划需补信息', CASH_REVIEW: '资金组合', SYSTEM_FAILURE: '系统故障' };
const SCEN_LABEL = { none: '不采购', confirmed: '按确认需求采购', staged: '小量分批', sell_now: '按当前条件销售', sell_alt: '另一报价销售', hold: '持有后再卖', confirmed_first: '确认订单优先', confirmed_plus_watch: '确认订单加小量观察', pessimistic: '悲观', base: '基准', optimistic: '乐观' };
const MISS_LABEL = { inbound: '在途数量未读到', stockout_reason: '缺货原因未核', quote: '缺采购询价', cash: '缺可核现金', demand: '缺真实需求', saleQuote: '缺销售报价', altQuote: '缺另一报价', FIFO_NOT_READY: '成本核算未就绪', price_samples: '价格样本不足', forecast_insufficient: '销量样本不足', frozen: '冻结量未读到', trades: '成交记录未读到',
  otherCost: '其他费用未核', holdDays: '持货天数未定', salePrice: '销售价未核', buyPrice: '采购价未核', demand_not_confirmed: '需求未确认', quantity: '数量未定', inputs: '情景输入不全', stock: '库存未读到', observed_window: '观察区间未定',
  '实物批次对应关系未核': '实物批次对应关系未核' };

// 投影身份：admin 业务岗之外；单位领导（scopeKey unit:*）＝unit；公司领导/贸易分公司 scopeKey role:boss
function viewRole(actor) {
  if (!actor) return null;
  if (actor.role === 'boss') return typeof actor.scopeKey === 'string' && actor.scopeKey.indexOf('unit:') === 0 ? 'unit' : 'boss';
  if (['sales', 'purchase', 'keeper', 'guest', 'admin'].indexOf(actor.role) >= 0) return actor.role;
  return null;
}
function band(days) { return !(typeof days === 'number' && isFinite(days)) ? null : days < 30 ? '30天内' : days < 60 ? '30～60天' : days < 90 ? '60～90天' : '90天以上'; }
const isI = n => typeof n === 'number' && Number.isSafeInteger(n);
function fmt(kind, v) {
  if (v === null || v === undefined) return '缺失';
  if (kind === 'milli') return isI(v) ? (v / 1000).toFixed(3).replace(/\.?0+$/, '') + ' 吨' : '缺失';
  if (kind === 'fen') return isI(v) ? (v / 100).toFixed(2) + ' 元' : '缺失';
  if (kind === 'price') return isI(v) ? (v / 100).toFixed(2) + ' 元/吨' : '缺失';
  if (kind === 'int') return isI(v) ? String(v) : '缺失';
  if (kind === 'level') return LEVEL[v] || '缺失';
  return typeof v === 'string' && /^[\u4e00-\u9fa5A-Za-z0-9_:：()（）·～\- ]{1,40}$/.test(v) ? v : '缺失';   // 文本事实只收短的、无换行无花括号的，防指令混进模型输入；收「～」是库龄档 30～60天/60～90天 要原样显示（d1200）
}

// 品名规格（只读文本）只给显示规格的岗位（领导、业务经理、物采、库管、运维——问353「运维全部功能可用」）；单位领导、客户不给；
// 不带批次、供应商、车牌、进价等；取值只来自库存事实的 displaySpec，经短文本过滤
const SPEC_ROLES = ['boss', 'sales', 'purchase', 'keeper', 'admin'];
function specNameOf(f) { const s = f && f.specName; return typeof s === 'string' && s.length > 0 && s.length <= 40 && !/[\u0000-\u001f{}<>]/.test(s) ? s : null; }
// 期限只收日期（YYYY-MM-DD），其余一律当没有
function dayOf(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; }
// 标题前缀：按任务种类＋岗位（22 §2）：库管核数量、客户补充，其余照任务种类
const PREFIX = { decide: '需要决定：', quote: '请核报价：', verify: '请核实：', diagnose: '故障：' };
function prefixOf(taskKind, role) { return taskKind === 'verify' && role === 'keeper' ? '请核数量：' : taskKind === 'verify' && role === 'guest' ? '请补充：' : (PREFIX[taskKind] || ''); }
function headline(taskKind, role, v) { return prefixOf(taskKind, role) + (v.specName ? v.specName + ' ' : '') + v.title; }

// 返回 TradeView：{ type, title, priorityClass, scopeLabel, facts:[{key,field,label,kind,value,display}], scenarios:[{id,label,facts:[…],missing}], missing:[标签], checks:[…] }
// analysis：版本里的 { type, facts:{trigger,missing}, scenarios }，requiredChecks 可选
function projectForActor(actor, analysis) {
  const vr = viewRole(actor);
  if (!vr || vr === 'guest' && analysis.type !== 'CUSTOMER_PLAN_HELP') return null;
  const out = { type: analysis.type, specName: SPEC_ROLES.indexOf(vr) >= 0 ? specNameOf(analysis.facts) : null, deadline: dayOf(analysis.facts && analysis.facts.deadline), title: TYPE_LABEL[analysis.type] || '山晋智能体建议', priorityClass: analysis.priorityClass || null,
    scopeLabel: vr === 'unit' ? String(actor.orgUnit || '本单位') : vr === 'boss' || vr === 'admin' ? '公司' : vr === 'guest' ? '本公司' : '本人范围', facts: [], scenarios: [], missing: [], checks: [] };
  let n = 0;
  const push = (arr, field, label, kind, v) => { n++; arr.push({ key: 'f' + n, field: field, label: label, kind: kind, value: v === undefined ? null : v, display: fmt(kind, v) }); };
  const tf = (analysis.facts && analysis.facts.trigger) || analysis.triggerFacts || {};
  if (vr === 'admin') {
    if (analysis.type === 'SYSTEM_FAILURE') Object.keys(TECH).forEach(k => { if (typeof tf[k] === 'string') push(out.facts, k, TECH[k][0], 'text', tf[k]); });
    // A21（用户 10-11 原令「额度运维看和改都放开」）：运维与公司领导一样看到可用现金；其余业务字段运维仍不给。别的岗位仍按 T 表，不在此放开
    Object.keys(T).forEach(k => { if (ADMIN_FUND.indexOf(k) >= 0 && k in tf) push(out.facts, k, T[k][0], T[k][1], tf[k]); });
  } else if (vr === 'guest') {
    // 事实必须带 companyKey 且与本人公司一致；不一致 ＝ 别家公司的数据，整份不给
    if (!actor.companyKey || tf.companyKey !== actor.companyKey) return null;
    Object.keys(G).forEach(k => { if (k in tf) push(out.facts, k, G[k][0], G[k][1], tf[k]); });
  } else {
    const trig = Object.assign({}, tf);
    if (vr === 'unit' || vr === 'boss') trig.ageBand = band(tf.oldestDays);
    Object.keys(T).forEach(k => { if (k in trig && T[k][2].indexOf(vr) >= 0) push(out.facts, k, T[k][0], T[k][1], trig[k]); });
    (analysis.scenarios || []).forEach(s => {
      if (!s || typeof s.id !== 'string') return;
      const v = { id: s.id, label: SCEN_LABEL[s.id] || '方案', facts: [], missing: (s.missing || []).map(m => MISS_LABEL[m] || '资料缺失') };
      Object.keys(S).forEach(k => { if (k in s && S[k][2].indexOf(vr) >= 0) push(v.facts, k, S[k][0], S[k][1], s[k]); });
      out.scenarios.push(v);
    });
  }
  const miss = (analysis.facts && analysis.facts.missing) || analysis.missing || [];
  out.missing = miss.map(m => (String(m).indexOf('CONFIG:') === 0 ? '经营参数未配置' : MISS_LABEL[m] || '资料缺失')).filter((x, i, a) => a.indexOf(x) === i);
  // 核对项：客户一律不下发；除领导、采购外（销售、保管、admin）只下发固定词表里的（信号自带的自由文字一律丢弃）；requiredChecks 不是数组按空
  out.checks = vr === 'guest' ? [] : (Array.isArray(analysis.requiredChecks) ? analysis.requiredChecks : []).filter(c => typeof c === 'string' && CHECK_OK.indexOf(c) >= 0);   // 返修五：所有岗位都只下发固定词表，不再给领导、采购开口子
  out.factHash = ids.sha(vr, out.type, out.facts.map(f => [f.field, f.value]), out.scenarios.map(s => [s.id, s.facts.map(f => [f.field, f.value])]));
  return out;
}
// 视图里所有可引用的事实：key → display
function factIndex(view) {
  const m = {};
  view.facts.forEach(f => { m[f.key] = f.display; });
  view.scenarios.forEach(s => s.facts.forEach(f => { m[f.key] = f.display; }));
  return m;
}
module.exports = { prefixOf: prefixOf, headline: headline, projectForActor: projectForActor, viewRole: viewRole, factIndex: factIndex, fmt: fmt, TYPE_LABEL: TYPE_LABEL, CHECK_OK: CHECK_OK };
