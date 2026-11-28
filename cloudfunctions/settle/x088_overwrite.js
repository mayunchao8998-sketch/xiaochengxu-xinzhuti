// -*- coding: utf-8 -*-
// 问088 L353：导入遇到已有磅单号的覆盖判定（事后只能记）。
// 只有该行对应单据还没经领导审批（未核减库存）才允许覆盖；已审批的一律跳过并另列。覆盖写日志，留原值。
'use strict';
const { settleFrozen } = require('./settlelock.js');

// 单据是否已经过领导审批／已有后续动作：任一成立即不可覆盖
function approvedOf(o) {
  if (!o) return true;
  if (o.verified === true) return true;
  if (o.settleStatus && o.settleStatus !== 'none') return true;
  if (o.payStatus && o.payStatus !== 'unpaid') return true;
  if (o.lastEdit && o.lastEdit.approvedBy) return true;
  if (Array.isArray(o.edits) && o.edits.some(x => x && x.approvedBy)) return true;
  if (Array.isArray(o.items) && o.items.some(it => it && it.settled === true)) return true;
  if (settleFrozen(o)) return true;   // 2026-10-24 口径审核：9-18 封账线单独再核一道（含直发单销售已结），封了账的一律不覆盖
  return false;
}

const w3 = n => Number((Number(n) || 0).toFixed(3));

// 问1150-03：已有单与这次解析的这一车逐行（规格＋吨数）及总吨数都一样＝没有变化
function sameAs(o, newKeys, newW) {
  if (w3(o.totalWeight) !== w3(newW)) return false;
  const old = (Array.isArray(o.items) ? o.items : []).map(it => String((it && it.spec) || '') + '|' + w3(it && it.weight)).sort();
  const nk = (newKeys || []).slice().sort();
  return old.length === nk.length && old.every((k, i) => k === nk[i]);
}

// rows：解析出的明细行；existing：{磅单号: 已有入库单}。回 { overwrite:[{ticketNo,code,oldW,newW}], approved:[{ticketNo,code}], fresh:[ticketNo] }（均按车，不是按明细行）
function classify(rows, existing) {
  const by = {}, order = [], keys = {};
  (rows || []).forEach(r => {
    const t = String((r && r.ticketNo) || '');
    if (!t) return;
    if (!by[t]) { by[t] = 0; order.push(t); keys[t] = []; }
    by[t] += Number(r.weight) || 0;
    keys[t].push(String(r.spec || '') + '|' + w3(r.weight));
  });
  const out = { overwrite: [], approved: [], fresh: [], same: [] };
  order.forEach(t => {
    const o = existing && existing[t];
    if (!o) { out.fresh.push(t); return; }
    if (approvedOf(o)) out.approved.push({ ticketNo: t, code: o.code || '' });
    else if (sameAs(o, keys[t], by[t])) out.same.push({ ticketNo: t, code: o.code || '' });   // 问1150-03：原样再导一遍＝重复跳过，不是「可覆盖」
    else out.overwrite.push({ ticketNo: t, code: o.code || '', oldW: w3(o.totalWeight), newW: w3(by[t]) });
  });
  return out;
}

// 覆盖日志条目：保留原值
function logEntry(o, by, byRole, newTotals) {
  return {
    t: new Date(), by: by || '导入', byRole: byRole || 'purchase', act: '导入覆盖',
    old: { items: JSON.parse(JSON.stringify(o.items || [])), totalWeight: o.totalWeight, totalPieces: o.totalPieces },
    now: newTotals
  };
}

module.exports = { approvedOf, classify, logEntry };
