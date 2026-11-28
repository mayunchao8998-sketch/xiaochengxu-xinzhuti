// 2026-10-16 G15～G20 盈利主动提醒 · 推送生产者（复用 aiTradeTick 的 remind kind）。
// 规则本身不在这里：一律用 runtime/remind_stock.js（正本 cloudfunctions/ai/remind_stock.js 的镜像，tools/build_aitrade_runtime.py 生成），问 AI 页和这里同一份。
// 这里只做三件事：按岗位把规则结果挑成「谁收哪几条」（plan，纯函数）、每人每天最多 3 条、入队（notify.enqueueRemind）。
// 谁收：公司级领导／运维＝G15 G16(批次) G17 G19 G20；分公司／科室领导＝只本单位在库池的 G16 库龄档；采购＝G19 G20（无毛利）；业务经理＝本人待审计划的 G18。其余岗位不收。
// 免打扰（22～7）、每人每天 3 条（与任务通知合计）、静音由 notify.processOne 在真正发之前再核一次，这里入队不等于发。
'use strict';
const R = require('./runtime/remind_stock.js');
const PRICE = require('./runtime/price.js');
const { bjDay, bjDayNo } = require('./runtime/bjday.js');
const recipients = require('./recipients');
const ORDERSCAN = require('./order_scan');
const OU = require('./runtime/orgunits.js');

const MAX_PER_DAY = 3;
const num = v => (Number.isFinite(v) ? v : 0);
// 一条结果的「大小」，只用来在一人超过 3 条时排先后（钱多的先推；没有金额的 G17 按没出货天数）
const MAG = { G15: x => Math.abs(num(x.totalFen)), G16: x => num(x.excessFen), G17: x => num(x.idleDays), G18: x => num(x.lessFen), G19: x => num(x.overpayFen), G30: x => num(x.magFen), G20: x => (Number.isFinite(x.missFen) ? x.missFen : num(x.restockMilli)) };
const keyOf = x => [x.id, x.spec || '', x.id === 'G16' ? (x.code || (x.grid && x.grid[0] && x.grid[0].v) || '') : x.id === 'G19' ? (x.code || '') : x.id === 'G18' ? (x.planId || '') : x.id === 'G30' ? (String(x.book || '') + '#' + (x.code || '')) : ''].join('|');   // 问774：G30 按账本分，集采、山晋、本部同批号也不撞
// 内容指纹（审核裁定 c）：同一个人、同一天、同样内容只推一次——不论来自 G15～G20 规则还是 G10～G14 的 api 扫描，也不论 key 写法；
// 取 提醒编号＋规格＋标题＋各数格的值，不含出处文字与按钮
const cellsOf = x => (Array.isArray(x.grid) ? x.grid.map(c => c && c.v) : Array.isArray(x.cells) ? x.cells.map(c => c && (c.v !== undefined ? c.v : c.n)) : []);
const contentOf = x => [String(x.id || '').toUpperCase(), x.spec || '', x.title || '', cellsOf(x).join(',')].concat(x.book !== undefined ? [x.book] : []).join('|');   // 问774：只有带账本的条（G30）才并入账本名，其余条的指纹不变
const ownSales = (u, p) => {
  const ids = [u._openid, u.oldOpenid].concat(Array.isArray(u.retiredOpenids) ? u.retiredOpenids : []).filter(Boolean).map(String), oid = String(p && p.salesOpenid || '');
  return !!oid && ids.indexOf(oid) >= 0;
};
const unitOf = u => (u.role === 'boss' && recipients.unitBoss(u) ? String(u.orgUnit || '') : null);

