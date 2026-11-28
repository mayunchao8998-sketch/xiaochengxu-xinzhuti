// -*- coding: utf-8 -*-
// 问451 应收：纯计算（余额、冲账、账龄、对账单）。不碰数据库、不碰人，api 与 export 两个云函数各存一份逐字相同的拷贝（d5680 查镜像）。
// 余额、账龄一律由 ar_entries 现算，不存余额字段，避免两处数对不上。金额一律用「分」整数。
// 2026-11-03 问501／问526：集采按计划快照的付款条件算到期日和利息；利息现算不落库，单列「应收利息（元）」，不进货款应收、不进看板毛利
const AR_UNITS = require('./orgunits.js').CONSIGN_UNITS.slice();   // 问1004-35：单位名走 CONSIGN_UNITS，不手写
const TERM_DEFAULT = 30;   // 本部账期缺省 30 天，按客户可改（ar_terms）
const BUCKETS = ['未逾期', '逾期1～30天', '逾期31～60天', '逾期60天以上'];
const PAY_TERMS = ['cash', 'credit'];
const START_BY = ['ship', 'invoice', 'month'];
const RATE_UNITS = ['day', 'year'];

function ymd(d) { const x = d instanceof Date ? d : new Date(d); const b = new Date(x.getTime() + 8 * 3600 * 1000); return b.toISOString().slice(0, 10); }
function addDays(s, n) { const t = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + Number(n || 0)); return t.toISOString().slice(0, 10); }
function daysBetween(a, b) { return Math.round((Date.parse(String(b).slice(0, 10) + 'T00:00:00Z') - Date.parse(String(a).slice(0, 10) + 'T00:00:00Z')) / 86400000); }
function monthEnd(s) { const t = new Date(String(s).slice(0, 7) + '-01T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + 1); t.setUTCDate(0); return t.toISOString().slice(0, 10); }
function fen(yuan) { return Math.round(Number(yuan || 0) * 100 + (Number(yuan || 0) >= 0 ? 1e-7 : -1e-7)); }
function yuan(f) { return Math.round(Number(f || 0)) / 100; }
// at 落库是 Date（也可能是 ISO 串）：排序一律用 ISO 串，别用 String(Date)（以星期名开头，排不出时间序）
function atKey(x) { const v = x && x.at; return v instanceof Date ? v.toISOString() : String(v || ''); }
function bucketOf(overdueDays) { return overdueDays <= 0 ? 0 : overdueDays <= 30 ? 1 : overdueDays <= 60 ? 2 : 3; }
// 客户 key：去掉看不见的字符、全半角归一，名字原文另存给人看（问502：同名不同写法并成一户，不靠肉眼）
function ckNorm(s) { return String(s == null ? '' : s).normalize('NFKC').replace(/[\p{Cf}\p{Mn}\p{Me}\p{Cc}\p{Co}ﾠㅤᅟᅠ⠀͏᠎]/gu, '').replace(/\s+/g, ''); }
function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(String(s) + 'T00:00:00Z')); }

