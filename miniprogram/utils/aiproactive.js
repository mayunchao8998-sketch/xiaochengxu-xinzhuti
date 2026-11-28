// 问138：AI 主动介入，按岗位新增 6 个提醒条（A 物采未结算压天、B 物采缺指导价、C 库管提货超在库、D 业务经理出库未开票、E 贸易分公司领导先批哪张、F 公司领导预付不足）。
// 只做排版前的取数与闸：纯函数，不碰云端；数一律取页面已有的请求结果，取不到就不出条（console.error 留日志，不造假零）。
// 条的形状同 remind-strip：{ id, k, ai, tone, title, cells:[{l,n}], label, act }；tone：am 琥珀、rd 红调。
// 每人每天最多 3 条（CAP），22～7 点（北京时间）不出；同页多条按 A→F 取前几条，已出过的当天继续出，超限不出。
const { bjDayNo, dayOfNo, ymdOk } = require('./bjday.js');
const { priceOf, normSpec } = require('./price.js');
const { carsOfOrder } = require('./cars.js');

const CAP = 3;
const DAYS_A = 3;    // A：最早未结算入库距今 ≥ 3 天
const DAYS_D = 7;    // D：出库后超过 7 天未开销售发票
const MIN_E = 2;     // E：本单位待审批 ≥ 2 张
const HOUR = 3600000;