// 问774 G30 四档提醒：三家（山晋／集采／本部）各自一本账，各推各本账。每本账按自己的单子单独算在库层（寄存账先去掉货主标记再走同一套先进先出），不跨账。
const G30_BOOKS = [{ label: '山晋', owner: '' }, { label: '集采', owner: '集采分公司' }, { label: '本部', owner: '物资贸易总部' }];
function g30Books(allOrders, prices, asOf, todayNo, cfg) {
  const out = {};
  G30_BOOKS.forEach(b => { out[b.label] = []; });
  if (cfg && cfg.off && cfg.off.g30 === true) return out;   // 开关：CONFIG.remind.off.g30 为 true 整条停推（别的条不受影响）
  G30_BOOKS.forEach(b => {
    try {
      const os = (allOrders || []).filter(o => o && String(o.stockOwner || '') === b.owner);   // 问1203：本账按 stockOwner === book 取，book 显式传下去，不再抹货主
      const live = R.liveSpecsBook(os, prices, asOf, b.owner);
      if (!live) { out[b.label] = []; return; }
      out[b.label] = R.g30({ todayNo: todayNo, specs: live, freightFen: R.G30_FREIGHT_FEN, freightAssumed: true }, cfg).map(x => Object.assign(x, { book: b.label }));   // 无计划按 93 元/吨（freightAssumed 照留）；出库日取今天
    } catch (e) { out[b.label] = []; }
  });
  return out;
}
// 谁收哪几本账：运维、公司领导（含贸易分公司领导，FULL_UNITS）收三本；集采、本部各自的领导只收本单位那本；业务经理只收本人所在单位那本；
// 其余分公司／科室领导、采购、客户、库管一概不收
function g30For(u, role, books) {
  if (role === 'admin') return [].concat(books['山晋'], books['集采'], books['本部']);
  if (role === 'boss') {
    // 2026-11-12 问1004 E：三本账只给公司领导单位和 bookAll 名单认定的领导（同 api bookCanOf）；没填单位的老领导与 order_scan 同口径不收
    // 2026-11-13 问1025：贸易分公司领导（无 bookAll）收自营＋本部两份（分开、不合计），集采不给；业务经理不收公司级 G30（只给领导）
    if (!recipients.unitBoss(u)) return (String(u.orgUnit || '') === OU.TOP_UNIT || u.bookAll === true) ? [].concat(books['山晋'], books['集采'], books['本部']) : (String(u.orgUnit || '') === '' ? [] : [].concat(books['山晋'], books['本部']));
    const b = G30_BOOKS.filter(x => x.owner && x.owner === String(u.orgUnit || ''))[0];
    return b ? books[b.label] : [];
  }
  // 问1025：业务经理不收公司级 G30——贸易分公司（自营）的业务经理原来收自营那本，收回；集采、本部自家的业务经理仍收本单位那本（问774，各看本账）
  if (role === 'sales') {
    const b = G30_BOOKS.filter(x => x.owner && x.owner === String(u.orgUnit || ''))[0];
    return b ? books[b.label] : [];
  }
  return [];
}
const topBy = (list, n) => list.map(x => ({ x: x, mag: (MAG[x.id] || (() => 0))(x) })).sort((a, b) => b.mag - a.mag || (keyOf(a.x) < keyOf(b.x) ? -1 : 1)).slice(0, n);

