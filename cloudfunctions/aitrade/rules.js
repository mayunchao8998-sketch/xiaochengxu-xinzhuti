// AI 贸易 · 确定性分析规则（手册 01 T04、03 全文）。纯函数：不读库、不调模型、不写任何东西；输入是 FactBundle（readFacts 派生）＋配置＋北京日。
// 数字规则：钱＝整数分，吨＝毫吨整数，日期＝bjDayNo；缺数据一律 null 并列入 missing，绝不补 0、不补默认阈值、不让模型估。
// 本文件认的 FactBundle 派生字段（来源适配未就绪的维度按 null/[] 进来，规则如实写缺口）：
//   stock[]   { specKey, displaySpec, availableMilli, frozenMilli, frozenApplicable, inTransitMilli（已确认数量与交期、未配给具体需求的在途）, ageBasis, oldestDays, layerMilli?, physicalMilli?, discrepancy?, clueSalesUserIds?, relatedPurchasePlan? }
//   trades[]  { specKey, day, outMilli(正向有效出库), returnMilli, customerRef, salesUserId }；tradesFromDay / tradesWindowDays 说明观察区间
//   demand[]  { id, level, specKey, quantityMilli, deliveredMilli, cancelled, coveredMilli, customerRef, salesUserId, planRef, neededBy, noNeedUntil, salePriceFenPerTon? }
//   quotes[]  { id, specKey, priceFenPerTon, valid, validUntil, otherCostFen?, source }（采购询价）；saleQuotes[] { specKey, priceFenPerTon, source, day }（有权人员给的销售报价）
//   market[]  { specKey, series:[{ day, priceFenPerTon }] }；scenarioInputs[] 有权领导手填的悲观/基准/乐观（带来源人与日期）
//   cash      null 或 { availableFen }；signals[] 状态/资料/材料类信号 { type, specKey, ref, priorityClass, ownerUserId, role, detail }
'use strict';
const ids = require('./ids');
const { CHECK_OK } = require('./view');
const { bjDayNo, dayOfNo } = require('./runtime/bjday.js');
const { toCents } = require('./runtime/cents.js');
const { HOLD_RATE } = require('./runtime/price.js');

const SIGNAL_ROLES = { PLAN_CHANGE: ['sales', 'purchase'], MATERIALS_CHECK: ['keeper', 'purchase'], STOCK_CHECK: ['keeper'], CUSTOMER_PLAN_HELP: ['guest'] };
const TYPES = ['OLD_STOCK_SALE', 'DEMAND_STOCK_MATCH', 'QUICK_TRADE', 'REPLENISH_GAP', 'HOLD_OPPORTUNITY', 'PLAN_CHANGE', 'STOCK_CHECK', 'MATERIALS_CHECK', 'CUSTOMER_PLAN_HELP', 'CASH_REVIEW', 'SYSTEM_FAILURE'];
const LEVEL_RANK = { confirmed_order: 0, verified_intent: 1, repeat_history: 2, inquiry: 3 };
const PRIO_RANK = { important: 0, ordinary: 1, watch: 2 };
const RATE_FEN = toCents(HOLD_RATE);                       // 分/吨/天，权威源 price.js HOLD_RATE
const AGE_LABEL = { accounting_layer: '账面成本层库龄', physical_lot: '实物批次库龄' };
const isInt = n => typeof n === 'number' && Number.isSafeInteger(n);
const isNum = n => typeof n === 'number' && isFinite(n);
const posInt = n => isInt(n) && n > 0;
const arr = a => (Array.isArray(a) ? a : []);

// 整数除法四舍五入（非负），BigInt 保精度；溢出/非法回 null
function mulDiv(a, b, c, mode) {
  if (!isInt(a) || !isInt(b) || !isInt(c) || c <= 0 || a < 0 || b < 0) return null;
  const n = BigInt(a) * BigInt(b), d = BigInt(c);
  const q = mode === 'floor' ? n / d : (n * 2n + d) / (d * 2n);
  return q <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(q) : null;
}
const moneyOf = (milli, fenPerTon) => mulDiv(milli, fenPerTon, 1000);          // 毫吨×分/吨 → 分
const fundingOf = (milli, days) => (isInt(days) && days >= 0 ? mulDiv(milli, days * RATE_FEN, 1000) : null);
const nowNo = nowBJ => bjDayNo(nowBJ);
const confirmedLevel = l => l === 'confirmed_order' || l === 'verified_intent';

function cfgMiss(cfg, group, keys) {
  const g = (cfg && cfg[group]) || {};
  return keys.filter(k => !(isNum(g[k]))).map(k => 'CONFIG:' + group + '.' + k);
}
function needOf(taskKind, role, userId) { return userId ? { taskKind: taskKind, role: role, userId: userId } : { taskKind: taskKind, role: role }; }
function cand(type, scopeKey, specKey, ref, extra) {
  return Object.assign({ type: type, scopeKey: scopeKey || 'role:boss', specKey: specKey || null, primaryBusinessRef: ref || null,
    triggerFacts: {}, requiredChecks: [], missing: [], priorityClass: 'ordinary', needs: [] }, extra);
}