function bad(k, why) { try { console.error('[问138] ' + k + ' 条取数失败，不出条：' + why); } catch (e) {} return null; }
function th(n, d) { return Number(n || 0).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function f3(n) { return Number(n || 0).toFixed(3); }
function yuan(n) { return th(n, 2); }
function wan3(yuanN) { return th(Number(yuanN || 0) / 10000, 3); }
function mmdd(d) { return String(d || '').slice(5); }

// ---------- 闸 ----------
function bjHour(ms) { return new Date(ms + 8 * HOUR).getUTCHours(); }
function quiet(ms) { const h = bjHour(ms); return h >= 22 || h < 7; }

// 谁看哪一条。贸易分公司领导＝boss 且单位为「贸易分公司」；公司领导＝boss 且单位为「公司领导」或空；其他领导、客户一概没有；运维按公司领导档（10-29 用户令）。
function whoOf(me) {
  if (!me || typeof me !== 'object') return '';
  if (me.role === 'purchase' || me.role === 'keeper' || me.role === 'sales') return me.role;
  if (me.role === 'admin') return 'topBoss';   // 10-29 用户令：运维全部功能可用，按公司领导档
  if (me.role === 'boss') {
    const u = String(me.orgUnit || '');
    const OUx = require('./orgunits.js');   // 问522：不手写单位名，认 FULL_UNITS
    if (OUx.isFullUnit(u)) return !u || u === OUx.TOP_UNIT ? 'topBoss' : 'tradeBoss';
  }
  return '';
}

// 取当天已出过的编号（store：{get(key), set(key, val)}，缺省走 wx 本地存储，读写都包 try）
function defStore() {
  return {
    get: function (k) { try { return wx.getStorageSync(k); } catch (e) { return ''; } },
    set: function (k, v) { try { wx.setStorageSync(k, v); } catch (e) {} }
  };
}
// cands：已按 A→F 排好的条（可含 null）；返回过闸后的条
function claim(cands, ctx) {
  ctx = ctx || {};
  const now = ctx.now == null ? Date.now() : ctx.now;
  const list = (cands || []).filter(function (x) { return x && x.k; });
  if (!list.length || quiet(now)) return [];
  const st = ctx.store || defStore();
  const key = 'aip_' + dayOfNo(bjDayNo(now)) + '_' + String(ctx.uid || '');
  let seen = [];
  try { const v = st.get(key); if (Array.isArray(v)) seen = v.slice(); } catch (e) { seen = []; }
  const cap = ctx.cap == null ? CAP : ctx.cap;
  const out = [];
  let changed = false;
  list.forEach(function (c) {
    if (seen.indexOf(c.k) >= 0) { out.push(c); return; }
    if (seen.length >= cap) return;
    seen.push(c.k); changed = true; out.push(c);
  });
  if (changed) { try { st.set(key, seen); } catch (e) {} }
  return out;
}

// ---------- A、B：结算页（物采）。orders：qOrders({modeIn:['in','direct']})，prices：expandPrices 后的报价期 ----------
function unsettledLines(orders, prices) {
  const out = [];
  orders.forEach(function (o) {
    if (!o || o.voided === true || o.stockOwner) return;
    const d = String(o.date || '');
    (o.items || []).forEach(function (it) {
      const w = Number(it && it.weight || 0);
      if (!(w > 0) || (it && it.settled === true)) return;
      const spec = normSpec(it.spec);
      const pr = ymdOk(d) ? priceOf(prices, spec, d) : 0;
      out.push({ o: o, date: d, w: w, price: pr > 0 ? pr : 0 });
    });
  });
  return out;
}
function buildA(orders, prices, nowMs) {
  if (!Array.isArray(orders) || !Array.isArray(prices)) return bad('A', '入库单或指导价不是列表');
  const ls = unsettledLines(orders, prices).filter(function (x) { return ymdOk(x.date); });
  if (!ls.length) return null;
  const today = bjDayNo(nowMs);
  if (!isFinite(today)) return bad('A', '今天的日期认不出');
  let first = ls[0];
  ls.forEach(function (x) { if (x.date < first.date) first = x; });
  const days = today - bjDayNo(first.date);
  if (!(days >= DAYS_A)) return null;
  const seen = {}; let cars = 0, w = 0, est = 0;
  ls.forEach(function (x) {
    const id = x.o._id || x.o.code || x.o;
    if (!seen[id]) { seen[id] = 1; cars += carsOfOrder(x.o); }
    w += x.w; est += x.w * x.price;
  });
  return { id: 'aip-A', k: 'A', ai: true, tone: 'am', title: '未结算已压 ' + days + ' 天',
    cells: [{ l: '车数', n: String(cars) }, { l: '吨数', n: f3(w) }, { l: '预估（元）', n: yuan(est) }],
    label: '入库单 ' + String(first.o.code || first.o.ticketNo || '') + ' 起', act: '看明细' };
}
function buildB(orders, prices) {
  if (!Array.isArray(orders) || !Array.isArray(prices)) return bad('B', '入库单或指导价不是列表');
  const ls = unsettledLines(orders, prices).filter(function (x) { return !(x.price > 0); });
  if (!ls.length) return null;
  let w = 0, first = '';
  ls.forEach(function (x) { w += x.w; if (ymdOk(x.date) && (!first || x.date < first)) first = x.date; });
  if (!first) return bad('B', '缺价行的日期认不出');
  return { id: 'aip-B', k: 'B', ai: true, tone: 'rd', title: ls.length + ' 行缺指导价，金额按 0 计',
    cells: [{ l: '缺价行', n: String(ls.length) }, { l: '涉及吨数', n: f3(w) }, { l: '最早日期', n: mmdd(first) }],
    label: '指导价表', act: '去补价' };
}

// ---------- D：销售计划页（业务经理）。cards：qPlans({status:'approved'}) 的卡，服务端带 outDate／saleInvoiced／actualRows／wbDone ----------
function buildD(cards, nowMs) {
  if (!Array.isArray(cards)) return bad('D', '已批计划不是列表');
  const today = bjDayNo(nowMs);
  if (!isFinite(today)) return bad('D', '今天的日期认不出');
  const hit = [];
  cards.forEach(function (p) {
    if (!p || p.voided === true || p.stockOwner || p.saleInvoiced === true || p.wbDone !== true) return;
    const st = String(p.status || '');
    if (st === 'cancelled' || st === 'rejected') return;
    if (!ymdOk(String(p.outDate || ''))) return;
    const age = today - bjDayNo(p.outDate);
    if (!(age > DAYS_D)) return;
    const rows = Array.isArray(p.actualRows) && p.actualRows.length ? p.actualRows : null;
    const w = rows ? rows.reduce(function (s, r) { return s + Number(r && r.weight || 0); }, 0) : Number(p.totalWeight || 0);
    hit.push({ p: p, age: age, w: w, date: p.outDate });
  });
  if (!hit.length) return null;
  let top = hit[0], w = 0;
  hit.forEach(function (x) { w += x.w; if (x.age > top.age) top = x; });
  return { id: 'aip-D', k: 'D', ai: true, tone: 'am', title: '已出库未开票 ' + hit.length + ' 单',
    cells: [{ l: '单数', n: String(hit.length) }, { l: '吨数', n: f3(w) }, { l: '最久（天）', n: String(top.age) }],
    label: '出库单 ' + String(top.p.code || top.p.schemeCode || '') + ' 起', act: '去开票', ref: String(top.p._planId || top.p._id || '') };
}

// ---------- E、F：审批页（领导）。pend：待审批原始计划（能批的），带 st.enteredAt／createTime、rows、ppNum ----------
function msOfTime(t) { if (t == null || t === '') return NaN; const n = typeof t === 'number' ? t : Date.parse(t); return isFinite(n) ? n : NaN; }
function tonsOfPlan(p) { return (p.rows || []).reduce(function (s, r) { return s + Number(r && r.weight || 0); }, 0); }
function buildE(pend, nowMs) {
  if (!Array.isArray(pend)) return bad('E', '待审批计划不是列表');
  if (pend.length < MIN_E) return null;
  let oldest = null, w = 0;
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i];
    const t = msOfTime(p && p.st && p.st.enteredAt != null ? p.st.enteredAt : (p && p.createTime));
    if (!isFinite(t)) return bad('E', '待审批计划的进入时间认不出');
    w += tonsOfPlan(p);
    if (!oldest || t < oldest.t) oldest = { p: p, t: t };
  }
  const hours = Math.max(0, Math.floor((nowMs - oldest.t) / HOUR));
  return { id: 'aip-E', k: 'E', ai: true, tone: 'am', title: '先批哪张',
    cells: [{ l: '待批（张）', n: String(pend.length) }, { l: '最久等待（小时）', n: String(hours) }, { l: '合计（吨）', n: f3(w) }],
    label: '本单位待审批计划', act: '从最久的看', ref: String(oldest.p._id || '') };
}
// ppNum：[本单金额（分）, 可用预付（分）]，服务端只给公司领导与运维，这里再按岗位收一道
function buildF(pend) {
  if (!Array.isArray(pend)) return bad('F', '待审批计划不是列表');
  let top = null;
  pend.forEach(function (p) {
    const n = p && p.ppNum;
    if (!Array.isArray(n) || n.length !== 2 || !isFinite(n[0]) || !isFinite(n[1])) return;
    const gap = n[0] - n[1];
    if (gap > 0 && (!top || gap > top.gap)) top = { p: p, need: n[0], avail: n[1], gap: gap };
  });
  if (!top) return null;
  return { id: 'aip-F', k: 'F', ai: true, tone: 'rd', title: '预付不足，先款后货',
    cells: [{ l: '本单金额（万元）', n: wan3(top.need / 100) }, { l: '可用预付（万元）', n: wan3(top.avail / 100) }, { l: '差额（万元）', n: wan3(top.gap / 100) }],
    label: '客户预付台账', act: '看客户', ref: String(top.p._id || '') };
}