// 业务经理 G18（本人待审计划里报价低于当前挂牌最多的一张）：plansList 由调用方按账给（山晋＝自营计划，集采／本部＝本账计划），算法不分账
function salesG18(u, plansList, prices, asOf, cfg) {
  const list = [];
  (plansList || []).forEach(p => {
    if (!p || p.status !== 'pending' || p.voided === true || !ownSales(u, p)) return;
    let best = null;
    (Array.isArray(p.rows) ? p.rows : []).forEach(r => {
      const q = Number(r.quotePrice), w = Number(r.weight), g = PRICE.priceOf(prices, r.spec, asOf);
      if (!(q > 0) || !(w > 0) || !(g > 0)) return;
      const x = R.g18({ quote: { spec: r.spec, quoteFen: Math.round(q * 100), milli: Math.round(w * 1000) }, markNowFen: Math.round(g * 100) }, cfg);
      if (x && (!best || x.lessFen > best.lessFen)) best = Object.assign(x, { planId: String(p._id || p.schemeCode || '') });
    });
    if (best) list.push(best);
  });
  return list;
}
// C01 寄存货待审计划（只记数量，不带任何单价／金额）：每个货主单位两格（张数、吨数），本单位领导只有自己那一家，公司领导各家分开
function c01(u, consignPlans) {
  const rows = ORDERSCAN.consignPending(consignPlans, u);
  if (!rows.length) return null;
  const grid = [];
  rows.forEach(r => { grid.push({ l: r.unit + ' 待审计划（张）', v: String(r.count) }); grid.push({ l: r.unit + ' 待审吨数（吨）', v: (r.milli / 1000).toFixed(3) }); });
  return { id: 'C01', spec: '', title: '寄存货待审批计划', grid: grid };
}
// d：{ orders, plans, prices, users, remindRaw }；返回 [{ userId, role, key, mag, id }]，每人已按大小截到 3 条
function plan(d, now) {
  const cfg = R.cfgFrom(d.remindRaw), asOf = bjDay(now), todayNo = bjDayNo(now), allOrders = d.orders || [], orders = allOrders.filter(o => !(o && o.stockOwner)), prices = d.prices || [];   // G30 用全部订单（三家各一本账），其余仍只看自营
  const plans = (d.plans || []).filter(p => !(p && p.stockOwner));   // 寄存货计划不进智能体的自营提醒（公司级与业务经理 G18 都不带）
  const consignPlans = (d.plans || []).filter(p => p && p.stockOwner && OU.isConsignUnit(p.stockOwner));   // 2026-10-30 用户令（问200-10）：寄存计划另走 C01 吨数提醒，不进自营口径
  const co = R.companyInput(orders, plans, prices, asOf, todayNo);
  const boss = R.build(co, 'boss', cfg), purchase = R.build(co, 'purchase', cfg);
  const slow = (boss.slow || []);
  const g30b = g30Books(allOrders, prices, asOf, todayNo, cfg);   // 问774：四档提醒，每本账独立算
  const bookMemo = {};
  const bookInput = bk => bookMemo[bk] || (bookMemo[bk] = (() => {   // 本账输入：订单、计划只取 stockOwner === 本账，库存层与询价事实也只算本账（companyInput 的 book 参数）
    const os = allOrders.filter(o => o && String(o.stockOwner || '') === bk), ps = (d.plans || []).filter(p => p && String(p.stockOwner || '') === bk);
    const bco = R.companyInput(os, ps, prices, asOf, todayNo, bk);
    return { plans: ps, boss: R.build(bco, 'boss', cfg), purchase: R.build(bco, 'purchase', cfg) };
  })());
  const out = [];
  (d.users || []).forEach(u => {
    if (!u || typeof u._id !== 'string') return;
    const role = recipients.roleOf(u);
    if (['boss', 'admin', 'purchase', 'sales'].indexOf(role) < 0 || !recipients.valid(u, role, 'remind', true)) return;
    let list = [];
    // 2026-10-30 审核按问199／200 口径定：集采分公司、物资贸易总部的人没有自营账，不收任何自营提醒（G10～G29）；只有本单位领导收本单位寄存 C01
    // 问1297-12（用户原话：山晋的资金、金额规则全部适用于三家，入库、仓储成本的规则）：集采、本部的人按本单位那本账收 G15～G20（规则同一份，数据只取本账，不串山晋、不串另一家）；
    //   G10～G14 订单侧在 order_scan（按本账扫，G14 结算吨位差只属山晋不开）；分类与理由见 docs/设计/问1297-12-提醒规则开放分类.md
    if (recipients.selfBookOff(u)) {
      const bk = String(u.orgUnit || ''), c1 = c01(u, consignPlans), bd = bookInput(bk);
      let own = [];
      if (role === 'boss') own = bd.boss.items.filter(x => x.id !== 'G18').concat(bd.boss.slow || []);
      else if (role === 'purchase') own = bd.purchase.items;
      else if (role === 'sales') own = salesG18(u, bd.plans, prices, asOf, cfg);
      own = own.concat(g30For(u, role, g30b));   // 问774：集采、本部各推各本账的 G30
      if (c1) out.push({ userId: u._id, role: role, key: keyOf(c1), mag: Number.MAX_SAFE_INTEGER, id: c1.id, content: contentOf(c1) });
      topBy(own, MAX_PER_DAY - (c1 ? 1 : 0)).forEach(e => out.push({ userId: u._id, role: role, key: keyOf(e.x), mag: e.mag, id: e.x.id, content: contentOf(e.x) }));
      return;
    }
    const unit = unitOf(u);
    if (unit !== null) {   // 分公司／科室领导：只算本单位在库池，单位空串也不放宽（空串＝没有池）
      // 月初头 7 天只看到上月末（同站内 remindFor／assistant.monthCut／tools2.ucMonthAsOf）：先截日期再按单位筛
      const t1 = /^\d{4}-\d{2}-\d{2}$/.test(asOf) && Number(asOf.slice(8, 10)) <= 7 ? new Date(Date.parse(asOf.slice(0, 8) + '01T00:00:00Z') - 86400e3).toISOString().slice(0, 10) : asOf;
      const cut = t1 === asOf ? orders : orders.filter(o => String((o && o.date) || '') <= t1);
      let live = null; try { live = R.liveSpecs(R.unitOrders(cut, unit), prices, asOf); } catch (e) { live = null; }
      if (live) list = R.build({ todayNo: todayNo, specs: live }, 'unit', cfg).items;
    } else if (role === 'boss' || role === 'admin') list = boss.items.filter(x => x.id !== 'G18').concat(slow, g30For(u, role, g30b));
    else if (role === 'purchase') list = purchase.items;
    else if (role === 'sales') {
      list = salesG18(u, plans, prices, asOf, cfg);
      list = list.concat(g30For(u, role, g30b));   // 问774：业务经理也收，只收本人所在单位那本账
    }
    const c2 = role === 'boss' ? c01(u, consignPlans) : null;   // 公司领导：寄存各单位分开列在同一条里
    if (c2) out.push({ userId: u._id, role: role, key: keyOf(c2), mag: Number.MAX_SAFE_INTEGER, id: c2.id, content: contentOf(c2) });
    list.map(x => ({ x: x, mag: (MAG[x.id] || (() => 0))(x) })).sort((a, b) => b.mag - a.mag || (keyOf(a.x) < keyOf(b.x) ? -1 : 1)).slice(0, MAX_PER_DAY).slice(0, c2 ? MAX_PER_DAY - 1 : Infinity)
      .forEach(e => out.push({ userId: u._id, role: role, key: keyOf(e.x), mag: e.mag, id: e.x.id, content: contentOf(e.x) }));
  });
  return out;
}

