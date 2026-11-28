// 2026-10-16 G10～G14（订单侧：利润过低／卖低了／价差／运费吃利润／磅差）站外推送的本地扫描。
// 原来由 aiTradeTick 经 deps.scanApi 回调 api.scanRemind；生产里没人接这个回调，推送永远 apiScan:'unbound'。
// 现在 aitrade 自己算：规则与盈亏计算走 runtime 里的纯函数副本（remind_order／planpl／permtable／price／fifo，build_aitrade_runtime.py 生成，
// 与 api 逐字一致），数据用 remind_scan.produce 已经读完整、核过前后一致的 orders／plans／prices。本文件不读库、不写库、不调云函数。
// 逻辑逐段对照 cloudfunctions/api/index.js 的 scanRemind／planDocExtras／planPl4／planRemind／shadowLots／layerEvenMap，改一边另一边必须一起改（d2010 对拍）。
// 隔离（与 api 同）：只给公司领导／运维；单位领导（boss 且 orgUnit 不是全权单位）只看本单位的计划与成交，不含 G12 价差，不给金额；
// 计划只算「这个人在 reviewPlan 判定下批得了」的（permtable 同一张表）；在途计划按 _id 升序取前 10。
'use strict';
const PLPL = require('./runtime/planpl.js');
const RMD = require('./runtime/remind_order.js');
const PRICE = require('./runtime/price.js');
const FIFO = require('./runtime/fifo.js');
const CENTS = require('./runtime/cents.js');
const PT = require('./runtime/permtable.js');
const OU = require('./runtime/orgunits.js');
const { specKey } = require('./runtime/speckey.js');
const { bjDay, bjDayNo } = require('./runtime/bjday.js');

const unitScope = me => (!me || me.role !== 'boss' ? null : (OU.isFullUnit(String(me.orgUnit || '')) && String(me.orgUnit || '') !== '' ? null : String(me.orgUnit || '')));
// 问499-10／问543-3：计划按单位送——与 api、ai 同一份 planscope（runtime 副本，build_aitrade_runtime.py 生成，preflight 钉死不许内联）
const PS = require('./runtime/planscope.js');
const planUnitsOf = PS.planUnitsOf;
const planUnitOf = p => String((p && p.stockHost) || '') || String((p && p.stockOwner) || '') || String((p && p.orgUnit) || OU.TOP_UNIT);   // 同 api planUnit
const planSeeOwn = (me, p) => PS.planSeeOk(me, planUnitOf(p), p);
const selfOwned = o => !(o && o.stockOwner);
const byIdAsc = (a, b) => (String(a._id) < String(b._id) ? -1 : String(a._id) > String(b._id) ? 1 : 0);
const ctOf = x => { const t = x.createTime; const n = t instanceof Date ? t.getTime() : (t && typeof t === 'object' && t.getTime ? t.getTime() : (typeof t === 'string' ? Date.parse(t) : Number(t))); return isFinite(n) && n > 0 ? n : null; };
const planForUnit = p => (p && p.stockOwner ? Object.assign({}, p, { orgUnit: String(p.stockOwner) }) : p);   // api planForUnitScope('plan')
const canReview = (me, p) => { try { return PT.actionsFor(me, 'plan', planForUnit(p)).some(a => a.action === 'reviewPlan'); } catch (e) { return false; } };

function layerEvenMap(pool, todayNo, band) {
  const m = {};
  Object.keys((pool && pool.specs) || {}).forEach(k => {
    const sp = pool.specs[k];
    m[k] = PLPL.layerBreakeven(sp.layers, todayNo, { band: !!band, pendingMilli: (sp.corrPendM || 0) + (sp.pendOutM || 0) + (sp.overM || 0) });
  });
  return m;
}
// 本单在先进先出队列里扣到的成本层的入库单号（出处要真批次号；~ 开头的合成号不显示）
function shadowLots(R, queue, tid) {
  const left = {}, byKey = {}, codes = [];
  FIFO.fifoLayerLeft(R).forEach(L => { if (L.left > 0) { left[L.id] = L.left; (byKey[L.key] = byKey[L.key] || []).push(L); } });
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i], mine = String(q.id) === tid;
    (q.rows || []).forEach(r => {
      let need = CENTS.toMilli(r.weight) || 0;
      (byKey[specKey(r.spec)] || []).forEach(L => {
        if (need <= 0 || !(left[L.id] > 0)) return;
        const take = Math.min(need, left[L.id]); left[L.id] -= take; need -= take;
        if (mine && L.code && String(L.code).charAt(0) !== '~' && codes.indexOf(String(L.code)) < 0) codes.push(String(L.code));
      });
    });
    if (mine) break;
  }
  return codes;
}

