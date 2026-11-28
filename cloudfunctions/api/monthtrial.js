'use strict';
// 2026-10-16 N07 月末试结：纯计算，不读库、不写库、不锁账。
// 三口径：业务发生日（单据日）、资料收到日（进项票日 / 销售结算日）、调整后入账期间（迟到资料算进试结月，已过去的月份不回改）。
// 调整后入账月 = max(发生月, min(收到月 || 发生月, 试结月))：
//   发生在试结月之前、资料在试结月才到 → 入试结月（迟到发票）；发生在试结月、资料之后月才到或没到 → 仍在试结月（跨月结算 / 待收）。
// 运费口径：单据上的 freight（元/吨，该地区建龙运费）× 吨数，只算有运费的出库/直发单，随销售结算日；系统里没有独立的运费支出台账。
function r2(n) { const v = Number(n) || 0; return Math.round(Number((Math.abs(v) * 100).toPrecision(12))) / 100 * (v < 0 ? -1 : 1); }
function mon(d) { const s = String(d || ''); return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : ''; }
function okMonth(m) { return typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m); }
function adjOf(occ, recv, M) { const r = recv || occ; const lo = r < M ? r : M; return occ > lo ? occ : lo; }

// opts: { orders, prices, month, lineCost(item, date, prices) -> {amount} }
function trial(opts) {
  const M = opts.month;
  if (!okMonth(M)) throw new Error('月份格式不对');
  const lineCost = opts.lineCost;
  const ents = [];   // {kind:'buy'|'sale'|'freight', doc, no, orderId, occ, recv, amount}
  (opts.orders || []).forEach(function (o) {
    if (!o || o.voided === true || String(o.stockOwner || '') !== String(opts.book || '')) return;   // 问1203：book 显式（自营＝''）
    const mode = o.mode;
    const occ = String(o.date || '');
    if (!mon(occ)) return;
    const code = String(o.showCode || o._id || '');
    if (mode === 'in' || mode === 'direct') {
      const byNo = {};
      (Array.isArray(o.items) ? o.items : []).forEach(function (it) {
        const amt = Number(lineCost(it, occ, opts.prices).amount) || 0;
        const got = (it.invoiced === true || it.invoiceNo) && mon(it.invoiceDate) ? String(it.invoiceDate) : '';
        const no = got ? String(it.invoiceNo || '') : '';
        const k = got + '|' + no;
        const g = byNo[k] || (byNo[k] = { kind: 'buy', doc: code, no: no, orderId: String(o._id || ''), occ: occ, recv: got, amount: 0 });
        g.amount += amt;
      });
      Object.keys(byNo).forEach(function (k) { byNo[k].amount = r2(byNo[k].amount); if (byNo[k].amount !== 0) ents.push(byNo[k]); });
    }
    if (mode === 'out' || mode === 'direct') {
      const got = o.saleSettleStatus === 'settled' && mon(o.saleSettleDate) ? String(o.saleSettleDate) : '';
      const sale = r2(o.totalSale);
      if (sale !== 0) ents.push({ kind: 'sale', doc: code, no: String(got ? (o.saleSettleNo || '') : ''), orderId: String(o._id || ''), occ: occ, recv: got, amount: sale });
      const fr = r2((Number(o.freight) || 0) * (Number(o.totalWeight) || 0));
      if (fr > 0) ents.push({ kind: 'freight', doc: code, no: '', orderId: String(o._id || ''), occ: occ, recv: got, amount: fr });
    }
  });
  const sum = { sale: [0, 0, 0], buy: [0, 0, 0], freight: [0, 0, 0] };
  const diffs = [];
  ents.forEach(function (e) {
    const oM = mon(e.occ); if (oM > M) return;
    const rM = mon(e.recv);
    const aM = adjOf(oM, rM, M);
    const s = sum[e.kind];
    if (oM === M) s[0] += e.amount;
    if (rM === M) s[1] += e.amount;
    if (aM === M) s[2] += e.amount;
    if (e.kind === 'freight') return;   // 运费随销售单，不重复列差异
    if (aM !== M && oM !== M && rM !== M) return;
    if (oM === M && rM === M) return;
    let tag = '';
    if (oM < M && rM === M) tag = e.kind === 'buy' ? '迟到发票' : '迟到结算';
    else if (oM === M && !rM) tag = e.kind === 'buy' ? '采购入库' : '销售出库';
    else if (oM === M && rM > M) tag = '跨月结算';
    else return;
    diffs.push({ tag: tag, kind: e.kind, doc: e.no || e.doc, orderId: e.orderId, occ: e.occ, recv: e.recv, adjMonth: aM, amount: r2(e.amount) });
  });
  diffs.sort(function (a, b) { return a.occ < b.occ ? -1 : a.occ > b.occ ? 1 : (a.doc < b.doc ? -1 : 1); });
  const rowOf = function (name, a) { return { name: name, occ: r2(a[0]), recv: r2(a[1]), adj: r2(a[2]) }; };
  const amount = r2(diffs.reduce(function (t, d) { return t + d.amount; }, 0));
  const late = {}; diffs.forEach(function (d) { if (d.tag === '迟到发票') late[d.doc] = 1; });
  const lateN = Object.keys(late).length;
  const missing = diffs.filter(function (d) { return !d.recv; }).length;
  return {
    month: M, lock: false,
    table: [rowOf('销售收入', sum.sale), rowOf('采购成本', sum.buy), rowOf('运费', sum.freight)],
    head: { count: diffs.length, amount: amount, lateInvoices: lateN },
    diffs: diffs,
    foot: { amount: amount, lateInvoices: lateN, missing: missing }
  };
}
// 2026-10-23 问088 L428：月末试结页「近 6 个月」三个小图——出库（吨）、毛利（万元，FIFO）、库存货值（万元，FIFO 月末剩余层）。
// 纯计算：R＝FIFO 账本（booking，asOf＝试结月末与今天取小），invAt(日)＝该日 FIFO 在库货值（分，读不出给 null）；未到的月份不算。
const TREND_N = 6;
function shiftM(m, k) { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)) - 1 + k; const yy = y + Math.floor(mo / 12), mm = ((mo % 12) + 12) % 12 + 1; return yy + '-' + (mm < 10 ? '0' : '') + mm; }
function monthEnd(m) { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); const d = new Date(Date.UTC(y, mo, 0)).getUTCDate(); return m + '-' + (d < 10 ? '0' : '') + d; }
function trend(opts) {
  const M = opts.month, today = String(opts.today || '');
  if (!okMonth(M)) throw new Error('月份格式不对');
  const R = opts.R, ok = !!(R && R.ready !== false && Array.isArray(R.outs) && Array.isArray(R.direct));
  const months = [];
  for (let i = TREND_N - 1; i >= 0; i--) months.push(shiftM(M, -i));
  const outMilli = months.map(function () { return ok ? 0 : null; }), grossFen = months.map(function () { return ok ? 0 : null; });
  if (ok) R.outs.concat(R.direct).forEach(function (X) {
    const j = months.indexOf(mon(X.date));
    if (j < 0) return;
    outMilli[j] += (Number(X.okMilli) || 0) + (Number(X.pendMilli) || 0);
    grossFen[j] += (Number(X.okSaleFen) || 0) - (Number(X.okCogsFen) || 0);
  });
  const invFen = months.map(function (m) {
    const e = monthEnd(m), day = today && today < e ? today : e;
    if (today && m > today.slice(0, 7)) return null;
    const v = opts.invAt(day);
    return typeof v === 'number' && isFinite(v) ? v : null;
  });
  return { months: months, outMilli: outMilli, grossFen: grossFen, invFen: invFen, basis: '先进先出' };
}
module.exports = { trial: trial, okMonth: okMonth, adjOf: adjOf, trend: trend, monthEnd: monthEnd, TREND_N: TREND_N };
