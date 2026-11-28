// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问241：表格每一行的出处（服务端给，前端只收形状对的）。
// 行里出现的单号（入库单号、出库单号、小票号）对得上提问人看得见的订单，就给这一行的来源；对不上的行给空数组——前端据此隐藏「出处」，不再跳回整页。
const wt = o => { const n = Number(o && o.totalWeight); if (isFinite(n) && n > 0) return n; return (Array.isArray(o && o.items) ? o.items : []).reduce((a, i) => a + (Number(i && i.weight) || 0), 0); };
function index(orders) {
  const m = new Map();
  (orders || []).forEach(o => { if (!o || o.voided) return; [o.code, o.ticketNo].forEach(c => { if (c && !m.has(String(c))) m.set(String(c), o); }); });
  return m;
}
// 返回与 table 前 max 行一一对应的数组；每项是 [{kind,code,id,t}]（可能为空）
function build(table, orders, max) {
  const m = index(orders), rows = Array.isArray(table) ? table.slice(0, max || 12) : [];
  return rows.map(r => {
    const seen = new Set(), out = [];
    Object.keys(r || {}).forEach(k => String(r[k] == null ? '' : r[k]).split(/[\s,，、;；（）()]+/).forEach(tok => {
      const o = m.get(tok); if (!o || seen.has(String(o._id))) return; seen.add(String(o._id));
      out.push({ kind: 'order', code: String(o.code || tok), id: String(o._id), t: Math.round(wt(o) * 1000) / 1000 });
    }));
    // 库存类行没有单号：按规格取该规格的入库单（有该规格明细、未作废）作来源，吨数取该规格在单上的重量
    if (!out.length && r && typeof r['规格'] === 'string' && r['规格']) {
      (orders || []).forEach(o => { if (!o || o.voided || o.mode !== 'in') return; const w = (Array.isArray(o.items) ? o.items : []).filter(i => i && i.spec === r['规格']).reduce((a, i) => a + (Number(i.weight) || 0), 0); if (w > 0 && out.length < 8) out.push({ kind: 'order', code: String(o.code || o._id), id: String(o._id), t: Math.round(w * 1000) / 1000 }); });
      return out;
    }
    return out.slice(0, 3);
  });
}
module.exports = { build, index };