// ---------- C：提货页（库管）。plans：qPlans({status:'approved'})，服务端在明日（北京）已批的自营出库计划卡上挂 tmr:{short:[{spec,want,have,n}]}
// （对照今日结存：领导审批完才核减、未来单还没减、盘螺按吨）。有明日计划却没挂 tmr＝服务端没算出，不出条并留日志 ----------
function buildC(plans, nowMs) {
  if (!Array.isArray(plans)) return bad('C', '已批计划不是列表');
  const tmr = dayOfNo(bjDayNo(nowMs) + 1);
  const mine = plans.filter(function (p) { return p && String(p.planDate || '') === tmr && !p.stockOwner && p.mode !== 'direct' && !p.wbDone && !p.saleSettled; });
  if (!mine.length) return null;
  const withTmr = mine.filter(function (p) { return p.tmr && Array.isArray(p.tmr.short); });
  if (!withTmr.length) return bad('C', '服务端没给明日在库对照');
  let top = null;
  withTmr[0].tmr.short.forEach(function (x) {
    const want = Number(x && x.want), have = Number(x && x.have);
    if (!isFinite(want) || !isFinite(have)) return;
    const gap = want - Math.max(0, have);
    if (gap > 0.0005 && (!top || gap > top.gap)) top = { k: String(x.spec || ''), n: Number(x.n || 0), gap: gap, want: want, have: Math.max(0, have) };
  });
  if (!top) return null;
  const hit = withTmr.filter(function (p) { return (p.rows || []).some(function (r) { return r && String(r.spec || '') === top.k; }); })[0] || withTmr[0];
  return { id: 'aip-C', ref: String(hit.schemeCode || ''), k: 'C', ai: true, tone: 'rd', title: mmdd(tmr) + ' 提货超出在库',
    cells: [{ l: '计划（吨）', n: f3(top.want) }, { l: '在库（吨）', n: f3(top.have) }, { l: '缺口（吨）', n: f3(top.gap) }],
    label: top.k + ' 已批计划 ' + top.n + ' 张', act: '看计划' };
}

// 页面胶水：取到本人资料后，只留本岗该看的条，过 3 条/天、22～7 点闸，写进页面的 field。取不到资料就不出条
function present(page, field, wanted, mk) {
  let P;
  try { P = require('./user.js').fetchMe(); } catch (e) { return bad('glue', '取不到本人资料'); }
  Promise.resolve(P).then(function (me) {
    const who = whoOf(me);
    if (!who || wanted.indexOf(who) < 0) { page.setData({ [field]: [] }); return; }
    const items = claim(mk(me, who), { now: Date.now(), uid: me._openid || me.openid || me._id || who });
    page.setData({ [field]: items });
  }).catch(function (err) { bad('glue', (err && (err.errMsg || err.message)) || err); });
}

module.exports = { present, CAP, DAYS_A, DAYS_D, MIN_E, quiet, bjHour, whoOf, claim, buildA, buildB, buildC, buildD, buildE, buildF, f3, yuan, wan3 };
