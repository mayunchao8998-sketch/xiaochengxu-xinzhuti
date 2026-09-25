// 只读取数：AI 云函数自己查库，不经 api（云函数互调拿不到调用人身份）。
// 口径照抄 api 对应接口；lab/d74 会拿同一份数据把这里和 api 的结果对一遍，防止悄悄分叉。
const cloud = require('wx-server-sdk');
const { expandPrices, normSpec } = require('./price.js');
const ST12 = require('./state12.js');   // 2026-09-24 AI 开放：车辆趟次带状态

function db() { return cloud.database(); }
async function all(coll, where, field) {
  const out = [];
  for (let skip = 0; skip < 20000; skip += 1000) {
    let q = db().collection(coll).where(where || {});
    if (field) q = q.field(field);
    const r = await q.skip(skip).limit(1000).get().catch(() => ({ data: [] }));
    const d = r.data || [];
    out.push(...d);
    if (d.length < 1000) break;
  }
  return out;
}
async function orders() { return (await all('orders', {})).filter(o => o && o.voided !== true); }
async function prices() { return expandPrices(await all('prices', {})); }
async function plans(statuses) {
  const _ = db().command;
  return all('plans', statuses ? { status: _.in(statuses) } : {});
}
// AI 的数据边界：先在服务端按身份裁剪，再交给任何工具或模型。
// 库管、领导、运维保留现有全量权限；业务经理只拿自己名下的单和计划。
// 归属只认 salesOpenid（2026-09-23 待办 0.9，同 api.ownsSales）：不按 salesManager 名字认，没有账号归属的不归任何业务经理。
function isSales(me) { return !!me && me.role === 'sales'; }
function ownSales(me, row) {
  if (!isSales(me) || !row) return false;
  const ids = [me._openid, me.oldOpenid].filter(Boolean).map(String);
  const oid = String(row.salesOpenid || '');
  return !!oid && ids.indexOf(oid) >= 0;
}
// 2026-09-23 待办 1.7：按所属单位隔开，同 api unitScope/inUnit——只隔领导；单据没 orgUnit 的归「公司领导」
const TOP_UNIT = '公司领导';
function unitScope(me) {
  if (!me || me.role !== 'boss') return null;
  const u = String(me.orgUnit || '');
  return (!u || u === TOP_UNIT) ? null : u;
}
function inUnit(me, row) { const sc = unitScope(me); return !sc || String((row && row.orgUnit) || TOP_UNIT) === sc; }
async function scopedOrders(me) {
  const rows = await orders();
  if (isSales(me)) return rows.filter(o => ownSales(me, o));
  return unitScope(me) ? rows.filter(o => inUnit(me, o)) : rows;
}
async function scopedPlans(me) {
  const rows = await plans();
  if (!isSales(me)) return unitScope(me) ? rows.filter(p => inUnit(me, p)) : rows;   // 2026-09-23 待办 1.7
  return rows.filter(p => ownSales(me, p));   // 2026-09-24 第 3-4 批 3-9（审核定）：业务经理只认 salesOpenid，不认本人提交——交接转走的原人问 AI 取不到
}
async function config() {
  const r = await db().collection('millstock').doc('CONFIG').get().catch(() => null);
  return (r && r.data) || {};
}
function fundLimitOf(cfg) {
  const b = Array.isArray(cfg.fundBatches) ? cfg.fundBatches.filter(x => x && x.date && Number(x.amount)) : [];
  if (b.length) return Math.round(b.reduce((a, x) => a + Number(x.amount), 0) * 100) / 100;
  return Number(cfg.fundLimit) > 0 ? Number(cfg.fundLimit) : 4800000;
}