// 赊销条件校验：天数 1～365；起算 出库日／开票日／月结；利率单位 日息‰／年化%；利率 0＝免息；逾期利率缺省＝利率
// 返回 { ok, terms | msg }
function checkTerms(t) {
  if (!t || typeof t !== 'object') return { ok: false, msg: '赊销须填付款条件' };
  const days = Number(t.days), rate = Number(t.rate), ou = t.overdueRate == null || t.overdueRate === '' ? rate : Number(t.overdueRate);
  if (!Number.isInteger(days) || days < 1 || days > 365) return { ok: false, msg: '账期天数须为 1～365 的整数' };
  if (START_BY.indexOf(t.startBy) < 0) return { ok: false, msg: '请选起算：出库日、开票日或月结' };
  if (RATE_UNITS.indexOf(t.rateUnit) < 0) return { ok: false, msg: '请选利率单位：日息‰或年化%' };
  const max = t.rateUnit === 'day' ? 10 : 36;   // 日息上限 10‰、年化上限 36%
  if (!(isFinite(rate) && rate >= 0 && rate <= max)) return { ok: false, msg: '利率须在 0～' + max + (t.rateUnit === 'day' ? '‰' : '%') + ' 之间' };
  if (rate === 0 && (t.overdueRate == null || t.overdueRate === '' || !(Number(t.overdueRate) > 0))) return { ok: false, msg: '免息只免账期内的利息，须自己填大于 0 的逾期利率' };   // 问529：免息≠不计逾期息，逾期利率不得缺省成 0；问499 复查1：账期内利率为 0（开不开免息都算）时逾期利率也不许显式填 0
  if (!(isFinite(ou) && ou >= 0 && ou <= max)) return { ok: false, msg: '逾期利率须在 0～' + max + (t.rateUnit === 'day' ? '‰' : '%') + ' 之间' };
  const r4 = function (x) { return Math.round(x * 10000) / 10000; };
  return { ok: true, terms: { days: days, startBy: t.startBy, rateUnit: t.rateUnit, rate: r4(rate), overdueRate: r4(ou) } };
}
function sameTerms(a, b) { return !!a && !!b && a.days === b.days && a.startBy === b.startBy && a.rateUnit === b.rateUnit && Number(a.rate) === Number(b.rate) && Number(a.overdueRate) === Number(b.overdueRate); }
function dailyRate(rate, unit) { const r = Number(rate) || 0; return unit === 'day' ? r / 1000 : r / 100 / 365; }
// 问529：免息只免账期内利息，摘要一律写「免息，逾期日息 X‰」「免息，逾期年化 X%」（后端唯一出口，前端 arpay.termsText 同文案）
function freeText(t) { if (t.overdueRate == null || t.overdueRate === '') return '免息'; return '免息，逾期' + (t.rateUnit === 'year' ? '年化 ' + t.overdueRate + '%' : '日息 ' + t.overdueRate + '‰'); }
function termsText(payTerm, t) {
  if (payTerm === 'cash') return '预付';   // 问597：显示用「预付」「赊销」（原问499 E2 的「现金」），枚举值 cash／credit 不变
  if (payTerm !== 'credit' || !t) return '';
  const sb = t.startBy === 'invoice' ? '开票日' : t.startBy === 'month' ? '月结' : '出库日';
  const u = t.rateUnit === 'day' ? '‰/日' : '%/年';
  return '赊销 ' + t.days + ' 天 ' + sb + '起算 ' + (Number(t.rate) === 0 ? freeText(t) : t.rate + u) + (Number(t.rate) !== 0 && Number(t.overdueRate) !== Number(t.rate) ? ' 逾期' + t.overdueRate + u : '');
}