// d：{ orders（自营、含作废）, plans, prices（原始价目行）, remindRaw }；今日 / 本周都按 now（毫秒）的北京日
function ctxOf(d, now) {
  const today = bjDay(now);
  const prices = PRICE.expandPrices(d.prices || []);
  const orders = (d.orders || []).filter(o => selfOwned(o) && o.voided !== true);
  // 问1299-10：allOrders＝三本账全部单（含货主），按账取用；orders 仍是自营（G12 价差、G14 磅差是公司级自营事实，不动）
  return { today: today, todayNo: bjDayNo(today), prices: prices, orders: orders, allOrders: (d.orders || []).filter(o => o && o.voided !== true), cfg: RMD.cfgOf(d.remindRaw), plans: d.plans || [] };
}

// 问1299-10：owner＝这张计划所在的账（空＝自营，集采分公司／物资贸易总部＝寄存账）；同 api planPl4(owner)（问543-6）：库存层、在途计划、未来出库都只取本账
function planPl4(me, p, c, allOrd, hold, owner, unOv) {
  const U = unOv === undefined ? unitScope(me) : unOv;   // 问1297-12：本账持有人（集采、本部的领导看自己那本账）传 null＝给金额，同公司级；不传＝按人算单位范围（老行为）
  const un = reason => PLPL.calcPL4(p, { status: 'unavailable', reason: reason }, {}, { unit: U, hold: hold });
  const ow = String(owner || '');
  const inBook = x => (ow ? String((x && x.stockOwner) || '') === ow : !(x && x.stockOwner));
  if (p && String(p.stockOwner || '') !== ow) return { pl4: un('CONSIGN'), lots: null };
  const bookOrd = ow ? allOrd.filter(inBook) : allOrd;
  let pool;
  try { pool = PRICE.stockLayers(bookOrd, c.prices, c.today, ow); } catch (e) { return { pl4: un('NO_FIFO'), lots: null }; }
  const R = pool && pool.R, evenMap = layerEvenMap(pool, c.todayNo, !!U);
  const pend = c.plans.filter(x => x && (x.status === 'pending' || x.status === 'locked') && inBook(x) && x.mode !== 'direct');
  const tid = String(p._id);
  if (!pend.some(x => String(x._id) === tid)) pend.push(p);
  if (pend.some(x => ctOf(x) === null)) return { pl4: un('NO_ORDER'), lots: null };
  const rk = x => (x.status === 'locked' ? 0 : 1);
  pend.sort((a, b) => rk(a) - rk(b) || (ctOf(a) - ctOf(b)) || byIdAsc(a, b));
  const upto = [];
  for (let i = 0; i < pend.length; i++) { upto.push(pend[i]); if (String(pend[i]._id) === tid) break; }
  const queue = [];
  bookOrd.filter(o => o.mode === 'out').forEach(o => {
    if (String(o.date || '') > c.today) queue.push({ id: 'o:' + String(o._id), rows: (o.items || []).map(it => ({ spec: it.spec, weight: it.weight, saleAmount: 0 })) });
  });
  upto.forEach(x => {
    queue.push({ id: String(x._id), rows: (Array.isArray(x.rows) ? x.rows : []).filter(r => (Number(r.weight) || 0) > 0).map(r => ({ spec: r.spec, weight: r.weight, saleAmount: PLPL.quoteLineCents(r) / 100 })) });
  });
  const sh = FIFO.fifoShadowQueue(R, queue, { rateFen: CENTS.toCents(PRICE.HOLD_RATE), dayNo: c.todayNo });
  const entry = sh.status === 'ok' ? sh.byId[tid] : { status: 'unavailable', reason: sh.reason };
  const out4 = PLPL.calcPL4(p, entry, evenMap, { unit: !!U, hold: hold });
  let lots = null;
  try { if (out4 && out4.status === 'ok' && !U) lots = shadowLots(R, queue, tid); } catch (e) { lots = null; }
  return { pl4: out4, lots: lots };
}

// 一张在途计划的 G10／G11／G13 条（api planRemind）
function planRemind(me, p, c, pl4, lots, g06, unOv) {
  const out = [];
  try {
    const un = unOv === undefined ? unitScope(me) : unOv, rows = Array.isArray(p.rows) ? p.rows : [], tons = RMD.tonsOf(rows);
    const a = RMD.g10(pl4, g06, tons, c.cfg, { unit: !!un, lots: lots || [] }); if (a) out.push(a);
    let b = null;
    try {
      let ord = c.orders.filter(o => o.mode === 'out' || o.mode === 'direct');
      if (un) ord = ord.filter(o => String(o.orgUnit || '') === un);
      b = RMD.g11(p, ord, c.today, c.cfg, { unit: !!un });
    } catch (e) { b = null; }
    if (b) out.push(b);
    const g = RMD.g13(p, pl4, tons, c.cfg, { unit: !!un }); if (g) out.push(g);
  } catch (e) { /* 提醒条没算出就不出 */ }
  return out;
}

