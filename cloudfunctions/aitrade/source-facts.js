// source.readAll 完整读后的纯事实投影；无数据库能力，无成本/毛利计算。
'use strict';
const { specKey } = require('./runtime/speckey');
const { toMilli } = require('./runtime/cents');
const { bjDayNo, ymdOk, dayOfNo } = require('./runtime/bjday');
const PRICE = require('./runtime/price');
const { isConsignUnit } = require('./runtime/orgunits');
const FB = require('./runtime/fundbatch');
const OCC = p => p.mode !== 'direct' && (p.status === 'locked' ||
  (p.issuing === true && ['pending', 'approved'].includes(p.status) && (p.orderId === undefined || p.orderId === null || p.orderId === '')));
const LIVE = ['pending', 'approved', 'locked'];
const safe = x => Number.isSafeInteger(x);
function add(a, b) { const n = a + b; if (!safe(n)) throw new Error('FACT_ROW_INVALID'); return n; }
function qty(row, signed) {
  const w = row && row.weight, p = row && row.pieces;
  // 缺件数字段沿旧库存口径为0；非法值不能用 Number(x)||0 吞掉。
  const milli = w === undefined || w === null || w === '' ? 0 : toMilli(w);
  const pieces = p === undefined || p === null || p === '' ? 0 : Number(p);
  const key = specKey(row && row.spec);
  if (!key || milli === null || !safe(milli) || !safe(pieces) || typeof p === 'boolean' || Array.isArray(p) ||
    typeof w === 'boolean' || Array.isArray(w) || (!signed && (milli < 0 || pieces < 0))) throw new Error('FACT_ROW_INVALID');
  return { specKey: key, displaySpec: String(row.spec), milli, pieces };
}
function owners(users, token, role) {
  if (typeof token !== 'string' || !token) return [];
  return users.filter(u => u && u.status === 'active' && u.loggedOut !== true && u.role === role &&
    (u._openid === token || u.uid === token || (role === 'sales' &&
      ((u.oldOpenid === token) || (Array.isArray(u.retiredOpenids) && u.retiredOpenids.includes(token))))) &&
    !(Array.isArray(u.revokedOpenids) && u.revokedOpenids.includes(token)));
}
// 审核 A1 合入项：下游（rules 的计划映射、通知收件人）只认非空字符串 id；库里 _id 不是字符串的行不进 plans/signals，宁可丢一条也不让数字 id 混进映射
const idOk = v => typeof v === 'string' && v.length > 0;
// 2026-10-16 可用现金＝对建龙的预付额度（用户原话）：额度 fundLimitOf、已用 PRICE.fundUsed 都走预付额度页同一份算法（运行副本），可用＝额度－已用；
// 任一源不完整、CONFIG 记录坏、算不出整数分 → 返回 null（调用方照旧记 NO_CASH_SOURCE），不拿 0 冒充。不是客户预付台账 custcredit。
// 问1298-03 补：额度三本账各读各的——book＝''（自营，默认）读 CONFIG，集采／本部读 CONFIG#<单位名>；已用只算本账的单（book 显式传，
//   不再靠「单据同属一个账就照算」的兜底，否则自营没有单、只有寄存单时会把寄存账的货款当自营已用）。寄存账没配额度文档＝额度 0，不拿自营额度冒充。
function cashOf(res, day, orderRows, book) {
  book = isConsignUnit(String(book || '')) ? String(book) : '';
  const docId = book ? 'CONFIG#' + book : 'CONFIG';
  try {
    const ok = s => !!res[s] && res[s].complete === true && res[s].stable === true;
    if (!ok('millstock') || !ok('prices') || !ok('orders') || !Array.isArray(orderRows)) return null;
    const cfgs = res.millstock.rows.filter(r => r && r._id === docId);
    if (cfgs.length > 1) return null;
    const cfg = cfgs[0] || {};
    if (book && !cfgs.length) return { availableFen: 0, limitFen: 0, usedFen: 0, source: 'prepay_fund', asOf: day, book };   // 寄存账没配额度：0，不套自营
    if (cfg.fundBatches !== undefined) {
      if (!Array.isArray(cfg.fundBatches) || cfg.fundBatches.some(b => !b || typeof b !== 'object' || !ymdOk(String(b.date || '').slice(0, 10)) || !Number.isFinite(Number(b.amount)) || Number(b.amount) === 0)) return null;
      if (FB.classifyFund(cfg.fundBatches).pending.some(b => b.amount > 0)) return null;   // 同 api fundRecordBad：有待核正数，额度暂不可用
    }
    const limit = FB.fundLimitOf(cfg);
    if (typeof limit !== 'number' || !isFinite(limit)) return null;
    const used = PRICE.fundUsed(orderRows, PRICE.expandPrices(res.prices.rows), book);
    if (typeof used !== 'number' || !isFinite(used)) return null;
    const limitFen = Math.round(limit * 100), usedFen = Math.round(used * 100), availableFen = limitFen - usedFen;
    if (![limitFen, usedFen, availableFen].every(safe)) return null;
    return { availableFen, limitFen, usedFen, source: 'prepay_fund', asOf: day };
  } catch (e) { return null; }
}
function derive(res, day) {
  const has = s => !!res[s] && res[s].complete === true && res[s].stable === true;
  const rows = s => has(s) ? res[s].rows : [];
  const users = rows('users'), missing = [], stockMap = Object.create(null), plans = [], trades = [], demand = [], signals = [];
  const consignMap = Object.create(null);   // 2026-10-30 用户令（问200-10）：寄存计划的吨数事实，按货主单位＋规格；只有吨数，不进库存／占用／需求／毛利，没有任何钱字段
  const userFacts = Object.create(null);
  users.forEach(u => {
    if (u && u.status === 'active' && u.loggedOut !== true && typeof u._id === 'string' && u._id &&
      typeof u.companyKey === 'string' && u.companyKey && u.companyKey.charAt(0) !== '#') {
      userFacts[u._id] = { companyKey: u.companyKey };
    }
  });
  const get = r => stockMap[r.specKey] || (stockMap[r.specKey] = { specKey: r.specKey, displaySpec: r.displaySpec,
    physicalMilli: 0, physicalPieces: 0, reservedMilli: 0, reservedPieces: 0,
    frozenApplicable: false, frozenMilli: null, inTransitMilli: null, ageBasis: 'unknown', ageBand: null, oldestDays: null, costStatus: 'VIA_PROFIT_ADAPTER' });
  const manager = o => { const u = owners(users, o.salesOpenid, 'sales'); return u.length === 1 ? u[0]._id : null; };
  let orderOk = has('orders'), planOk = has('plans');
  if (orderOk) {
    try {
      rows('orders').forEach(o => {
        if (!o || o.voided === true || !['in', 'out', 'direct'].includes(o.mode)) return;
        // 2026-10-15 审核 7：单行日期不合法／items 不是数组 → 只跳过这一行并把它的 _id 记进 missing，不再让整份库存成交事实变 null；
        // 未来业务日的单（date > 今天）按「未来单不算在库」处理：跳过、同样记 _id。库存数量本身非法（qty 抛错）仍按原口径整源拒绝，不吞行。
        if (!ymdOk(o.date) || !Array.isArray(o.items)) { missing.push({ source: 'orders', code: 'ORDER_ROW_SKIPPED', ref: String(o._id) }); return; }
        if (o.date > day) { missing.push({ source: 'orders', code: 'ORDER_FUTURE_DATED_SKIPPED', ref: String(o._id) }); return; }
        if (o.mode === 'direct') return;
        o.items.forEach((it, line) => {
          const r = qty(it, true), s = get(r), sign = o.mode === 'in' ? 1 : -1;
          s.physicalMilli = add(s.physicalMilli, sign * r.milli); s.physicalPieces = add(s.physicalPieces, sign * r.pieces);
          if (o.mode === 'out') trades.push({ id: o._id + '#' + line, businessRef: o._id, specKey: r.specKey, day: o.date,
            outMilli: Math.max(0, r.milli), returnMilli: Math.max(0, -r.milli), customerRef: typeof o.companyKey === 'string' && o.companyKey.charAt(0) !== '#' ? o.companyKey : null,
            salesUserId: manager(o) });
        });
        // 没有前后事件基线时只能给当前资料状态，不虚构“刚上传/刚变更”。
        if (o.mode === 'out' && o.wbConfirmed !== true && o.wbWaived !== true && o.wxStatus !== 'done' &&
          o.saleSettleStatus !== 'settled' && Array.isArray(o.wenxiBills) && o.wenxiBills.length) {
          // 近30个北京自然日内的当前未核资料；历史单仍在原流程，不一次冒成新建议。
          if (bjDayNo(day) - bjDayNo(o.date) <= 30) signals.push({ type: 'MATERIALS_CHECK', specKey: null, ref: o._id, role: 'keeper', checks: ['核对单据数量'], priorityClass: 'ordinary', detail: { status: 'materials_unconfirmed' } });
          else if (!missing.some(m => m.code === 'MATERIALS_OUTSIDE_WINDOW')) missing.push({ source: 'signals', code: 'MATERIALS_OUTSIDE_WINDOW' });
        }
      });
    } catch (e) { orderOk = false; missing.push({ source: 'orders', code: 'FACT_ROW_INVALID', required: true }); }
  }
  if (planOk) {
    try {
      rows('plans').forEach(p => {
        if (!p || p.voided === true) return;
        // 问200-10：属 CONSIGN_UNITS 且在途（待审／已批／锁定）的寄存计划记吨数事实；坏行只跳过并记 missing，不拖垮自营事实
        if (isConsignUnit(p.stockOwner) && LIVE.includes(p.status) && p.mode !== 'direct') {
          try {
            if (!Array.isArray(p.rows) || !p.rows.length) throw new Error('CONSIGN_ROW');
            const rr = p.rows.map(r => qty(r, false)), unit = String(p.stockOwner);
            rr.forEach(r => {
              const k = unit + '\u0000' + r.specKey, a = consignMap[k] || (consignMap[k] = { ownerUnit: unit, specKey: r.specKey, displaySpec: r.displaySpec, pendingMilli: 0, approvedMilli: 0, lockedMilli: 0, planRefs: [] });
              const f = p.status + 'Milli'; a[f] = add(a[f], r.milli);
              if (!a.planRefs.includes(p._id)) a.planRefs.push(p._id);
            });
          } catch (e) { missing.push({ source: 'consign', code: 'CONSIGN_ROW_SKIPPED', ref: String(p._id) }); }
        }
        // 2026-10-16 寄存货（stockOwner 非空）的计划不进自营事实层（占用、需求、可售都按公司自营口径）；readAll 仍原样返回，寄存办理类消费者（remind_scan／order_scan）不受影响
        if (p.stockOwner) return;
        if (!Array.isArray(p.rows) || !p.rows.length) {
          if (OCC(p) || LIVE.includes(p.status)) throw new Error('FACT_ROW_INVALID');
          return;
        }
        const rr = p.rows.map(r => qty(r, false)), occupy = OCC(p), mgr = manager(p);
        plans.push({ id: p._id, status: typeof p.status === 'string' ? p.status : null, salesUserId: mgr,
          companyKey: typeof p.companyKey === 'string' && p.companyKey.charAt(0) !== '#' ? p.companyKey : null,
          occupiesStock: occupy, rows: rr.map(r => ({ specKey: r.specKey, quantityMilli: r.milli, pieces: r.pieces })) });
        rr.forEach((r, line) => {
          get(r);   // 完整库存未出现但有需求的规格，数量0是事实，不是读取失败的替代值。
          if (occupy) { const s = get(r); s.reservedMilli = add(s.reservedMilli, r.milli); s.reservedPieces = add(s.reservedPieces, r.pieces); }
          if (p.mode !== 'direct' && LIVE.includes(p.status)) {
            const existing = demand.find(d => d.planRef === p._id && d.specKey === r.specKey);
            if (existing) { existing.quantityMilli = add(existing.quantityMilli, r.milli); existing.coveredMilli = add(existing.coveredMilli, occupy || p.orderId ? r.milli : 0); }
            else demand.push({ id: p._id + '#' + line, planRef: p._id, specKey: r.specKey,
            level: ['approved', 'locked'].includes(p.status) ? 'confirmed_order' : 'inquiry', quantityMilli: r.milli,
            deliveredMilli: 0, coveredMilli: occupy || p.orderId ? r.milli : 0,
            customerRef: typeof p.companyKey === 'string' && p.companyKey.charAt(0) !== '#' ? p.companyKey : null, salesUserId: mgr, neededBy: ymdOk(p.neededBy) ? p.neededBy : null });
          }
        });
        // 现有改单申请的权威状态在 requests，不在 plans.changePending；本源白名单未授权requests，不猜。
        const own = owners(users, p._openid, 'guest');
        if (has('users') && own.length === 1 && typeof p.companyKey === 'string' && p.companyKey && p.companyKey.charAt(0) !== '#' &&
          own[0].companyKey === p.companyKey && typeof own[0].company === 'string' && own[0].company.trim() &&
          ['rejected', 'returned'].includes(p.status)) signals.push({ type: 'CUSTOMER_PLAN_HELP', ref: p._id, specKey: null,
          role: 'guest', ownerUserId: own[0]._id, companyKey: p.companyKey, scopeKey: 'co:' + p.companyKey,
          checks: ['核对申请状态'], priorityClass: 'ordinary', detail: { status: p.status } });
      });
    } catch (e) { planOk = false; missing.push({ source: 'plans', code: 'FACT_ROW_INVALID', required: true }); }
  }
  if (!planOk) missing.push({ source: 'stock', code: 'OCCUPANCY_SOURCE_INCOMPLETE', dep: 'plans' });
  const stock = orderOk && planOk ? Object.keys(stockMap).sort().map(k => {
    const s = stockMap[k]; s.availableMilli = add(s.physicalMilli, -s.reservedMilli);
    s.availablePieces = add(s.physicalPieces, -s.reservedPieces); return s;
  }) : null;
  let market = null;
  if (has('prices')) {
    const pp = PRICE.expandPrices(rows('prices')), keys = Object.keys(stockMap).sort();
    market = keys.map(k => {
      const days = [...new Set(pp.filter(p => Number(p.diameter) === PRICE.diaOf(k) && String(p.category || '') === PRICE.catOf(k) &&
        ymdOk(p.date) && p.date <= day && !PRICE.isWeekendYMD(p.date)).map(p => p.date))].sort();
      return { specKey: k, source: 'guidance_price', series: days.map(d => ({ day: d, priceFenPerTon: Math.round(PRICE.priceOf(pp, k, d) * 100) }))
        .filter(p => Number.isSafeInteger(p.priceFenPerTon) && p.priceFenPerTon > 0) };
    });
  }
  trades.sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  const dates = orderOk ? rows('orders').filter(o => o && !o.voided && ['in', 'out'].includes(o.mode) && ymdOk(o.date) && o.date <= day).map(o => o.date).sort() : [];
  const cash = cashOf(res, day, orderOk ? rows('orders') : null, '');   // 本事实层是自营口径（scopeKey role:boss），显式传自营账
  if (!cash) missing.push({ source: 'cash', code: 'NO_CASH_SOURCE' });
  missing.push({ source: 'quotes', code: 'NO_CONFIRMED_QUOTE_SOURCE' },
    { source: 'demand', code: 'VERIFIED_INTENT_SOURCE_NOT_CONNECTED' }, { source: 'signals', code: 'NO_CHANGE_BASELINE' },
    { source: 'signals', code: 'PLAN_CHANGE_SOURCE_NOT_ALLOWED', dep: 'requests' },
    { source: 'stock', code: 'NO_CONFIRMED_INBOUND_SOURCE' });
  // 审核：idOk 滤掉行不许静默，同一源记一次 FACT_ROW_INVALID（走故障路径，不出经营建议）
  const plansOut = planOk ? plans.filter(p => idOk(p.id)) : null;
  const sigOk = signals.filter(s => idOk(s.ref) && (s.ownerUserId === undefined || idOk(s.ownerUserId)));
  if (plansOut && plansOut.length !== plans.length) missing.push({ source: 'plans', code: 'FACT_ROW_INVALID', required: true });
  if (sigOk.length !== signals.length) missing.push({ source: 'signals', code: 'FACT_ROW_INVALID', required: true });
  const consign = planOk ? Object.keys(consignMap).sort().map(k => consignMap[k]) : null;
  return { stock, consign, users: has('users') ? userFacts : null, trades: orderOk ? trades : null, plans: plansOut, demand: planOk ? demand : null,
    quotes: null, market, cash, signals: sigOk.filter(s => s.type === 'MATERIALS_CHECK' ? orderOk : planOk),
    tradesFromDay: dates[0] || null, tradesWindowDays: dates.length ? bjDayNo(day) - bjDayNo(dates[0]) + 1 : null,
    missing, derivedComplete: orderOk && planOk };
}
module.exports = { derive, cashOf };