// 一批流水 → 逐项按日推演（出库项先按 outKey 把 ship 与自动 adjust 并成一项；净额为负的当贷方）
// 回款冲账：先本后息——先冲指定项本金，再按到期日从早到晚冲本金（资金扣款项最先），本金冲完再按同序冲利息，余下记预收。
// opts.invDates：{ 出库单号: 开票日 }，开票日起算的项没开票前不计息、到期日显示「待开票」
function ledger(entries, today, opts) {
  const inv = (opts && opts.invDates) || {};
  const items = new Map(), credits = [];
  const sorted = (entries || []).slice().sort((a, b) => atKey(a).localeCompare(atKey(b)) || String(a._id).localeCompare(String(b._id)));
  sorted.forEach(function (e) {
    const amt = Number(e.amountFen) || 0;
    if (e.kind === 'pay') { credits.push({ id: e._id, date: String(e.payDate || ymd(e.at)).slice(0, 10), at: atKey(e), amt: -amt, allocTo: Array.isArray(e.allocTo) ? e.allocTo : [] }); return; }
    const key = e.outKey || ('m:' + e._id);   // 手工调整没有出库来源，自成一项
    let it = items.get(key);
    if (!it) { it = { key: key, shipId: '', kind: e.kind === 'fund' ? 'fund' : 'ship', customerKey: e.customerKey, outCode: e.outCode || '', spec: e.spec || '', planId: e.planId || '', planCode: e.planCode || '', payTerm: e.payTerm || '', terms: null, date: String(e.shipDate || ymd(e.at)).slice(0, 10), dueDate: String(e.dueDate || '').slice(0, 10), invoiceDate: '', amt: 0, left: 0, intAcc: 0, intPaid: 0, interestFen: 0, pending: false }; items.set(key, it); }
    if (e.kind === 'ship') it.shipId = e._id;
    if (!it.terms && e.terms && typeof e.terms === 'object') it.terms = e.terms;
    if (!it.payTerm && e.payTerm) it.payTerm = e.payTerm;
    if (!it.planCode && e.planCode) it.planCode = e.planCode;
    if (!it.dueDate && e.dueDate) it.dueDate = String(e.dueDate).slice(0, 10);
    it.amt += amt;
  });
  const list = Array.from(items.values());
  list.forEach(function (it) {
    it.start = '';
    if (it.kind === 'fund' || !it.terms) return;
    const t = it.terms;
    if (t.startBy === 'invoice') {
      const d = String(inv[it.outCode] || '').slice(0, 10);
      if (!isDate(d)) { it.pending = true; it.dueDate = ''; return; }
      it.invoiceDate = d; it.start = d;
    } else it.start = t.startBy === 'month' ? monthEnd(it.date) : it.date;
    it.dueDate = addDays(it.start, t.days);
    it.r1 = dailyRate(t.rate, t.rateUnit); it.r2 = dailyRate(t.overdueRate == null ? t.rate : t.overdueRate, t.rateUnit);
  });
  // 时间线：同日先记出库、后记回款
  const ev = [];
  list.forEach(function (it) { if (it.amt > 0) ev.push({ date: it.date, o: 0, at: '', id: it.key, it: it }); else if (it.amt < 0) ev.push({ date: it.date, o: 1, at: '', id: it.key, c: { id: it.key, amt: -it.amt, allocTo: [] } }); });
  credits.forEach(function (c) { ev.push({ date: c.date, o: 1, at: c.at, id: String(c.id), c: c }); });
  ev.sort(function (a, b) { return a.date.localeCompare(b.date) || a.o - b.o || a.at.localeCompare(b.at) || a.id.localeCompare(b.id); });
  const pos = [];
  let pool = 0, clock = '';
  const order = function () { return pos.slice().sort(function (a, b) { return (a.kind === 'fund' ? 0 : 1) - (b.kind === 'fund' ? 0 : 1) || String(a.dueDate).localeCompare(String(b.dueDate)) || String(a.date).localeCompare(String(b.date)) || String(a.key).localeCompare(String(b.key)); }); };
  const accrue = function (to) {
    if (!to) return;
    pos.forEach(function (it) {
      if (!it.start || it.left <= 0 || !(it.r1 || it.r2)) return;
      const from = clock > it.start ? clock : it.start;
      if (from >= to) return;
      const mid = it.dueDate < from ? from : it.dueDate > to ? to : it.dueDate;
      it.intAcc += it.left * (daysBetween(from, mid) * it.r1 + daysBetween(mid, to) * it.r2);
    });
    if (to > clock) clock = to;
  };
  const intLeft = function (it) { return Math.max(0, Math.round(it.intAcc) - it.intPaid); };
  const take = function (it, c) { const t = Math.min(it.left, c.amt); if (t > 0) { it.left -= t; c.amt -= t; } };
  const settle = function (c) {
    c.allocTo.forEach(function (sid) { const it = pos.find(function (x) { return x.shipId === sid || x.key === sid; }); if (it && c.amt > 0) take(it, c); });
    const od = order();
    od.forEach(function (it) { if (c.amt > 0 && it.left > 0) take(it, c); });
    od.forEach(function (it) { const l = intLeft(it); if (c.amt > 0 && l > 0) { const t = Math.min(l, c.amt); it.intPaid += t; c.amt -= t; } });
    pool += c.amt; c.amt = 0;
  };
  ev.forEach(function (x) {
    accrue(x.date);
    if (x.it) { x.it.left = x.it.amt; pos.push(x.it); if (pool > 0) { const c = { amt: pool, allocTo: [] }; pool = 0; settle(c); } return; }
    settle({ amt: x.c.amt, allocTo: x.c.allocTo });
  });
  if (today) accrue(String(today).slice(0, 10) > clock ? String(today).slice(0, 10) : clock);
  list.forEach(function (it) { it.interestFen = intLeft(it); });
  const interest = list.reduce(function (a, it) { return a + it.interestFen; }, 0);
  return { open: pos.filter(function (it) { return it.left > 0; }), unapplied: pool, all: list, interestFen: interest };
}
function openItems(entries, today, opts) { return ledger(entries, today, opts); }