// 问1297-12（用户原话：山晋的资金规则、金额规则全部适用于三家，入库、仓储成本的规则）：集采、本部的领导按本单位那本账扫 G10／G11／G13（在途计划盈亏）与 G12（本账业务经理价差）。
//   只取本账的单与计划（stockOwner === 本账），不见山晋、不见另一家；本账持有人给金额（同公司级，unit 传 null）；批不了的计划不给那张卡的提醒（canReview，集采计划只贸易分公司以上能批，集采领导不收）。
//   G14（结算吨位差）只属山晋，两单位不开。
function scanBook(me, bk, d, now) {
  const c0 = ctxOf(d, now), inB = o => String((o && o.stockOwner) || '') === bk;
  const c = Object.assign({}, c0, { orders: c0.allOrders.filter(inB) }), items = [];   // c.orders＝本账未作废的单（G11 的成交取这里）
  const pend = c.plans.filter(p => p && p.status === 'pending' && p.voided !== true && inB(p) && planSeeOwn(me, p)).sort(byIdAsc).slice(0, 10);
  const allOrd = c.orders.filter(o => o.mode === 'in' || o.mode === 'out');
  let hold = null, holdOk = true;
  try { hold = PRICE.holdDaysOf(allOrd); } catch (e) { holdOk = false; }
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i];
    if (!canReview(me, p)) continue;
    let pl4 = null, lots = null;
    try { if (!holdOk) throw new Error('HOLD'); const r = planPl4(me, p, c, allOrd, hold, bk, null); pl4 = r.pl4; lots = r.lots; } catch (e) { pl4 = null; lots = null; }
    const g06 = PLPL.calcG06(pl4, p, { unit: false });
    planRemind(me, p, c, pl4, lots, g06, null).forEach(it => items.push(Object.assign({}, it, { key: String(p._id) + ':' + it.id, planId: String(p._id), code: String(p.schemeCode || ''), act: '去原单' })));
  }
  const t = new Date(now + 8 * 3600e3), dow = (t.getUTCDay() + 6) % 7, mon = new Date(t.getTime() - dow * 86400e3).toISOString().slice(0, 10);
  const f = RMD.spreadFacts(c.orders.filter(o => o.mode === 'out' || o.mode === 'direct'), mon, c.today, c.cfg), w = f.specs && f.specs[0];
  if (w) items.push({ id: 'g12', key: 'g12:' + w.spec, kind: 'spread', title: w.spec + ' 业务经理价差大', cells: [{ l: '最高', n: RMD.num1(w.hi), cls: '' }, { l: '最低', n: RMD.num1(w.lo), cls: 'warn' }, { l: '价差', n: RMD.num1(w.spread), cls: 'warn' }], label: '本周成交 ' + w.spec, act: '看测算', impactFen: Math.round(w.spread * 100), mag: Math.round(w.spread * 100) });
  return { items: items, day: c.today };
}