// ───────── 需求匹配与销量画像（03 §4）─────────
// 返回每条有效需求的 currentNeed/覆盖/配货，重复询价按 客户+规格 去重，已关联计划的核实记录不再加一遍
function matchDemand(stock, demand, trades, scope, cfg, nowBJ) {
  const pool = {};
  arr(stock).forEach(s => { pool[s.specKey] = isInt(s.availableMilli) && s.availableMilli > 0 ? s.availableMilli : 0; });
  const today = nowBJ ? nowNo(nowBJ) : NaN;
  const planRefs = {};
  arr(demand).forEach(d => { if (d && d.level === 'confirmed_order' && d.planRef) planRefs[d.planRef] = true; });
  const seenInquiry = {};
  const live = [];
  arr(demand).forEach(d => {
    if (!d || d.cancelled === true || !(d.level in LEVEL_RANK)) return;
    if (d.noNeedUntil && isFinite(today) && bjDayNo(d.noNeedUntil) >= today) return;              // 客户明确无需求/暂缓未到期：不再推同条件
    if (scope && scope.salesUserId && d.salesUserId !== scope.salesUserId) return;
    if (d.level !== 'confirmed_order' && d.planRef && planRefs[d.planRef]) return;                 // 已被原计划代表，不重复累计
    if (d.level === 'inquiry' || d.level === 'repeat_history') {
      const k = [d.customerRef === null || d.customerRef === undefined ? 'plan:' + d.planRef : d.customerRef, d.specKey, d.level].join('|');   // 内部计划没有客户引用：按计划号区分，不把不同内部计划的同规格询价合成一条
      if (seenInquiry[k]) return;
      seenInquiry[k] = true;
    }
    live.push(d);
  });
  // 无关联编号的相似需求（同客户同规格同数量）标可能重复，不自动累计
  const sim = {};
  live.forEach(d => { if (!d.planRef) { const k = [d.customerRef, d.specKey, d.quantityMilli].join('|'); sim[k] = (sim[k] || 0) + 1; } });
  live.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || String(a.neededBy || '9999').localeCompare(String(b.neededBy || '9999')) || String(a.id).localeCompare(String(b.id)));
  const out = [];
  live.forEach(d => {
    if (!posInt(d.quantityMilli)) { out.push({ demandId: d.id, specKey: d.specKey, level: d.level, currentNeedMilli: null, missing: ['quantity'] }); return; }
    const delivered = isInt(d.deliveredMilli) ? d.deliveredMilli : 0;
    const covered = isInt(d.coveredMilli) ? d.coveredMilli : 0;
    const need = Math.max(0, d.quantityMilli - delivered);
    const uncovered = Math.max(0, need - covered);
    if (need === 0) return;
    const give = Math.min(uncovered, pool[d.specKey] || 0);
    pool[d.specKey] = (pool[d.specKey] || 0) - give;
    out.push({ demandId: d.id, specKey: d.specKey, level: d.level, customerRef: d.customerRef || null, salesUserId: d.salesUserId || null, neededBy: d.neededBy || null,
      currentNeedMilli: need, coveredMilli: covered, uncoveredMilli: uncovered, allocatedMilli: give, shortMilli: uncovered - give,
      possibleDuplicate: !d.planRef && sim[[d.customerRef, d.specKey, d.quantityMilli].join('|')] > 1,
      history: profile(d.specKey, trades, scope, cfg, nowBJ), missing: [] });
  });
  return out;
}
// 销量画像：成交日数、客户数、净销量、集中度（分母<=0 → null）；只算 scope 内、lookback 内的有效成交
function profile(specKey, trades, scope, cfg, nowBJ) {
  const look = cfg && cfg.market && cfg.market.lookbackDays;
  if (!posInt(look)) return { missing: ['CONFIG:market.lookbackDays'], note: '历史销量不包含未满足需求' };
  const today = nowNo(nowBJ), days = {}, cust = {};
  let net = 0, n = 0;
  arr(trades).forEach(t => {
    if (!t || t.specKey !== specKey) return;
    if (scope && scope.salesUserId && t.salesUserId !== scope.salesUserId) return;
    const dn = bjDayNo(t.day);
    if (!isFinite(dn) || dn > today || today - dn >= look) return;
    const v = (isInt(t.outMilli) ? t.outMilli : 0) - (isInt(t.returnMilli) ? t.returnMilli : 0);
    net += v; n++; days[dn] = true;
    cust[t.customerRef] = (cust[t.customerRef] || 0) + v;
  });
  const pos = Object.keys(cust).map(k => cust[k]).filter(v => v > 0), totalPos = pos.reduce((a, b) => a + b, 0);
  return { tradeDays: Object.keys(days).length, customers: Object.keys(cust).length, netMilli: net, rows: n,
    concentrationPct: totalPos > 0 ? Math.round(Math.max.apply(null, pos) * 10000 / totalPos) / 100 : null, note: '历史销量不包含未满足需求', missing: [] };
}