// 今天已经给这个人入过队的提醒数（任何 key），用来让多次 tick 合起来也不超过每人每天 3 条；同时收内容指纹，已入过的同内容不再入
async function todayCounts(store, now) {
  const O = store.trade('ai_trade_outbox'), day = bjDay(now), by = {}, seen = {};
  // 只读今天的提醒行并翻页读完（原先不带日期、只取前 1000 条，历史行多了今天的读不到，每人每天 3 条与去重就失效）；读不完当读失败抛出，produce 本轮不入队
  const got = await store.readAllPages(O, { remind: true, createdAt: store.db.command.gte(store.dayStartIso(day)) }, 50);
  if (got.more) throw new Error('TODAY_COUNTS_INCOMPLETE');
  const rows = got.rows;
  rows.forEach(o => {
    if (!(o && o.userId && bjDay(Date.parse(o.createdAt)) === day)) return;
    (by[o.userId] || (by[o.userId] = {}))[o.remindKey] = true;
    if (o.remindContent) (seen[o.userId] || (seen[o.userId] = {}))[o.remindContent] = true;
  });
  return { by: by, seen: seen };
}

// G10～G14（订单侧：利润过低／卖低了／价差／运费吃利润／磅差）由 api 的 scanRemind(me, win) 算（它要读订单、计划、配置，规则只在 api 里一份）。
// 现在由 aitrade 自己算（order_scan.js，runtime 里 remind_order／planpl／permtable 的副本）；deps.scanApi(user, { now }) 只留给测试注入替身，不注入就用本地的；
// 某人那次抛错＝那人 G10～G14 这一轮暂缺（记 apiScanFail 数），不影响别人、不影响 G15～G20。
async function apiItems(users, scanApi, now) {
  const out = [], res = { apiScan: scanApi ? 'ok' : 'unbound', apiScanFail: 0 };
  if (typeof scanApi !== 'function') return { items: out, res: res };
  for (const u of users || []) {
    if (!u || typeof u._id !== 'string') continue;
    const role = recipients.roleOf(u);
    if (['boss', 'admin'].indexOf(role) < 0 || !recipients.valid(u, role, 'remind', true)) continue;
    let r = null; try { r = await scanApi(u, { now: now }); } catch (e) { res.apiScanFail++; continue; }
    if (!r || r.denied || !Array.isArray(r.items)) { if (!r || !r.denied) res.apiScanFail++; continue; }
    r.items.forEach(x => { if (x && x.key) out.push({ userId: u._id, role: role, key: 'api|' + String(x.key), mag: Number.isFinite(x.mag) ? x.mag : 0, id: String(x.id || '').toUpperCase(), content: contentOf(x) }); });
  }
  return { items: out, res: res };
}

