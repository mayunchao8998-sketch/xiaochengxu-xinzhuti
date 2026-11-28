// 2026-10-16 N02 库存每日自检：自营、寄存分池，核「期初 + 入 − 出 = 期末」，差异挂单号；只发给运维（任务中心卡＋差异页）。
// 期初＝前一天自检记下的期末（没有记录就按前一日截止重算）；入、出＝当天业务日的入库、出库单逐张相加；期末＝按当天截止的结存聚合（stockagg 同一份口径）。
// 三者来源独立：补录进旧日期的单（录入晚于上次自检、业务日在期初之前）不在「入、出」里却进了期末，就是差，差异单号列出这些单。
// 只读订单；只写自己的 inv_selfcheck（仅云函数读写）。不碰库存页、不改任何单据。
'use strict';
const { bjDay, addDays, ymdOk } = require('./bjday.js');
const { CONSIGN_UNITS } = require('./orgunits.js');

const COLL = 'inv_selfcheck';
const EPS = 0.0005;
// 问1004-92：三本账各一池，不合并；寄存按单位名分池（集采分公司、物资贸易总部），池名、差异单号都标明账本
const POOLS = [{ key: 'self', name: '自营池', book: '自营', owner: '' }].concat(CONSIGN_UNITS.map(function (u, i) { return { key: 'consign' + (i + 1), name: u + '池', book: u, owner: u }; }));
const CAND_MAX = 20;
const r3 = function (x) { return Number((Number(x) || 0).toFixed(3)); };
const tonsOf = function (o) { return (o.items || []).reduce(function (a, it) { return a + (Number(it && it.weight) || 0); }, 0); };
const ownerOf = function (o) { return String((o && o.stockOwner) || ''); };
const msOfT = function (t) { if (t instanceof Date) return t.getTime(); const n = Number(t); if (n > 0) return n; const p = Date.parse(t); return p > 0 ? p : 0; };

// 现有寄存单位名（订单上出现过的 stockOwner）
async function depositOwners(db, _) {
  const $ = _.aggregate;
  const r = await db.collection('orders').aggregate().match({ voided: _.neq(true), stockOwner: _.nin([null, '']) }).group({ _id: '$stockOwner' }).limit(200).end();
  return ((r && r.list) || []).map(function (x) { return String(x._id || ''); }).filter(Boolean).sort();
}
async function closeOf(db, _, SA, day, owners) {   // owners: [''] 自营；寄存＝各单位之和
  let t = 0;
  for (const ow of owners) {
    const list = await SA.stockBySpec(db, day, ow);
    list.forEach(function (x) { t += (Number(x.inW) || 0) - (Number(x.rawOutW !== undefined ? x.rawOutW : x.outW) || 0); });   // 2026-10-25 问139：期末按单据原始出库吨（盘螺 withLeft 改写过的 outW 不算），磅差另列 pound
  }
  return r3(t);
}
async function dayOrders(db, _, day) {
  const r = await db.collection('orders').where({ date: day, voided: _.neq(true), mode: _.in(['in', 'out']) }).limit(1000).get();
  return (r && r.data) || [];
}
async function sinceOrders(db, _, sinceMs) {
  const r = await db.collection('orders').where({ createTime: _.gte(new Date(sinceMs)), voided: _.neq(true), mode: _.in(['in', 'out']) }).limit(500).get();
  return (r && r.data) || [];
}