// 距最近一次有效正向出库的天数；整个观察区间没有出库时取区间长度作下限（只比“至少多少天”）
function daysSinceOutbound(specKey, trades, facts, nowBJ) {
  const today = nowNo(nowBJ);
  let last = -Infinity;
  arr(trades).forEach(t => { if (t && t.specKey === specKey && isInt(t.outMilli) && t.outMilli > 0) { const d = bjDayNo(t.day); if (isFinite(d) && d <= today && d > last) last = d; } });
  if (isFinite(last)) return { days: today - last, atLeast: false };
  const from = facts && facts.tradesFromDay ? bjDayNo(facts.tradesFromDay) : NaN;
  return isFinite(from) ? { days: today - from, atLeast: true } : { days: null, atLeast: false };
}

// 补货缺口（03 §6）。窗口自然日数含没有销量的日子
function replenishGap(spec, stockRow, matches, facts, cfg, nowBJ) {
  const miss = [];
  const r = (cfg && cfg.replenish) || {};
  miss.push.apply(miss, cfgMiss(cfg, 'replenish', ['coverDays', 'leadDays', 'safetyMilli']));
  const confirmed = matches.filter(m => m.specKey === spec && confirmedLevel(m.level) && isInt(m.uncoveredMilli)).reduce((a, m) => a + m.uncoveredMilli, 0);
  const win = facts && facts.tradesWindowDays, minRows = cfg && cfg.market && cfg.market.minTradeRows;
  const rows = arr(facts && facts.trades).filter(t => t && t.specKey === spec && isInt(t.outMilli) && t.outMilli > 0);
  let forecast = null;
  if (!posInt(win)) miss.push('observed_window');
  else if (!isNum(minRows)) miss.push('CONFIG:market.minTradeRows');
  else if (rows.length < minRows) miss.push('forecast_insufficient');
  else if (!miss.length) {
    const today = nowNo(nowBJ);
    let net = 0;
    arr(facts.trades).forEach(t => { if (t && t.specKey === spec) { const dn = bjDayNo(t.day); if (isFinite(dn) && dn <= today && today - dn < win) net += (isInt(t.outMilli) ? t.outMilli : 0) - (isInt(t.returnMilli) ? t.returnMilli : 0); } });
    forecast = mulDiv(Math.max(0, net), r.coverDays + r.leadDays, win, 'floor');
  }
  const avail = stockRow && isInt(stockRow.availableMilli) ? stockRow.availableMilli : null;
  const inbKnown = !!(stockRow && isInt(stockRow.inTransitMilli));
  const inb = inbKnown ? stockRow.inTransitMilli : 0;
  if (avail === null) miss.push('stock');
  if (stockRow && !inbKnown) miss.push('inbound');                                  // 在途读不到：不当 0 去算缺口，不出确定承诺
  // 缺货期的低销量不是低需求：库存为 0（或标了缺货天数）而没记缺货原因 → 不判低需求，列缺口
  const stockedOut = !!(stockRow && (stockRow.availableMilli === 0 || (isInt(stockRow.stockoutDays) && stockRow.stockoutDays > 0)));
  const reasonOk = !!(stockRow && typeof stockRow.stockoutReason === 'string' && stockRow.stockoutReason.trim());
  if (stockedOut && !reasonOk) miss.push('stockout_reason');
  const safety = isInt(r.safetyMilli) ? r.safetyMilli : null;
  const base = Math.max(confirmed, forecast === null ? 0 : forecast);
  const target = safety === null ? null : base + safety;
  const gap = target === null || avail === null || !inbKnown ? null : Math.max(0, target - avail - inb);
  // 预测算不出来（样本不足）也不判低需求，不把低销量等同低需求
  return { lowDemand: stockedOut && !reasonOk ? null : forecast === null ? null : (forecast === 0 && confirmed === 0), confirmedUncoveredMilli: confirmed, forecastNeedMilli: forecast, targetNeedMilli: target, gapMilli: gap, availableMilli: avail, inboundMilli: inb, missing: miss };
}

// 历史低位线：升序取 ceil(p*N)-1；N 不足只标数据不足。同日去重取当天最后一条
function lowLine(series, cfg, nowBJ) {
  const m = (cfg && cfg.market) || {};
  const miss = cfgMiss(cfg, 'market', ['lookbackDays', 'minPriceDays', 'lowPercentile']);
  if (miss.length) return { line: null, n: 0, current: null, missing: miss };
  const today = nowNo(nowBJ), byDay = {};
  arr(series).forEach(p => { if (p && posInt(p.priceFenPerTon)) { const d = bjDayNo(p.day); if (isFinite(d) && d <= today && today - d < m.lookbackDays) byDay[d] = p.priceFenPerTon; } });
  const days = Object.keys(byDay).map(Number).sort((a, b) => a - b), vals = days.map(d => byDay[d]).sort((a, b) => a - b);
  const current = days.length ? byDay[days[days.length - 1]] : null;
  const currentDay = days.length ? dayOfNo(days[days.length - 1]) : null;           // 非交易日沿用上一个交易日的价：写明来源日，不冒充今天
  if (vals.length < m.minPriceDays) return { line: null, n: vals.length, current: current, currentDay: currentDay, missing: ['price_samples'] };
  return { line: vals[Math.ceil(m.lowPercentile * vals.length) - 1], n: vals.length, current: current, currentDay: currentDay, missing: [] };
}