// 读源→plan→每人补足到当天 3 条以内→入队。读不完整就如实报错码，不入队、不当没有。
async function produce(deps) {
  const store = require('./store'), source = require('./source'), notify = require('./notify');
  const cap = (deps.cfg && deps.cfg.sourceMaxRows) || 20000, now = deps.now || Date.now();
  const got = {};
  for (const s of ['orders', 'plans', 'prices']) {
    got[s] = await source.readAll(s, {}, { maxRows: cap, keepConsign: true });
    if (!got[s].complete) return { code: 'SOURCE_' + s.toUpperCase() + '_' + String(got[s].code || 'INCOMPLETE') };
  }
  const users = await deps.users();
  let cfgDoc = null; try { cfgDoc = await store.biz.findOne('aiconfig', { _id: 'CONFIG' }); } catch (e) { cfgDoc = null; }   // 读不到当没配（用默认门槛），与问 AI 的 remindCfg 同
  const gb = plan({ orders: got.orders.rows, plans: got.plans.rows, prices: got.prices.rows, users: users, remindRaw: cfgDoc && cfgDoc.remind }, now);
  // G10～G14：不再等 api 回调。没注入 scanApi 就用本地 order_scan（读到的订单／计划／价目 + 同一份门槛），按推送对象的身份与单位逐人过滤；注入的只给测试替身
  const scanApi = typeof deps.scanApi === 'function' ? deps.scanApi : ORDERSCAN.bind({ orders: got.orders.rows, plans: got.plans.rows, prices: got.prices.rows, remindRaw: cfgDoc && cfgDoc.remind });
  const ap = await apiItems(users, scanApi, now);
  // G22～G29（gc 趋势提醒）：deps.trend＝aitrade/remind.js；候选读失败当这一轮暂缺（记 trendFail），不拖 G15～G20 与 G10～G14
  let trendFail = 0;
  if (deps.trend && typeof deps.trend.collect === 'function') {
    try { ap.items = ap.items.concat((await deps.trend.collect(deps.cfg, { now: now })).items || []); } catch (e) { trendFail = 1; }
  }
  // 合并：同人同内容只留一条（先到先得，G15～G20 在前），再按大小排、每人截 3 条
  const byUser = {};
  gb.concat(ap.items).forEach(it => { (byUser[it.userId] || (byUser[it.userId] = [])).push(it); });
  const items = [];
  Object.keys(byUser).forEach(uid => {
    const seenC = {};
    byUser[uid].filter(it => (seenC[it.content] ? false : (seenC[it.content] = true))).sort((a, b) => b.mag - a.mag).slice(0, MAX_PER_DAY).forEach(it => items.push(it));
  });
  const cnt = await todayCounts(store, now), had = cnt.by, fresh = [], per = {};
  items.forEach(it => {
    const h = had[it.userId] || {};
    if (h[it.key]) { fresh.push(it); return; }   // 同 key 当天已入过：交给 enqueueRemind 判 exists，不占新名额
    if (cnt.seen[it.userId] && cnt.seen[it.userId][it.content]) return;   // 同内容当天已推过（key 写法不同也算）：不再入
    per[it.userId] = (per[it.userId] || 0);
    if (Object.keys(h).length + per[it.userId] >= MAX_PER_DAY) return;
    per[it.userId]++; fresh.push(it);
  });
  const res = await notify.enqueueRemind(fresh, deps.cfg, { appid: deps.appid, now: now });
  return Object.assign({ planned: items.length, queued: res.filter(r => r.state !== 'exists').length, exists: res.filter(r => r.state === 'exists').length }, ap.res, { trendFail: trendFail });
}
module.exports = { contentOf: contentOf, plan: plan, produce: produce, keyOf: keyOf, MAX_PER_DAY: MAX_PER_DAY, todayCounts: todayCounts };
