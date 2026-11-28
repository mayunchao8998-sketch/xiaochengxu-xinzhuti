'use strict';
// 问088 L333：导出确认卡「导出（行）／涉及客户（家）」两格的预算——只计数、不导出、不打戳。
// 目前只有到货表有和 export 同口径的取单（入库单、未作废、按日期段或通知单号），算得出；
// 其余带确认卡的表没有同口径的只读计数，回 null，卡上写「—」，不猜数。
const CN = require('./custname.js');

const rowsOf = o => Math.max(1, Array.isArray(o && o.items) ? o.items.length : 0);
const asNum = v => (Number.isSafeInteger(v) && v >= 0 ? v : null);

// orders：和 export 到货表同口径的入库单（调用方给）；算不出传 null
function count(orders) {
  if (!Array.isArray(orders)) return { rows: null, custs: null };
  const set = {};
  orders.forEach(o => { const c = String(CN.custOf(o) || '').trim(); if (c) set[c] = 1; });
  return { rows: asNum(orders.reduce((s, o) => s + rowsOf(o), 0)), custs: asNum(Object.keys(set).length) };
}
async function budget(kind, p, today, env) {
  if (kind !== 'arrival' || !env || typeof env.orders !== 'function') return { rows: null, custs: null };
  try {
    const a = p.start || String(today).slice(0, 8) + '01', b = p.end || today;
    const all = await env.orders();
    return count((all || []).filter(o => o && !o.voided && o.mode === 'in'
      && (p.noticeNo ? String(o.noticeNo || '') === p.noticeNo : (String(o.date || '') >= a && String(o.date || '') <= b))));
  } catch (e) { return { rows: null, custs: null }; }
}
// 站内通知确认卡：收件人（人）、字数（字）——程序数，算不出回 null；同一份收件人只算一次
function noticeCount(recips, text) {
  const set = {};
  if (Array.isArray(recips)) recips.forEach(r => { const k = String(r || '').trim(); if (k) set[k] = 1; });
  const n = Object.keys(set).length;
  return { recips: Array.isArray(recips) ? asNum(n) : null, chars: typeof text === 'string' ? asNum(Array.from(text.trim()).length) : null };
}
function noticeConfirm(recips, text) {
  const c = noticeCount(recips, text);
  return { kind: 'notice', title: '站内通知', recips: c.recips, chars: c.chars };
}
module.exports = { budget, count, noticeCount, noticeConfirm };