// ───────── 发现机会（03 §2~§10）─────────
// 数据读取故障 → 运维（不伪装成经营机会）
function failureCases(facts, out) {
  arr(facts.missing).forEach(m => {
    if (m && m.required === true && /^SOURCE_|_FAILED$|^FACT_ROW_INVALID$/.test(String(m.code)))
      out.push(cand('SYSTEM_FAILURE', 'role:admin', null, String(m.source), { priorityClass: 'important', triggerFacts: { source: m.source, code: m.code }, needs: [needOf('diagnose', 'admin')], requiredChecks: ['诊断后有界重试并回核'] }));
  });
}

function detectCases(facts, cfg, nowBJ) {
  const out = [];
  if (!facts) return out;
  const scopeKey = facts.scopeKey || 'role:boss';
  // 审核 A1 合入项 1：事实行无效（FACT_ROW_INVALID）时不出任何经营建议，只出给运维的故障机会
  if (arr(facts.missing).some(m => m && m.code === 'FACT_ROW_INVALID')) { failureCases(facts, out); return out.filter(c => TYPES.indexOf(c.type) >= 0); }
  const stock = arr(facts.stock), specs = {};
  stock.forEach(s => { if (s && s.specKey) specs[s.specKey] = s; });
  const matches = matchDemand(stock, facts.demand, facts.trades, null, cfg, nowBJ);

  stock.forEach(s => {
    if (!s || !s.specKey) return;
    // 老库存找销路
    if (s.ageBasis === 'accounting_layer' || s.ageBasis === 'physical_lot') {
      const miss = cfgMiss(cfg, 'stock', ['ageDays', 'noOutboundDays', 'minAvailableMilli']);
      if (s.frozenApplicable === true && !isInt(s.frozenMilli)) miss.push('frozen');
      const so = daysSinceOutbound(s.specKey, facts.trades, facts, nowBJ);
      if (so.days === null) miss.push('trades');
      const tf = { availableMilli: s.availableMilli, ageBasis: s.ageBasis, ageLabel: AGE_LABEL[s.ageBasis], oldestDays: s.oldestDays, daysSinceOutbound: so.days, outboundAtLeast: so.atLeast };
      const st = (cfg && cfg.stock) || {};
      if (miss.length) {
        out.push(cand('OLD_STOCK_SALE', scopeKey, s.specKey, null, { triggerFacts: tf, missing: miss, priorityClass: 'watch', needs: [needOf('decide', 'boss')], requiredChecks: ['配置阈值待领导确认'] }));
      } else if (isInt(s.availableMilli) && s.availableMilli >= st.minAvailableMilli && isNum(s.oldestDays) && s.oldestDays >= st.ageDays && so.days >= st.noOutboundDays) {
        const needs = [needOf('decide', 'boss')], checks = [];
        arr(s.clueSalesUserIds).forEach(u => needs.push(needOf('verify', 'sales', u)));
        if (s.discrepancy === true) needs.push(needOf('verify', 'keeper'));
        if (s.relatedPurchasePlan) needs.push(needOf('quote', 'purchase'));
        if (!arr(s.clueSalesUserIds).length) checks.push('安排销售核实销路');
        out.push(cand('OLD_STOCK_SALE', scopeKey, s.specKey, null, { triggerFacts: tf, requiredChecks: checks, needs: needs, hasClue: arr(s.clueSalesUserIds).length > 0,
          missing: s.ageBasis === 'accounting_layer' ? ['实物批次对应关系未核'] : [] }));
      }
    }
    // 库存账面差异 → 核实
    if (isInt(s.physicalMilli) && isInt(s.layerMilli) && s.physicalMilli !== s.layerMilli)
      out.push(cand('STOCK_CHECK', scopeKey, s.specKey, null, { triggerFacts: { physicalMilli: s.physicalMilli, layerMilli: s.layerMilli, diffMilli: s.physicalMilli - s.layerMilli }, needs: [needOf('verify', 'keeper')], requiredChecks: ['核实物理数量'] }));
  });

  // 需求 × 库存
  matches.forEach(m => {
    if (!isInt(m.currentNeedMilli) || m.allocatedMilli <= 0) return;
    const sales = m.salesUserId;
    out.push(cand('DEMAND_STOCK_MATCH', scopeKey, m.specKey, m.demandId, { priorityClass: m.level === 'confirmed_order' ? 'important' : 'ordinary',
      triggerFacts: { level: m.level, uncoveredMilli: m.uncoveredMilli, allocatedMilli: m.allocatedMilli, possibleDuplicate: m.possibleDuplicate },
      needs: sales ? [needOf('verify', 'sales', sales)] : [needOf('decide', 'boss')], requiredChecks: m.possibleDuplicate ? ['确认是否与已有需求重复'] : [], missing: [],
      deadline: m.neededBy || null, confirmedDemand: m.level === 'confirmed_order' }));
  });

  // 快卖采购 / 补货
  const buyCands = [];
  const demandSpecs = {};
  matches.forEach(m => { if (confirmedLevel(m.level) && m.shortMilli > 0) (demandSpecs[m.specKey] = demandSpecs[m.specKey] || []).push(m); });
  const quotesBy = {};
  arr(facts.quotes).forEach(q => { if (q && q.valid !== false) (quotesBy[q.specKey] = quotesBy[q.specKey] || []).push(q); });
  Object.keys(demandSpecs).forEach(sk => {
    const ms = demandSpecs[sk], q = (quotesBy[sk] || [])[0];
    const miss = [];
    if (!q) miss.push('quote');
    if (!facts.cash) miss.push('cash');
    miss.push.apply(miss, cfgMiss(cfg, 'business', ['targetContributionFenPerTon']));
    const c = cand('QUICK_TRADE', scopeKey, sk, ms[0].demandId, { triggerFacts: { shortMilli: ms.reduce((a, m) => a + m.shortMilli, 0), hasQuote: !!q, level: ms[0].level },
      missing: miss, confirmedDemand: ms[0].level === 'confirmed_order', deadline: ms[0].neededBy || null,
      needs: (q ? [needOf('decide', 'boss')] : [needOf('quote', 'purchase')]).concat(ms[0].salesUserId ? [needOf('verify', 'sales', ms[0].salesUserId)] : []),
      requiredChecks: q ? ['核实销售价与交付条件'] : ['向供应方询价并录入真实条件'] });
    out.push(c); buyCands.push(c);
  });
  Object.keys(quotesBy).forEach(sk => {
    if (demandSpecs[sk]) return;
    const q = quotesBy[sk][0];
    out.push(cand('QUICK_TRADE', scopeKey, sk, q.id, { triggerFacts: { hasQuote: true, hasDemand: false }, missing: ['demand'], needs: [needOf('verify', 'sales')], requiredChecks: ['核实是否有真实需求'] }));
  });
  Object.keys(specs).concat(Object.keys(demandSpecs).filter(k => !specs[k])).forEach(sk => {
    const g = replenishGap(sk, specs[sk], matches, facts, cfg, nowBJ);
    if (g.gapMilli !== null && g.gapMilli > 0) {
      const c = cand('REPLENISH_GAP', scopeKey, sk, null, { triggerFacts: g, missing: g.missing.concat(facts.cash ? [] : ['cash']), needs: [needOf('quote', 'purchase'), needOf('decide', 'boss')],
        requiredChecks: ['核实补货（不是确定可采购吨数）'], confirmedDemand: g.confirmedUncoveredMilli > 0 });
      out.push(c); buyCands.push(c);
    }
  });

  // 囤货观察（低位线）
  arr(facts.market).forEach(mk => {
    if (!mk || !mk.specKey) return;
    const L = lowLine(mk.series, cfg, nowBJ);
    if (L.missing.length) {
      if (specs[mk.specKey] && L.missing.indexOf('price_samples') >= 0) out.push(cand('HOLD_OPPORTUNITY', scopeKey, mk.specKey, null, { priorityClass: 'watch', triggerFacts: { priceDays: L.n }, missing: L.missing, needs: [needOf('decide', 'boss')] }));
      return;
    }
    if (isInt(L.current) && L.current <= L.line)
      out.push(cand('HOLD_OPPORTUNITY', scopeKey, mk.specKey, null, { priorityClass: 'watch', triggerFacts: { currentFenPerTon: L.current, lowLineFenPerTon: L.line, priceDays: L.n, priceSourceDay: L.currentDay }, needs: [needOf('decide', 'boss')], requiredChecks: ['观察，不自动采购；需真实询价与需求支撑'] }));
  });

  // 状态/资料/材料信号
  // facts.plans 数组或对象都收，统一建成以字符串单号为键的无原型 map：数组下标、'constructor' 之类都命中不了
  const planMap = Object.create(null);
  if (Array.isArray(facts.plans)) facts.plans.forEach(p => { const id = p && (typeof p._id === 'string' ? p._id : p.id); if (typeof id === 'string' && id) planMap[id] = p; });
  else if (facts.plans && typeof facts.plans === 'object') Object.keys(facts.plans).forEach(k => { planMap[k] = facts.plans[k]; });
  arr(facts.signals).forEach(sg => {
    if (!sg || ['PLAN_CHANGE', 'MATERIALS_CHECK', 'CUSTOMER_PLAN_HELP', 'STOCK_CHECK'].indexOf(sg.type) < 0) return;
    const role = sg.role || (sg.type === 'CUSTOMER_PLAN_HELP' ? 'guest' : sg.type === 'PLAN_CHANGE' ? 'sales' : 'keeper');
    if (SIGNAL_ROLES[sg.type].indexOf(role) < 0) return;                               // 信号收件岗白名单：boss 不走 verify；guest 只收计划求助
    let sk = sg.scopeKey || scopeKey, detail = sg.detail || {}, ck = null;
    if (role === 'guest') {
      // 客户信号：必须带本人与公司，且本人在用户表里的公司键要和信号一致；范围一律强制为 co:<公司>，不认信号自带的 scopeKey
      const u = facts.users && typeof sg.ownerUserId === 'string' && Object.prototype.hasOwnProperty.call(facts.users, sg.ownerUserId) ? facts.users[sg.ownerUserId] : null;
      if (!(typeof sg.ownerUserId === 'string' && sg.ownerUserId && typeof sg.companyKey === 'string' && sg.companyKey && u && u.companyKey === sg.companyKey)) return;
      // 信号指向的计划单必须属于该公司（facts.plans：以单号为键、带 companyKey；A1 交付时提供），否则丢弃
      const pl = typeof sg.ref === 'string' && sg.ref ? planMap[sg.ref] || null : null;
      if (!(pl && pl.companyKey === sg.companyKey)) return;
      ck = sg.companyKey; sk = 'co:' + ck; detail = Object.assign({}, detail, { companyKey: ck });
    }
    out.push(cand(sg.type, sk, sg.specKey, sg.ref, { priorityClass: PRIO_RANK[sg.priorityClass] !== undefined ? sg.priorityClass : 'ordinary', companyKey: ck,
      triggerFacts: detail, needs: [needOf('verify', role, sg.ownerUserId)], requiredChecks: (Array.isArray(sg.checks) ? sg.checks : []).filter(x => typeof x === 'string' && CHECK_OK.indexOf(x) >= 0), deadline: sg.deadline || null }));
  });

  // 资金组合：只在有可核现金且有采购类候选时
  if (facts.cash && isInt(facts.cash.availableFen) && buyCands.length)
    out.push(cand('CASH_REVIEW', scopeKey, null, 'portfolio', { triggerFacts: { availableFen: facts.cash.availableFen, candidates: buyCands.length }, needs: [needOf('decide', 'boss')],
      missing: cfgMiss(cfg, 'business', ['cashReserveFen']), requiredChecks: ['规则组合，不是最优投资组合'] }));

  failureCases(facts, out);
  return out.filter(c => TYPES.indexOf(c.type) >= 0);
}