// 一个客户的欠款：货款余额、逾期额、四段账龄、最早逾期天数；利息单列
function customerState(entries, today, opts) {
  const oi = ledger(entries, today, opts), b = [0, 0, 0, 0];
  let overdue = 0, maxOver = 0;
  oi.open.forEach(function (it) {
    const od = it.dueDate ? daysBetween(it.dueDate, today) : 0;
    b[bucketOf(od)] += it.left;
    if (od > 0) { overdue += it.left; if (od > maxOver) maxOver = od; }
  });
  const balance = oi.open.reduce(function (a, it) { return a + it.left; }, 0) - oi.unapplied;
  return { balanceFen: balance, overdueFen: overdue, maxOverdueDays: maxOver, bucketsFen: b, open: oi.open, prepaidFen: oi.unapplied, interestFen: oi.interestFen, items: oi.all };
}

// 按出库单号汇总每单的应收、未收、回款状态（出库对账表用）：返回 { 出库单号: { amtFen, leftFen, status } }，status＝已结清／部分回款／未回款
function orderStatus(entries, today, opts) {
  const out = {};
  groupBy(entries, 'customerKey').forEach(function (es) {
    ledger(es, today, opts).all.forEach(function (it) {
      const k = it.outCode; if (!k) return;
      const x = out[k] || (out[k] = { amtFen: 0, leftFen: 0, status: '' });
      x.amtFen += it.amt; x.leftFen += Math.max(0, it.left);
    });
  });
  Object.keys(out).forEach(function (k) { const x = out[k]; x.status = x.amtFen <= 0 || x.leftFen <= 0 ? '已结清' : x.leftFen >= x.amtFen ? '未回款' : '部分回款'; });
  return out;
}

function groupBy(entries, key) { const m = new Map(); (entries || []).forEach(function (e) { const k = e[key] || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(e); }); return m; }
// 业务日期：回款按回款日、出库按出库日、调整按记录日（问502：不再一律按记录时间）
function bizDate(e) { return String(e.kind === 'pay' ? (e.payDate || ymd(e.at)) : e.kind === 'ship' || e.kind === 'fund' ? (e.shipDate || ymd(e.at)) : ymd(e.at)).slice(0, 10); }
function uniq(a) { return Array.from(new Set(a.filter(Boolean))); }
function termsOfRows(es) { return uniq(es.map(function (e) { return e.payTerm ? termsText(e.payTerm, e.terms) : ''; })).join('；'); }
function plansOfRows(es) { return uniq(es.map(function (e) { return e.planCode || ''; })).join('、'); }

// 汇总＋按客户行。recentDays：近月发货／回款的窗口（含今天往前 30 天）
function summarize(entries, today, recentDays, opts) {
  const win = addDays(today, -(recentDays || 30) + 1);
  const rows = [];
  let bal = 0, over = 0, ship = 0, pay = 0, owing = 0, intr = 0, tAr = 0, tPay = 0;
  groupBy(entries, 'customerKey').forEach(function (es, k) {
    const st = customerState(es, today, opts);
    let s = 0, p = 0, ta = 0, tp = 0;
    es.forEach(function (e) { if (e.kind === 'pay') tp += -(Number(e.amountFen) || 0); else ta += Number(e.amountFen) || 0; });   // 问499 E3：该客户累计应收（出库＋资金扣款＋调整）、累计已回款
    es.forEach(function (e) { const d = bizDate(e); if (d < win || d > today) return; if (e.kind === 'ship' || e.kind === 'fund') s += e.amountFen; if (e.kind === 'pay') p += -e.amountFen; });
    rows.push({ customerKey: k, customerName: es[0].customerName || k, balanceFen: st.balanceFen, overdueFen: st.maxOverdueDays > 0 ? st.overdueFen : 0, maxOverdueDays: st.maxOverdueDays, recentShipFen: s, recentPayFen: p, totalArFen: ta, totalPayFen: tp, interestFen: st.interestFen, termsText: termsOfRows(es), planCodes: plansOfRows(es) });
    tAr += ta; tPay += tp; bal += st.balanceFen; over += st.overdueFen; ship += s; pay += p; intr += st.interestFen; if (st.balanceFen > 0) owing++;
  });
  rows.sort(function (a, b) { return b.balanceFen - a.balanceFen || String(a.customerKey).localeCompare(String(b.customerKey)); });
  return { summary: { balanceFen: bal, overdueFen: over, recentShipFen: ship, recentPayFen: pay, owingCustomers: owing, interestFen: intr, totalArFen: tAr, totalPayFen: tPay }, rows: rows };
}

