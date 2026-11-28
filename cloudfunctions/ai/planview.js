'use strict';
// 问737 补：逐张盈亏、久未提货两条表的只读取数（问766：首页气泡已删，这里只剩整句直答与工具取数）（工具侧统一输出格式，程序算好，不经模型）。
//  ① pnlAnswer  待批计划逐张盈亏：同审批页「本单盈亏」四字段那套（api planPl4＝先进先出影子队列＋calcPL4），这里按 AI 取数口径照搬，逐张算；
//     范围＝调用人权限内的待批计划（data.scopedPlans：公司领导、运维看自营全部，分公司／科室领导只看本单位）；只含自营账，寄存账（集采、本部、外部货主）一律不进；
//     缺报价的计划不给盈亏（写「缺报价」），读不全、先进先出没就绪的写「暂不可算」，不拿别的数凑；金额万元 3 位，千分位。
//  ② waitAnswer 久未提货客户：已批准（approved、locked）且名下没有任何一张出库单出库已确认的计划，按客户合并——吨数合计、已等天数＝最久那张从批准时间（reviewTime）到今天；
//     口径同 api approvesug.planWaiting（同一个「还在等出库」判据）；范围同 getPlanProgress：业务经理只本人名下、领导按单位权限、两单位寄存账各看本账。
//     「几天算久」：库里没有现成的超期常量，问737 补定 7 天（已批未提货等满 7 天才算久）；按已等天数从长到短排；
const data = require('./data.js');
const PRICE = require('./price.js');
const FIFO = require('./fifo.js');
const CENTS = require('./cents.js');
const PLPL = require('./planpl.js');
const BJ = require('./bjday.js');
const CN = require('./custname.js');

const t3 = n => Number(n || 0).toFixed(3);
const comma = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// 分 → 万元 3 位带千分位，负数用「−」
const wanOf = f => Number.isSafeInteger(f) ? (f < 0 ? '−' : '') + comma((Math.abs(f) / 1000000).toFixed(3)) : '';
const REFUSE_PNL = '这项看不了：待批计划逐张盈亏只给公司领导、运维和有额度权限的领导，且只含自己那本账。';
const codeOf = p => String((p && (p.schemeCode || p.code)) || '');
const ctMs = x => { const t = x && x.createTime; const n = t instanceof Date ? t.getTime() : (t && typeof t === 'object' && t.getTime ? t.getTime() : (typeof t === 'string' ? Date.parse(t) : Number(t))); return isFinite(n) && n > 0 ? n : null; };