// 跑一天（day＝要核的北京业务日）；返回要存的记录，不写库
async function compute(db, _, SA, day, prev, nowMs) {
  const dOrders = await dayOrders(db, _, day);
  const since = prev && prev.createdAt ? Number(prev.createdAt) : 0;
  const late = since > 0 ? (await sinceOrders(db, _, since)).filter(function (o) { return String(o.date || '') && String(o.date) < day; }) : [];
  const pools = {};
  const refs = [];
  for (const P of POOLS) {
    const owners = [P.owner];
    const inP = function (o) { return ownerOf(o) === P.owner; };
    let inW = 0, outW = 0;
    dOrders.filter(inP).forEach(function (o) { if (o.mode === 'in') inW += tonsOf(o); else outW += tonsOf(o); });
    const prevPool = prev && prev.day === addDays(day, -1) && prev.pools && prev.pools[P.key];
    const open = prevPool && typeof prevPool.close === 'number' ? prevPool.close : await closeOf(db, _, SA, addDays(day, -1), owners);
    const close = await closeOf(db, _, SA, day, owners);
    const should = r3(open + inW - outW);
    const diff = r3(close - should);
    pools[P.key] = { name: P.name, book: P.book, open: r3(open), inW: r3(inW), outW: r3(outW), close: close, should: should, diff: diff, bad: Math.abs(diff) >= EPS };
    if (pools[P.key].bad) {
      // 差异单：当天业务日的单＋录入晚于上次自检却补进更早日期的单，按吨数大小排；带正负（入库＋、出库－）
      const seen = {};
      // 有「录入晚于上次自检、却补进更早日期」的单，它们就是最可能的原因，只列它们；没有才列当天业务日的全部单
      const lateP = late.filter(inP);
      (lateP.length ? lateP : dOrders.filter(inP)).forEach(function (o) {
        const id = String(o._id || o.code || ''); if (seen[id]) return; seen[id] = 1;
        const t = r3((o.mode === 'in' ? 1 : -1) * tonsOf(o));
        refs.push({ pool: P.key, book: P.book, code: String(o.code || o._id || ''), mode: o.mode, day: String(o.date || ''), tons: t });
      });
    }
  }
  refs.sort(function (a, b) { return Math.abs(b.tons) - Math.abs(a.tons) || (a.code < b.code ? -1 : 1); });
  const bad = POOLS.filter(function (P) { return pools[P.key].bad; });
  // 2026-10-25 问139：盘螺磅差（库房实出吨超出入库吨 1‰ 以上的部分）单列，结存已按 0 显示，差额不丢；带规格、吨、涉及出库单号
  const pound = [];
  for (const P of POOLS) {
    for (const ow of [P.owner]) {
      try { (await SA.coilPoundDiffs(db, ow)).forEach(function (x) { pound.push(Object.assign({ pool: P.key, book: P.book }, ow ? { owner: ow } : {}, x)); }); }
      catch (err) { console.error('[自检] 盘螺磅差没读上', err && err.message); }   // 磅差读不上不拖垮自检本身
    }
  }
  return { _id: day, day: day, pools: pools, refs: refs.slice(0, CAND_MAX), refN: refs.length, pound: pound, status: bad.length ? 'diff' : 'ok', createdAt: Number(nowMs) };
}

async function get(db, day) { try { const g = await db.collection(COLL).doc(day).get(); return (g && g.data) || null; } catch (e) { return null; } }

// 定时入口：北京 2 点以后、昨天还没有记录就跑一次（附着在每小时触发器上，不加新触发器）；已有记录不重跑
async function runDaily(db, _, SA, nowMs) {
  const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  const bjHour = new Date(now + 8 * 3600e3).getUTCHours();
  if (bjHour < 2) return { ran: false, why: 'early' };
  const day = addDays(bjDay(now), -1);
  if (!ymdOk(day)) return { ran: false, why: 'day' };
  if (await get(db, day)) return { ran: false, why: 'done', day: day };
  const prev = await get(db, addDays(day, -1));
  const rec = await compute(db, _, SA, day, prev, now);
  const body = Object.assign({}, rec); delete body._id;   // 问1301-02：doc(day).set 的数据里不许带 _id（线上 612 次「不能更新_id的值」、lastOkAt 一直是 0）
  await db.collection(COLL).doc(day).set({ data: body });
  return { ran: true, day: day, status: rec.status };
}

// 任务中心：最近三天里有差异的记录（新→旧）
async function diffRows(db, _, nowMs) {
  const from = addDays(bjDay(Number(nowMs) > 0 ? nowMs : Date.now()), -3);
  const r = await db.collection(COLL).where({ status: 'diff', day: _.gte(from) }).orderBy('day', 'desc').limit(3).get();
  return (r && r.data) || [];
}
async function detail(db, day) {
  if (!ymdOk(String(day || ''))) return null;
  return await get(db, String(day));
}

module.exports = { COLL, EPS, POOLS, compute, runDaily, diffRows, detail };