// ───────── 方案（03 §3 §5 §7 §8 §9）─────────
const sc = (id, label, extra) => Object.assign({ id: id, label: label, saleFen: null, costFen: null, grossFen: null, fundingFen: null, knownOtherCostFen: null, contributionFen: null, missing: [] }, extra);

// 采购类方案：销售−采购=毛利；毛利−资金−已知费用=扣已知费用后收益（不叫净利润）
function purchasePlan(milli, salePrice, buyPrice, holdDays, otherFen, targetPerTon) {
  const r = { saleFen: null, costFen: null, grossFen: null, fundingFen: null, knownOtherCostFen: isInt(otherFen) ? otherFen : null, contributionFen: null, maxBuyPriceFenPerTon: null, missing: [] };
  if (!posInt(milli)) { r.missing.push('quantity'); return r; }
  if (posInt(salePrice)) r.saleFen = moneyOf(milli, salePrice); else r.missing.push('salePrice');
  if (posInt(buyPrice)) r.costFen = moneyOf(milli, buyPrice); else r.missing.push('buyPrice');
  r.fundingFen = fundingOf(milli, holdDays); if (r.fundingFen === null) r.missing.push('holdDays');
  if (r.knownOtherCostFen === null) r.missing.push('otherCost');
  if (r.saleFen !== null && r.costFen !== null) r.grossFen = r.saleFen - r.costFen;
  if (r.grossFen !== null && r.fundingFen !== null && r.knownOtherCostFen !== null) r.contributionFen = r.grossFen - r.fundingFen - r.knownOtherCostFen;
  if (r.saleFen !== null && r.fundingFen !== null && r.knownOtherCostFen !== null && isInt(targetPerTon)) {
    const room = r.saleFen - r.fundingFen - r.knownOtherCostFen - moneyOf(milli, targetPerTon);
    if (room > 0) r.maxBuyPriceFenPerTon = mulDiv(room, 1000, milli, 'floor');          // 向下取整，保证不突破目标
  }
  return r;
}