function scan(me, d, win) {
  if (!me || me.status !== 'active' || (me.role !== 'boss' && me.role !== 'admin')) return { items: [], denied: true };
  if (me.role === 'boss' && !String(me.orgUnit || '')) return { items: [], denied: true };   // 2026-11-03 问499 修补五 2：没填单位的领导不给自营提醒（原 !== '' 是空操作）
  const now = Number(win && win.now) || Date.now();
  if (me.role === 'boss' && OU.isConsignUnit(String(me.orgUnit || ''))) return scanBook(me, String(me.orgUnit), d, now);   // 问1297-12：集采、本部的领导按本单位那本账扫
  const c = ctxOf(d, now), un = unitScope(me), items = [];
  const pend = c.plans.filter(p => p && p.status === 'pending' && p.voided !== true && !p.stockOwner && planSeeOwn(me, p)).sort(byIdAsc).slice(0, 10);
  const allOrd = c.orders.filter(o => o.mode === 'in' || o.mode === 'out');
  let hold = null, holdOk = true;
  try { const hold0 = PRICE.holdDaysOf(allOrd); hold = un ? PLPL.holdBands(hold0) : hold0; } catch (e) { holdOk = false; }   // api：库龄算不出＝本单盈亏四数不可算（pl4 为 null）
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i];
    if (!canReview(me, p)) continue;   // 批不了的人不给这张卡的提醒（api planDocExtras 只对 acts 含 reviewPlan 的出 review.remind）
    let pl4 = null, lots = null;
    try { if (!holdOk) throw new Error('HOLD'); const r = planPl4(me, p, c, allOrd, hold); pl4 = r.pl4; lots = r.lots; } catch (e) { pl4 = null; lots = null; }
    const g06 = PLPL.calcG06(pl4, p, { unit: !!un });
    planRemind(me, p, c, pl4, lots, g06).forEach(it => items.push(Object.assign({}, it, { key: String(p._id) + ':' + it.id, planId: String(p._id), code: String(p.schemeCode || ''), act: '去原单' })));
  }
  if (!un) {   // G12 价差是公司级事实；单位领导不看别人的价
    const t = new Date(now + 8 * 3600e3), dow = (t.getUTCDay() + 6) % 7, mon = new Date(t.getTime() - dow * 86400e3).toISOString().slice(0, 10);
    const ord = c.orders.filter(o => o.mode === 'out' || o.mode === 'direct');
    const f = RMD.spreadFacts(ord, mon, c.today, c.cfg), w = f.specs && f.specs[0];
    if (w) items.push({ id: 'g12', key: 'g12:' + w.spec, kind: 'spread', title: w.spec + ' 业务经理价差大', cells: [{ l: '最高', n: RMD.num1(w.hi), cls: '' }, { l: '最低', n: RMD.num1(w.lo), cls: 'warn' }, { l: '价差', n: RMD.num1(w.spread), cls: 'warn' }], label: '本周成交 ' + w.spec, act: '看测算', impactFen: Math.round(w.spread * 100), mag: Math.round(w.spread * 100) });
  }
  c.orders.filter(o => o.scaleDiff && typeof o.scaleDiff === 'object')
    .sort((a, b) => (String(a.date || '') < String(b.date || '') ? 1 : String(a.date || '') > String(b.date || '') ? -1 : 0)).slice(0, 20)
    .forEach(o => {
      if (un && String(o.orgUnit || '') !== un) return;
      const g = RMD.g14(RMD.scaleFacts(o.scaleDiff.outT, o.scaleDiff.setT, un ? 0 : o.scaleDiff.price, c.cfg), o.code);
      if (g) items.push(Object.assign({}, g, { key: 'g14:' + String(o._id), planId: String(o.planId || ''), code: String(o.code || '') }));
    });
  return { items: items, day: c.today };
}

// 2026-10-30 用户令（问200-10）：寄存货待审计划计数，按货主单位分，只出张数与吨数，不带任何单价／金额。
// 看得到哪几家：单位领导只看自己那一家（且那家得是寄存单位）；公司领导（FULL_UNITS）看全部寄存单位但分开列；其余岗位不出。
// 返回 [{ unit, count, milli }]（按单位名排序，有待审计划的才列）。自营路径（scan／planPl4）一行不动。
function consignPending(plans, me) {
  if (!me || me.status !== 'active' || me.role !== 'boss') return [];
  if (String(me.orgUnit || '') === '') return [];   // 问499-C2（同问527 bookgate）：没填单位的领导不算公司领导档，看不到两单位（集采、本部）的待办；自营老兼容不动
  const mine = unitScope(me), psu = planUnitsOf(me);   // mine：null＝公司领导；psu：问499-10 领导范围＝本人 orgUnit ∪ planUnits（null＝全看）
  const by = {};
  (plans || []).forEach(p => {
    if (!p || p.voided === true || p.status !== 'pending' || !OU.isConsignUnit(p.stockOwner)) return;
    const u = String(p.stockOwner);
    if (mine !== null && mine !== u) return;
    if (mine === null && u === OU.CONSIGN_UNITS[0] && String(me.orgUnit || '') !== OU.TOP_UNIT) return;   // 问1232-07／裁定 问534：待审计划走 canApprove——只批贸易、本部，贸易分公司领导（含杨晓锋 bookAll、planUnits 写了集采的）集采待审永不给；只有公司领导单位给集采
    if (psu !== null && psu.indexOf(u) < 0) return;   // 问499-10：贸易分公司领导（FULL_UNITS）也收不到集采、本部的计划
    const a = by[u] || (by[u] = { unit: u, count: 0, milli: 0 });
    a.count++;
    (Array.isArray(p.rows) ? p.rows : []).forEach(r => { const m = CENTS.toMilli(r && r.weight); if (Number.isSafeInteger(m) && m > 0) a.milli += m; });
  });
  return Object.keys(by).sort().map(k => by[k]);
}

// 给 remind_scan.produce 用：数据读一遍，按人调 scan
function bind(d) { return async (u, win) => scan(u, d, win); }
module.exports = { scan: scan, bind: bind, consignPending: consignPending, _planSeeOwn: planSeeOwn };   // _planSeeOwn 只给演练 d5915 用