// 逐张盈亏：返回 { refuse?, plans:[{ code, party, specs, tons, status:'ok'|'noquote'|'na', grossFen, afterFen }], read:'ok'|'fail' }
async function pnlRows(me, today, env) {
  if (!me || ['boss', 'admin'].indexOf(me.role) < 0) return { refuse: REFUSE_PNL };
  const fg = require('./fundgate.js');
  const lu = data.ledgerUnit(me);   // 问1299-11：跟当前账走——寄存账（本人在集采、本部，或运维点名 _lv）读本账计划、本账库存层；自营照旧
  if (lu && !(fg.fundSeeOk(me) || fg.consignBossOk(me))) return { refuse: REFUSE_PNL };   // 寄存账的钱只给运维和有本账额度的领导
  const unit = !!data.unitScope(me);
  if (unit && !(fg.creditSeeOk(me) || fg.creditConsignOk(me))) return { refuse: REFUSE_PNL };   // 同钱类限制：分公司／科室领导没有额度权限的不给钱
  let scoped;
  try { scoped = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { return { plans: [], read: 'fail' }; }
  const mine = (scoped || []).filter(p => p && String(p.status || '') === 'pending' && !p.stockOwner);   // 自营账、待批
  if (!mine.length) return { plans: [], read: 'ok' };
  let osAll, prices, pendAll, pool;
  try {
    // 寄存账：库存层只取本账单（运维点名 _lv 时 env.orders 是全部单，要走账视图 ledgerOrders；账视图已抹掉货主）；指导价表是自营的，只集采带（同 assistant.ledgerEnv）
    osAll = ((lu ? await (typeof env.ledgerOrders === 'function' ? env.ledgerOrders() : data.ledgerOrders(me)) : await env.orders()) || []).filter(o => o && !o.stockOwner);
    prices = lu && lu !== require('./orgunits.js').CS_UNIT ? [] : await env.prices();
    pendAll = lu ? (scoped || []).filter(x => x && (x.status === 'pending' || x.status === 'locked') && x.mode !== 'direct')   // 寄存账：本账计划（plansStrict 已按账裁、抹掉货主）
      : ((await data.plans(['pending', 'locked'], true)) || []).filter(x => x && !x.stockOwner && x.mode !== 'direct');
    pool = PRICE.stockLayers(osAll, prices, today);
  } catch (e) { return { plans: mine.map(p => na(p)), read: 'fail' }; }
  const R = pool && pool.R, todayNo = BJ.bjDayNo(today);
  const hold0 = PRICE.holdDaysOf(osAll), hold = unit ? PLPL.holdBands(hold0) : hold0;
  const futureOut = osAll.filter(o => o.mode === 'out' && !o.voided && String(o.date || '') > today).map((o, i) => ({ id: 'o:' + String(o._id || i), rows: (o.items || []).map(it => ({ spec: it.spec, weight: it.weight, saleAmount: 0 })) }));
  const rateFen = CENTS.toCents(PRICE.HOLD_RATE);
  const cmp = (a, b) => ctMs(a) - ctMs(b) || (String(a._id) < String(b._id) ? -1 : String(a._id) > String(b._id) ? 1 : 0);
  const rk = x => (x.status === 'locked' ? 0 : 1);
  const out = mine.map(p => {
    const rows = (Array.isArray(p.rows) ? p.rows : []).filter(r => (Number(r.weight) || 0) > 0);
    const base = { code: codeOf(p), party: CN.custOf(p), specs: rows.slice(0, 2).map(r => PLPL.specDisp(r) + ' ' + t3(r.weight) + ' 吨').join('、') + (rows.length > 2 ? ' 等 ' + rows.length + ' 个规格' : ''), tons: rows.reduce((a, r) => a + (Number(r.weight) || 0), 0), status: 'na', grossFen: null, afterFen: null };
    if (PLPL.noQuoteN(rows) > 0) return Object.assign(base, { status: 'noquote' });   // 没填报价：不编价，不给盈亏
    try {
      const tid = String(p._id);
      const pend = pendAll.slice();
      if (!pend.some(x => String(x._id) === tid)) pend.push(p);
      if (pend.some(x => ctMs(x) === null)) return base;
      pend.sort((a, b) => rk(a) - rk(b) || cmp(a, b));
      const upto = [];
      for (let i = 0; i < pend.length; i++) { upto.push(pend[i]); if (String(pend[i]._id) === tid) break; }
      const queue = futureOut.slice();
      upto.forEach(x => queue.push({ id: String(x._id), rows: (Array.isArray(x.rows) ? x.rows : []).filter(r => (Number(r.weight) || 0) > 0).map(r => ({ spec: r.spec, weight: r.weight, saleAmount: PLPL.quoteLineCents(r) / 100 })) }));
      const sh = FIFO.fifoShadowQueue(R, queue, { rateFen: rateFen, dayNo: todayNo });
      const entry = sh.status === 'ok' ? sh.byId[tid] : { status: 'unavailable', reason: sh.reason };
      const pl = PLPL.calcPL4(p, entry, {}, { unit: unit, hold: hold });
      if (pl && pl.status === 'ok' && Number.isSafeInteger(pl.fifoGrossFen) && Number.isSafeInteger(pl.afterFundFen)) return Object.assign(base, { status: 'ok', grossFen: pl.fifoGrossFen, afterFen: pl.afterFundFen });
    } catch (e) { /* 算不出就是暂不可算 */ }
    return base;
  });
  return { plans: out, read: 'ok' };
  function na(p) { return { code: codeOf(p), party: CN.custOf(p), specs: '', tons: Number(p.totalWeight) || 0, status: 'na', grossFen: null, afterFen: null }; }
}

async function pnlAnswer(me, args, today, env) {
  const r = await pnlRows(me, today, env);
  if (r.refuse) return { text: r.refuse, table: [], refused: true };
  if (!r.plans.length) return r.read === 'fail' ? { text: '现在读不全待批计划，这项暂不可算，请稍后再问。', table: [] } : { text: '现在没有等您批的计划。', table: [], data: { n: 0 } };
  const okP = r.plans.filter(x => x.status === 'ok'), noQ = r.plans.filter(x => x.status === 'noquote'), nA = r.plans.filter(x => x.status === 'na');
  const sorted = okP.slice().sort((a, b) => a.grossFen - b.grossFen).concat(noQ, nA);
  const g = okP.reduce((a, x) => a + x.grossFen, 0), f = okP.reduce((a, x) => a + x.afterFen, 0), loss = okP.filter(x => x.grossFen < 0);
  let text = '待批计划 ' + r.plans.length + ' 张，能算盈亏的 ' + okP.length + ' 张';
  if (okP.length) text += '：先进先出毛利合计 ' + wanOf(g) + ' 万元，扣资金成本后 ' + wanOf(f) + ' 万元（今日指导价暂估）';
  text += '。';
  if (loss.length) text += '亏损 ' + loss.length + ' 张：' + loss.slice(0, 5).map(x => x.code).join('、') + (loss.length > 5 ? ' 等' : '') + '。';
  if (noQ.length) text += noQ.length + ' 张没填报价，不给盈亏。';
  if (nA.length) text += nA.length + ' 张暂不可算（先进先出没就绪或读不全）。';
  const cell = x => x.status === 'ok' ? wanOf(x.grossFen) : (x.status === 'noquote' ? '缺报价' : '暂不可算');
  return { text: text, table: sorted.slice(0, 20).map(x => ({ 单号: x.code, 客户: x.party, 规格吨数: x.specs, '预计盈亏（万元）': cell(x), '扣资金后（万元）': x.status === 'ok' ? wanOf(x.afterFen) : '' })),
    more: sorted.length > 20 ? { total: sorted.length, shown: 20 } : undefined,
    data: { n: r.plans.length, ok: okP.length, loss: loss.length, noQuote: noQ.length, unavailable: nA.length, grossFen: okP.length ? g : null, afterFen: okP.length ? f : null } };
}

const WAIT_DAYS = 7;   // 久未提货：已批准、没提货，等满 7 天（第 6 天不算、第 7 天算）
// 久未提货：返回 { rows:[{ party, tons, days, n }], read }（调用人权限内的计划）
async function waitRows(me, today, env) {
  if (!me || ['boss', 'admin', 'sales'].indexOf(me.role) < 0) return { rows: [], read: 'deny' };
  let ps;
  try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { return { rows: [], read: 'fail' }; }
  const live = (ps || []).filter(p => p && (p.status === 'approved' || p.status === 'locked'));
  if (!live.length) return { rows: [], read: 'ok' };
  const need = {};
  live.forEach(p => (Array.isArray(p.orderIds) && p.orderIds.length ? p.orderIds : (p.orderId ? [p.orderId] : [])).forEach(x => { if (x) need[String(x)] = 1; }));
  const byId = {};
  if (Object.keys(need).length) {
    try { ((await env.orders()) || []).forEach(o => { if (o && need[String(o._id)]) byId[String(o._id)] = o; }); } catch (e) { return { rows: [], read: 'fail' }; }
  }
  const todayNo = BJ.bjDayNo(today), by = {};
  live.forEach(p => {
    const ids = Array.isArray(p.orderIds) && p.orderIds.length ? p.orderIds : (p.orderId ? [p.orderId] : []);
    if (ids.some(x => { const o = byId[String(x)]; return o && (o.wbConfirmed === true || o.wxStatus === 'done'); })) return;   // 已有出库单出库已确认＝已提（同 api approvesug.planWaiting）
    const n = BJ.bjDayNo(p.reviewTime || p.lockedTime);
    if (!isFinite(n) || !isFinite(todayNo)) return;   // 没有批准时间：算不出等了几天，不编
    const k = CN.custOf(p), o = by[k] || (by[k] = { party: k, tons: 0, days: 0, n: 0 });
    o.tons += Number(p.totalWeight) || 0; o.n += 1; o.days = Math.max(o.days, Math.max(0, todayNo - n));
  });
  const rows = Object.keys(by).map(k => by[k]).filter(x => x.days >= WAIT_DAYS).sort((a, b) => b.days - a.days || b.tons - a.tons);
  return { rows: rows, read: 'ok' };
}

async function waitAnswer(me, args, today, env) {
  const r = await waitRows(me, today, env);
  if (r.read === 'deny') return { text: '这项看不了。', table: [], refused: true };
  if (r.read === 'fail') return { text: '现在查不到计划，请稍后再问。', table: [] };
  if (!r.rows.length) return { text: '现在没有等满 ' + WAIT_DAYS + ' 天还没提货的客户。', table: [], data: { n: 0 } };
  const tot = r.rows.reduce((a, x) => a + x.tons, 0), top = r.rows[0];
  return { text: '已批准、等满 ' + WAIT_DAYS + ' 天还没提货的客户 ' + r.rows.length + ' 个，共 ' + t3(tot) + ' 吨；等得最久的是 ' + top.party + '，已等 ' + top.days + ' 天（' + t3(top.tons) + ' 吨）。',
    table: r.rows.slice(0, 10).map(x => ({ 客户: x.party, 已定未提吨数: t3(x.tons), 已等天数: x.days })), more: r.rows.length > 10 ? { total: r.rows.length, shown: 10 } : undefined,
    data: { n: r.rows.length, tons: Math.round(tot * 1000) / 1000, maxDays: top.days } };
}

module.exports = { WAIT_DAYS, pnlRows, pnlAnswer, waitRows, waitAnswer, wanOf, REFUSE_PNL };