// ---------- 客户可见（与 api 的 GUEST_ALLOW 只读接口同口径，一个成本字段都不带）----------
// qGuestStock：入库 − 出库 − 已下未建单计划（客户已提/待审/已锁）
function guestStockFrom(os, ps) {
  const inW = {}, outW = {}, inP = {}, outP = {};
  os.forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;
    (o.items || []).forEach(it => {
      const k = it.spec;
      const w = Number(it.weight || 0), p = Number(it.pieces || 0);
      if (o.mode === 'in') { inW[k] = (inW[k] || 0) + w; inP[k] = (inP[k] || 0) + p; }
      else { outW[k] = (outW[k] || 0) + w; outP[k] = (outP[k] || 0) + p; }
    });
  });
  const rv = {}, lk = {};
  ps.forEach(pl => {
    if (['customer_submitted', 'pending', 'locked'].indexOf(pl.status) < 0) return;
    if (pl.mode === 'direct') return;   // 直发不出库、不占现货（与 api 的 livePlanReservedBySpec 同口径，2026-09-18）
    (pl.rows || []).forEach(r => {
      const add = m => { if (!m[r.spec]) m[r.spec] = { w: 0, p: 0 }; m[r.spec].w = Number((m[r.spec].w + Number(r.weight || 0)).toFixed(3)); m[r.spec].p += Math.max(0, Math.round(Number(r.pieces) || 0)); };
      add(rv); if (pl.status === 'locked') add(lk);
    });
  });
  const specs = Object.keys(inW).concat(Object.keys(outW)).filter((k, i, a) => a.indexOf(k) === i).map(k => {
    const r = rv[k] || { w: 0, p: 0 };
    return { spec: k, left: Number((((inW[k] || 0) - (outW[k] || 0)) - r.w).toFixed(3)), pieces: Math.max(0, ((inP[k] || 0) - (outP[k] || 0)) - r.p) };
  }).filter(s => s.left > 0.0005);
  const locked = Object.keys(lk).map(k => ({ spec: k, weight: lk[k].w, pieces: lk[k].p })).filter(x => x.weight > 0.0005 || x.pieces > 0);
  return { specs, locked };
}
// qGuestQuotes：**只给涨跌差值**（chg/dir），不含绝对价 mill、不含吨数。
// （2026-09-20 改注释：原写「只给挂牌价与涨跌」，那是 09-19 撤 mill 之前的口径——
//   陈旧注释＝下个人的错前提，照它去把 mill 补回来，就是把入库价锚交给客户。）
function guestQuotesFrom(os, docs) {
  const pk = {};
  docs.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(doc => {
    const dt = String(doc.date || ''); if (!dt || doc.mirrorOf) return;
    const list = (doc.items && doc.items.length) ? doc.items : (doc.diameter !== undefined ? [doc] : []);
    list.forEach(it => {
      const mill = Number(it.mill || 0); if (!(mill > 0)) return;
      const key = String(it.category || '') + '|' + Number(it.diameter);
      if (!pk[key]) pk[key] = {};
      if (pk[key][dt] === undefined) pk[key][dt] = mill;
    });
  });
  const mi = {};
  Object.keys(pk).forEach(key => {
    const ds = Object.keys(pk[key]).sort(); const last = pk[key][ds[ds.length - 1]]; const prev = ds.length >= 2 ? pk[key][ds[ds.length - 2]] : last;
    mi[key] = { mill: Math.round(last), chg: Math.round(last - prev), dir: last > prev ? 'up' : (last < prev ? 'down' : 'flat') };
  });
  const st = guestStockFrom(os, []);
  const diaOf = s => Number((String(s).match(/(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const catOf = s => /盘螺/.test(s) ? '盘螺' : (/高线|线材/.test(s) ? '高线' : '螺纹钢');
  // 2026-09-19 用户定：绝对价(mill=建龙报价、减价差=我方入库价)不给客户；只返回涨跌 chg/dir(公开行情、差值推不回绝对价)。
  // mill 仍在上面内部用来算 chg，但不进返回对象。
  return st.specs.map(x => { const m = mi[catOf(x.spec) + '|' + diaOf(x.spec)] || { chg: 0, dir: 'flat' }; return { spec: x.spec, chg: m.chg, dir: m.dir }; });
}
// 2026-09-24 AI 开放：客户本公司的计划（原 guestPlansFrom 里的那段筛选抽出来，车辆趟次也用）
function guestOwnPlans(ps, me) {
  const ids = (me._coIds && me._coIds.length) ? me._coIds : [me._openid, me.uid, me.oldOpenid].filter(Boolean);
  const key = String(me._coKey || me.companyKey || '');
  const INTERNAL = ['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'];
  if (key.charAt(0) === '#') return [];
  return ps.filter(p => (p.companyKey && typeof p.companyKey === 'object') ? false
    : p.companyKey ? (!!key && p.companyKey === key) : (INTERNAL.indexOf(String(p.byRole || '')) < 0 && ids.indexOf(p._openid) >= 0));
}
function guestPlansFrom(ps, me) {
  // 2026-09-23 待办 1.4：客户按公司看（ai/index.js 入口算好 me._coIds）；没算的退回本人
  const ids = (me._coIds && me._coIds.length) ? me._coIds : [me._openid, me.uid, me.oldOpenid].filter(Boolean);
  // 2026-09-23 I8 根治（同 api coDocOk）：单上有 companyKey 的只认它（提交当时的公司）；老单没有的照旧按提交人认
  const key = String(me._coKey || me.companyKey || '');
  // 2026-09-24 I8 返修 3：老单按人认时排除内部岗建的（byRole 是内部岗）；业务经理录的写哨兵 '#internal'，永远对不上客户的 key
  const INTERNAL = ['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'];
  // 2026-09-24 隔离返修（r95_hash）：哨兵是对象 { internal:true }，显式排除；客户 key 以 # 打头的不认
  if (key.charAt(0) === '#') return [];
  return guestOwnPlans(ps, me)
    .sort((a, b) => new Date(b.createTime || 0) - new Date(a.createTime || 0)).slice(0, 20)
    .map(p => ({ code: p.schemeCode || p.code || '', status: p.status, exported: p.exported === true,
      totalWeight: p.totalWeight, planDate: p.planDate || '', lockExpired: p.lockExpired === true,
      rows: (p.rows || []).map(r => ({ spec: r.spec, weight: r.weight, pieces: r.pieces })) }));
}

// 2026-09-24 AI 开放 ⑧：建龙厂库存（和 api actMillStock 读同一份 millstock/LATEST）
async function millStock() { const r = await db().collection('millstock').doc('LATEST').get().catch(() => null); return (r && r.data) || null; }
// 2026-09-24 AI 开放 ⑦：车辆趟次，口径照 api vehicleTrips（§120 / D9）：库管、运维、物采（只入库）、公司领导看全部单；
// 分公司领导只本单位的出库；业务经理只自己名下；客户只本公司计划下的单。客户存货趟次只给库管、运维和客户本公司——领导一律不给
function plateIn(s, k) { return String(s || '').toUpperCase().replace(/[\s·•\-_.]/g, '').indexOf(k) >= 0; }
async function vehicleTrips(me, k, a, b) {
  const role = me.role, unit = unitScope(me), out = [];
  const allScope = role === 'keeper' || role === 'admin' || role === 'purchase' || (role === 'boss' && !unit);
  const myPlanIds = role === 'guest' ? guestOwnPlans(await plans(), me).map(p => String(p._id)) : null;
  (await orders()).forEach(o => {
    const dt = String(o.date || ''); if (dt < a || dt > b) return;
    const its = (o.items || []).filter(it => plateIn(it.truck, k));
    if (!its.length && !plateIn(o.truck, k)) return;
    let see = allScope;
    if (role === 'boss' && unit) see = (o.mode === 'out' || o.mode === 'direct') && inUnit(me, o);
    if (role === 'purchase') see = o.mode === 'in';
    if (role === 'sales') see = ownSales(me, o);
    if (role === 'guest') see = !!o.planId && myPlanIds.indexOf(String(o.planId)) >= 0;
    if (!see) return;
    const rows = its.length ? its : (o.items || []);
    const t = String(o.ticketNo || '').trim();
    const st = ST12.of('order', o);
    out.push({ date: dt, dir: o.mode === 'in' ? 'in' : 'out', code: ((o.mode === 'out' || o.mode === 'direct') && /^SJTH-\d{6}-\d{3}$/.test(t)) ? t : String(o.code || ''),
      spec: rows.map(it => normSpec(it.spec)).filter((x, i, a) => a.indexOf(x) === i).join('、'), state: st ? st.label : '',
      w: Math.round(rows.reduce((x, it) => x + Number(it.weight || 0), 0) * 1000) / 1000 });
  });
  if (role === 'keeper' || role === 'admin' || role === 'guest') {
    const key = String(me._coKey || me.companyKey || ''), ids = (me._coIds && me._coIds.length) ? me._coIds : [me._openid];
    (await all('customer_stock_jobs', {})).forEach(j => {
      const dt = String(j.date || ''); if (dt < a || dt > b || !plateIn(j.truck, k)) return;
      if (role === 'guest' && !(j.companyKey ? (!!key && j.companyKey === key) : ids.indexOf(j.customerOpenid) >= 0)) return;
      const st = ST12.of('custstock', j);
      out.push({ date: dt, dir: j.direction === 'in' ? 'in' : 'out', code: String(j.code || ''), spec: (j.rows || []).map(r => normSpec(r.spec)).filter((x, i, a) => a.indexOf(x) === i).join('、'),
        state: st ? st.label : '', w: Math.round((j.rows || []).reduce((x, r) => x + Number(r.weight || 0), 0) * 1000) / 1000, custStock: true });
    });
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
}

// 2026-09-24 返修 30（审核 5e-30）：交接转走的单——同 api handedAway 一个口径（handover 里的原人是我、单子现在不归我名下），AI「我的计划」「我名下待办」都不再列
function handedAway(me, d) {
  if (!me || !d || !Array.isArray(d.handover) || !d.handover.length) return false;
  const ids = [me._openid, me.uid, me.oldOpenid].filter(Boolean).map(String);
  const mineNow = !!d.salesOpenid && ids.indexOf(String(d.salesOpenid)) >= 0;
  return d.handover.some(function (h) { return h && (h.fromIds || []).some(function (x) { return ids.indexOf(String(x)) >= 0; }); }) && !mineNow;
}
// 2026-09-25 审核 5f F10：休假代办——同 api awayOn / coverOwner 口径（被代办人休假期间内、代办人是我、只管在途计划）。
// 只回认单要的几样（单号、状态、吨数、日期、替谁办），不带价格、金额、操作记录（同 api coverPlanView 白名单）
async function coverPlans(me, today) {
  if (!isSales(me) || !me._openid) return [];
  const r = await db().collection('users').where({ 'away.cover': String(me._openid), status: 'active' }).limit(50).get().catch(() => ({ data: [] }));
  const owners = (r.data || []).filter(u => { const a = u && u.away; return !!(a && a.cover && a.from && a.to && today >= a.from && today <= a.to); });
  if (!owners.length) return [];
  const rows = await plans(['customer_submitted', 'pending', 'locked', 'approved']);
  const out = [];
  rows.forEach(p => {
    if (!p || (p.status === 'approved' && p.exported === true)) return;
    const u = owners.filter(x => [x._openid, x.oldOpenid].filter(Boolean).map(String).indexOf(String(p.salesOpenid || '')) >= 0)[0];
    if (u) out.push({ schemeCode: String(p.schemeCode || ''), status: String(p.status || ''), exported: p.exported === true, totalWeight: Number(p.totalWeight || 0), planDate: String(p.planDate || ''), coverFor: require('./custname.js').whoLabel(u.name, u.role, u.company, u.orgUnit) });   // 2026-09-25 5m D28：称呼「单位 · 姓名」
  });
  return out;
}
module.exports = { coverPlans, handedAway, ownSales, db, all, orders, scopedOrders, prices, plans, scopedPlans, config, fundLimitOf, guestStockFrom, guestQuotesFrom, guestPlansFrom, guestOwnPlans, normSpec, unitScope, millStock, vehicleTrips };   // unitScope：每日批量按单位裁（4.7）