async function buildScenarios(c, facts, cfg, adapter, nowBJ) {
  const tf = c.triggerFacts || {};
  const biz = (cfg && cfg.business) || {};
  if (c.type === 'QUICK_TRADE' || c.type === 'REPLENISH_GAP') {
    const qty = c.type === 'QUICK_TRADE' ? tf.shortMilli : tf.gapMilli;
    const q = arr(facts && facts.quotes).find(x => x && x.specKey === c.specKey && x.valid !== false);
    const dm = arr(facts && facts.demand).find(x => x && x.id === c.primaryBusinessRef);
    const confirmed = !!(dm && dm.level === 'confirmed_order');
    const hold = cfg && cfg.replenish && isInt(cfg.replenish.coverDays) ? cfg.replenish.coverDays : null;
    const none = sc('none', '不采购');
    if (!posInt(qty) || !q) return [none, sc('confirmed', '按可交付的确认需求采购', { missing: ['quote'] }), sc('staged', '资金和供应约束内小量分批', { missing: ['quote'] })];
    const mk = (id, label, m) => {
      const p = c.type === 'QUICK_TRADE' && !confirmed ? { missing: ['demand_not_confirmed'] } : purchasePlan(m, dm && dm.salePriceFenPerTon, q.priceFenPerTon, hold, q.otherCostFen, biz.targetContributionFenPerTon);
      return sc(id, label, Object.assign({ quantityMilli: m }, p.missing && p.saleFen === undefined ? { missing: p.missing } : p));
    };
    const staged = Math.max(1000, Math.floor(qty / 3 / 1000) * 1000);
    return [none, mk('confirmed', '按可交付的确认需求采购', qty), mk('staged', '资金和供应约束内小量分批', Math.min(qty, staged))];
  }
  if (c.type === 'OLD_STOCK_SALE') {
    const sp = arr(facts && facts.saleQuotes).find(x => x && x.specKey === c.specKey && posInt(x.priceFenPerTon));
    const qty = tf.availableMilli;
    const miss = sp ? [] : ['saleQuote'];
    const run = async (price, holdDays) => {
      if (!adapter || typeof adapter.preview !== 'function') return { ready: false, missing: ['FIFO_NOT_READY'] };
      if (!sp) return { ready: false, missing: ['saleQuote'] };
      const r = await adapter.preview({ specKey: c.specKey, quantityMilli: qty, salePriceFenPerTon: price, holdUntil: holdDays, scope: c.scopeKey, asOf: nowBJ });
      return r && r.ready ? r : { ready: false, missing: (r && r.missing) || [r && r.code || 'FIFO_NOT_READY'] };
    };
    const now = await run(sp && sp.priceFenPerTon, 0);
    const held = isInt(cfg && cfg.stock && cfg.stock.holdDays) ? await run(sp && sp.priceFenPerTon, cfg.stock.holdDays) : { ready: false, missing: ['CONFIG:stock.holdDays'] };
    const from = r => r.ready ? { saleFen: r.saleFen, costFen: r.cogsFen, grossFen: r.grossFen, fundingFen: r.fundingFen, knownOtherCostFen: r.knownOtherCostFen, contributionFen: r.contributionFen, costStatus: r.costStatus } : { missing: r.missing };
    const inc = now.ready && held.ready && isInt(held.contributionFen) && isInt(now.contributionFen) ? held.contributionFen - now.contributionFen : null;
    return [sc('sell_now', '按有来源的交易条件销售', from(now)), sc('sell_alt', '按有权人员给定的另一报价销售', { missing: ['altQuote'] }),
      sc('hold', '持有指定天数后再卖', Object.assign(from(held), { cumulativeContributionFen: held.ready ? held.contributionFen : null, incrementalContributionFen: inc }))].map(s => Object.assign(s, { missing: s.missing.concat(s.id === 'sell_now' ? miss : []) }));
  }
  if (c.type === 'HOLD_OPPORTUNITY') {
    const inputs = arr(facts && facts.scenarioInputs).filter(x => x && x.specKey === c.specKey && x.source && x.by && x.day);
    return inputs.map(x => {
      const buy = x.buyPriceFenPerTon, bought = x.quantityMilli, sold = Math.min(x.soldMilli, bought);
      const s = { id: x.label, label: x.label, saleFen: null, costFen: null, grossFen: null, fundingFen: null, referenceValueFen: null, missing: [], source: x.source };
      if (!posInt(bought) || !isInt(sold) || !posInt(buy) || !posInt(x.salePriceFenPerTon)) { s.missing.push('inputs'); return s; }
      s.saleFen = moneyOf(sold, x.salePriceFenPerTon);                                         // 只有已卖预测量算收入
      s.costFen = moneyOf(sold, buy);                                                          // 只结转已卖部分的成本
      s.grossFen = s.saleFen - s.costFen;
      s.fundingFen = fundingOf(bought, x.holdDays);                                            // 整批占款到持货期末
      s.referenceValueFen = moneyOf(bought - sold, x.salePriceFenPerTon);                      // 未卖部分仍是存货，参考估值单列
      s.remainingMilli = bought - sold;
      return s;
    });
  }
  if (c.type === 'CASH_REVIEW') return buildPortfolio(c, facts, cfg, arguments[5] || []);
  return [];
}

