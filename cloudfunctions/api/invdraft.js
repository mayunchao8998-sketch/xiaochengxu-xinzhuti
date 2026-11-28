'use strict';
// 2026-10-19 问088 L407 开票申请草稿：纯规则（不读库）。只做销项开票，不涉及应收；金额一律由程序按单价现算，AI 只挑行。
// 已结算、未开票、未作废的自营出库单，按客户分组；人确认勾选后才提交，提交只记一张「开票申请」，不动单据、不标已开票。
function r2(x) { return Math.round((Number(x) + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
function r3(x) { return Math.round((Number(x) + (x >= 0 ? 1e-9 : -1e-9)) * 1000) / 1000; }
// 单子能不能进草稿：已结算、没开过票、没作废、自营出库／直发
function eligible(o) {
  return !!o && o.voided !== true && !o.stockOwner && (o.mode === 'out' || o.mode === 'direct')
    && o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced';
}
// 一行：单号、规格（多规格取吨数最大的一个）、吨数（3 位）、金额（2 位，吨数 × 单价逐行求和）
function rowOf(o) {
  const by = {}; let w = 0, a = 0;
  (o.items || []).forEach(function (i) {
    const x = Number(i && i.weight) || 0; if (!(x > 0)) return;
    w += x; a += x * (Number(i.salePrice) || 0);
    const k = String(i.spec || '').trim(); by[k] = (by[k] || 0) + x;
  });
  const specs = Object.keys(by).sort(function (p, q) { return by[q] - by[p] || (p < q ? -1 : 1); });
  return { id: String(o._id), code: String(o.code || o.ticketNo || o.truck || '单据'), spec: specs[0] || '', tons: r3(w), amount: r2(a), date: String(o.date || ''), book: '自营' };   // 问1004-94：开票申请草稿只收自营单（eligible 滤寄存），每行标账本
}
function partyOf(o) { return String(o.party || o.customerName || '').trim(); }
// 预勾：每个客户里吨数最多的那个规格的行（同规格能一起开）；其余留给人自己勾
function defaultPick(rows) {
  const by = {}; rows.forEach(function (r) { by[r.spec] = (by[r.spec] || 0) + r.tons; });
  const top = Object.keys(by).sort(function (p, q) { return by[q] - by[p] || (p < q ? -1 : 1); })[0];
  return rows.map(function (r) { return Object.assign({}, r, { on: r.spec === top }); });
}
// orders → [{ party, rows:[{id,code,spec,tons,amount,date,on}] }]，客户按名排序、行按日期再单号排序
function groups(orders, appliedIds) {
  const skip = {}; (appliedIds || []).forEach(function (x) { skip[String(x)] = 1; });
  const g = {};
  (orders || []).forEach(function (o) {
    if (!eligible(o) || skip[String(o._id)]) return;
    const p = partyOf(o); if (!p) return;
    (g[p] = g[p] || []).push(rowOf(o));
  });
  return Object.keys(g).sort().map(function (p) {
    const rows = g[p].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : 0; });
    return { party: p, rows: defaultPick(rows) };
  });
}
function totals(rows) {
  let w = 0, a = 0; (rows || []).forEach(function (r) { w += Number(r.tons) || 0; a += Number(r.amount) || 0; });
  return { n: (rows || []).length, tons: r3(w), amount: r2(a) };
}
// KP-月日-两位序号；day 为北京日 YYYY-MM-DD，used 为当天已用的编号
function kpNo(day, used) {
  const pre = 'KP-' + String(day).slice(5, 7) + String(day).slice(8, 10) + '-';
  let n = 1; const u = {}; (used || []).forEach(function (x) { u[String(x)] = 1; });
  while (u[pre + (n < 10 ? '0' : '') + n]) n++;
  return pre + (n < 10 ? '0' : '') + n;
}
module.exports = { eligible, rowOf, partyOf, groups, totals, kpNo, r2, r3 };