function aging(entries, today, opts) {
  const buckets = [0, 0, 0, 0], list = [];
  groupBy(entries, 'customerKey').forEach(function (es, k) {
    const st = customerState(es, today, opts);
    for (let i = 0; i < 4; i++) buckets[i] += st.bucketsFen[i];
    if (st.maxOverdueDays > 0) {
      const dues = st.open.filter(function (it) { return it.dueDate && it.dueDate < today; }).map(function (it) { return it.dueDate; }).sort();   // 问499 E3：最早到期日
      list.push({ customerKey: k, earliestDue: dues[0] || '', customerName: es[0].customerName || k, balanceFen: st.balanceFen, overdueFen: st.overdueFen, maxOverdueDays: st.maxOverdueDays, bucketsFen: st.bucketsFen, interestFen: st.interestFen, termsText: termsOfRows(es), planCodes: plansOfRows(es) });
    }
  });
  list.sort(function (a, b) { return b.overdueFen - a.overdueFen || b.maxOverdueDays - a.maxOverdueDays; });
  return { labels: BUCKETS.slice(), bucketsFen: buckets, overdue: list };
}

// 对账单：month＝YYYY-MM。期初＝月初之前所有流水之和；本期发货＝出库＋正调整，本期回款＝回款＋负调整（取正）；按业务日期分月
function statement(entries, month, opts) {
  const from = month + '-01', to = addDays(addDays(from, 31).slice(0, 8) + '01', 0);
  let open = 0, shipF = 0, payF = 0;
  const lines = [];
  (entries || []).slice().sort((a, b) => bizDate(a).localeCompare(bizDate(b)) || atKey(a).localeCompare(atKey(b)) || String(a._id).localeCompare(String(b._id))).forEach(function (e) {
    const d = bizDate(e), a = Number(e.amountFen) || 0;
    if (d < from) { open += a; return; }
    if (d >= to) return;
    if (a >= 0) shipF += a; else payF += -a;
    lines.push({ date: d, kind: e.kind, outCode: e.outCode || '', spec: e.spec || '', weight: e.weight || 0, unitPrice: e.unitPrice || 0, amountFen: a, reason: e.reason || '', way: e.way || '', planCode: e.planCode || '', termsText: e.payTerm ? termsText(e.payTerm, e.terms) : '' });
  });
  const upto = (entries || []).filter(function (e) { return bizDate(e) < to; });
  const st = customerState(upto, addDays(to, -1), opts);
  return { month: month, openingFen: open, shipFen: shipF, payFen: payF, closingFen: open + shipF - payF, interestFen: st.interestFen, lines: lines };
}

// 问499 复查5：应收「看哪几家」的唯一口径（api 的 arbook 与 export 共用）。运维两家；领导里只有公司领导单位或服务端名单 bookAll===true 的看两家，
//   其余领导（含贸易分公司领导、没填单位的领导）只看本单位；业务经理只看本单位（调用方再叠加授予判断）；其余岗位不给。与 api/index.js 的 bookCanOf 同口径。
function arSeeUnits(me) {
  if (!me) return [];
  const role = me.role, ou = String(me.orgUnit || '');
  if (role === 'admin') return AR_UNITS.slice();
  if (role === 'boss') return (ou === require('./orgunits.js').TOP_UNIT || me.bookAll === true) ? AR_UNITS.slice() : AR_UNITS.filter(function (u) { return u === ou || require('./twobooks.js').hqOk(me, u); });   // 问1025：贸易领导另看本部一本（只读，不合计，集采不给）
  if (role === 'sales') return AR_UNITS.filter(function (u) { return u === ou; });
  return [];
}
module.exports = { arSeeUnits, AR_UNITS, TERM_DEFAULT, BUCKETS, PAY_TERMS, START_BY, RATE_UNITS, ymd, addDays, daysBetween, monthEnd, fen, yuan, bucketOf, ckNorm, isDate, checkTerms, sameTerms, dailyRate, termsText, ledger, openItems, customerState, orderStatus, summarize, aging, statement, bizDate };