// 资金组合（03 §9）：按候选排序逐项加入，受现金保留、单规格敞口、总承诺限制；悲观情景一起算
function buildPortfolio(c, facts, cfg, analyses) {
  const cash = facts && facts.cash && facts.cash.availableFen;
  const b = (cfg && cfg.business) || {};
  const miss = [];
  if (!isInt(cash)) miss.push('cash');
  if (!isInt(b.cashReserveFen)) miss.push('CONFIG:business.cashReserveFen');
  const none = sc('none', '不采购', { commitmentFen: 0, downsideFen: 0 });
  if (miss.length) return [none, sc('confirmed_first', '确认订单优先', { missing: miss }), sc('confirmed_plus_watch', '确认订单加小量观察', { missing: miss })];
  const buy = analyses.filter(a => (a.type === 'QUICK_TRADE' || a.type === 'REPLENISH_GAP') && a.scenarios && a.scenarios[1] && isInt(a.scenarios[1].costFen));
  const room = cash - b.cashReserveFen;
  const build = (id, label, withWatch) => {
    let used = 0, down = 0, exposure = {}; const picked = [];
    buy.filter(a => withWatch || a.confirmedDemand).forEach(a => {
      const s = withWatch && !a.confirmedDemand ? a.scenarios[2] : a.scenarios[1];
      if (!s || !isInt(s.costFen)) return;
      const after = (exposure[a.specKey] || 0) + s.costFen;
      if (used + s.costFen > room || (isInt(b.maxCommitmentFen) && used + s.costFen > b.maxCommitmentFen) || (isInt(b.maxSpecExposureFen) && after > b.maxSpecExposureFen)) return;
      used += s.costFen; exposure[a.specKey] = after; picked.push(a.caseKey || a.specKey);
      if (isInt(s.contributionFen)) down += Math.min(0, s.contributionFen);       // 只累加不利一侧，乐观收益不当保底
    });
    return sc(id, label, { commitmentFen: used, downsideFen: down, picked: picked });
  };
  return [none, build('confirmed_first', '确认订单优先', false), build('confirmed_plus_watch', '确认订单加小量观察', true)];
}

// ───────── 分析、排序 ─────────
// 品名规格（显示用文本）：只取库存事实里同规格键的 displaySpec，找不到就没有；不进 material（改名不出新版本）
function specNameFor(facts, specKey) { const s = specKey && arr(facts && facts.stock).find(x => x && x.specKey === specKey); return s && typeof s.displaySpec === 'string' ? s.displaySpec : null; }
async function evaluateCase(c, facts, cfg, adapter, nowBJ, ctx) {
  const scenarios = await buildScenarios(c, facts, cfg, adapter, nowBJ, ctx && ctx.analyses);
  const impact = scenarios.map(s => (isInt(s.contributionFen) ? s.contributionFen : isInt(s.grossFen) ? s.grossFen : null)).filter(v => v !== null);
  const stable = Object.assign({}, c.triggerFacts); ['oldestDays', 'daysSinceOutbound'].forEach(k => delete stable[k]);      // 只随天数走的计数器不进“重要事实”，免得每天出新版本
  const miss = c.missing.concat(scenarios.reduce((a, s) => a.concat(s.missing || []), []));
  return Object.assign({}, c, {
    ownerScope: c.scopeKey === 'role:admin' ? 'admin' : 'company', calculationVersion: scenarios.some(s => s.costStatus) ? 'fifo' : null,
    policyVersion: cfg && cfg.policyVersion || null, configRev: cfg && cfg.rev !== undefined ? cfg.rev : null,
    material: { type: c.type, specKey: c.specKey, ref: c.primaryBusinessRef, trigger: stable, missing: miss.slice().sort(), scenarios: scenarios.map(s => ({ id: s.id, contribution: s.contributionFen === undefined ? null : s.contributionFen, commitment: s.commitmentFen === undefined ? null : s.commitmentFen })) },
    facts: { asOfBJ: nowBJ, trigger: c.triggerFacts, missing: miss, specName: specNameFor(facts, c.specKey), deadline: c.deadline || null }, scenarios: scenarios, sourceManifest: (facts && facts.sourceManifest) || [],
    impactFen: impact.length ? Math.max.apply(null, impact) : null,
    caseKey: ids.caseId(c.type, c.scopeKey, c.specKey || null, c.primaryBusinessRef || null, 1) });
}

// 排序 tuple：[优先级类, 有期限先, 期限升序, 已确认需求先, 可验证影响金额降序（未知置后）, 等待时长降序, caseId 升序]
function rankCases(list) {
  const t = a => [PRIO_RANK[a.priorityClass] === undefined ? 9 : PRIO_RANK[a.priorityClass], a.deadline ? 0 : 1, a.deadline ? bjDayNo(a.deadline) : 0, a.confirmedDemand ? 0 : 1,
    isInt(a.impactFen) ? 0 : 1, isInt(a.impactFen) ? -a.impactFen : 0, -(isInt(a.waitingDays) ? a.waitingDays : 0), a.caseKey || ''];
  return list.slice().sort((x, y) => { const a = t(x), b = t(y); for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; });
}

// 一次完整分析：发现 → 逐个评估（资金组合最后、拿其余结果）→ 排序
async function analyze(facts, cfg, adapter, nowBJ) {
  const cs = detectCases(facts, cfg, nowBJ);
  const first = [], last = [];
  for (const c of cs) (c.type === 'CASH_REVIEW' ? last : first).push(c);
  const done = [];
  for (const c of first) done.push(await evaluateCase(c, facts, cfg, adapter, nowBJ));
  for (const c of last) done.push(await evaluateCase(c, facts, cfg, adapter, nowBJ, { analyses: done }));
  return rankCases(done);
}

module.exports = { detectCases, evaluateCase, buildScenarios, matchDemand, rankCases, analyze, replenishGap, lowLine, purchasePlan, fundingOf, moneyOf, TYPES, RATE_FEN };
