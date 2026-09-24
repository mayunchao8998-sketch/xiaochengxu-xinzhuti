'use strict';

function cleanRows(input) {
  const by = {};
  (Array.isArray(input) ? input : []).forEach(function (row) {
    const spec = String((row && row.spec) || '').trim();
    const weight = Number(row && row.weight);
    const pieces = Math.max(0, Math.round(Number(row && row.pieces) || 0));
    if (!spec || !(weight > 0)) return;
    if (!by[spec]) by[spec] = { spec: spec, pieces: 0, weight: 0 };
    by[spec].pieces += pieces;
    by[spec].weight = Number((by[spec].weight + weight).toFixed(3));
  });
  return Object.keys(by).map(function (k) { return by[k]; });
}

function initialStatus(direction) {
  if (direction === 'in') return 'pending_approval';
  if (direction === 'out') return 'keeper_export';
  throw new Error('未知存货方向');
}

const FLOW = {
  'in|pending_approval|approve': 'keeper_export',
  'in|pending_approval|reject': 'rejected',   // 2026-09-24 E1 6.2：驳回也走状态机（不直接写 status）
  'in|keeper_export|export': 'wenxi_pending',
  'in|wenxi_pending|upload': 'keeper_confirm',
  'in|keeper_confirm|confirm': 'completed',
  'out|keeper_export|export': 'wenxi_pending',
  'out|wenxi_pending|upload': 'keeper_confirm',
  'out|keeper_confirm|confirm': 'completed',
  // 2026-09-24 第 1-2 批 D8 1-1：撤单——还没导出给闻喜库的能撤（待审批、待库管导出）；已导出（wenxi_pending）只能申请取消（F5），这里不放
  'in|pending_approval|cancel': 'canceled',
  'in|keeper_export|cancel': 'canceled',
  'out|keeper_export|cancel': 'canceled',
  // D8 标异常：任一非终态 → exception（原状态由调用方记 prevState；解除走 resolve）
  'in|pending_approval|markException': 'exception',
  'in|keeper_export|markException': 'exception',
  'in|wenxi_pending|markException': 'exception',
  'in|keeper_confirm|markException': 'exception',
  'out|keeper_export|markException': 'exception',
  'out|wenxi_pending|markException': 'exception',
  'out|keeper_confirm|markException': 'exception',
  // 2026-09-24 第 3-4 批 4-1（C8 退回补充）：待库管导出退给客户补资料（走驳回重提）；待库管确认退给闻喜库重拍（回到现场核实）
  'in|keeper_export|returnCustomer': 'rejected',
  'out|keeper_export|returnCustomer': 'rejected',
  'in|keeper_confirm|returnWenxi': 'wenxi_pending',
  'out|keeper_confirm|returnWenxi': 'wenxi_pending',
  // 2026-09-24 第 5 批 F5 / F6：已导出的「申请取消」库管同意、第 1 版通知单现场已停用之后才取消（直接撤 wenxi_pending|cancel 仍不许，D8 定）
  'in|wenxi_pending|cancelAgreed': 'canceled',
  'out|wenxi_pending|cancelAgreed': 'canceled'
};
// D8 解除异常：回到调用方传的 prevState（transition 不自己猜）；prevState 必须是这个方向能标异常的那几个状态
function transition(direction, status, action, prevState) {
  if (action === 'resolve') {
    if (status === 'exception' && FLOW[[direction, prevState, 'markException'].join('|')] === 'exception') return prevState;
    throw new Error('当前状态不能执行该操作');
  }
  const next = FLOW[[direction, status, action].join('|')];
  if (!next) throw new Error('当前状态不能执行该操作');
  return next;
}

function balanceFromLedger(list) {
  const out = {};
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const spec = String((x && x.spec) || '').trim();
    if (!spec) return;
    if (!out[spec]) out[spec] = { weight: 0, pieces: 0 };
    const sign = x.direction === 'out' ? -1 : 1;
    out[spec].weight = Number((out[spec].weight + sign * Number(x.weight || 0)).toFixed(3));
    out[spec].pieces += sign * Math.max(0, Math.round(Number(x.pieces) || 0));
  });
  return out;
}

// 2026-09-24 同步线 S5 1-1（规格-S5S7 §八）：可用 = 账面 − 待执行占用 − 已导出在途 − 冻结差异，三个桶互斥——
// 出库 keeper_export 算占用；wenxi_pending / keeper_confirm 算在途；异常按标之前那一步（prevState）归桶；作废 / 取消 / 驳回 / 已完成不算；入库在办不进可用。
// 差异冻结（open / review 的 frozen）如果落在一张还在占用 / 在途的出库单上，从那张单的桶里挪进冻结（不两边都扣）。
// 回按规格 { book, reserved, inTransit, frozen, avail（吨）, weight / pieces = 可用（老前端、hasEnough 读这两个） }。页面、提交校验、每日导出同一个函数。
function availOf(ledgerRows, jobs, diffCases) {
  const r3 = function (x) { return Number(Number(x || 0).toFixed(3)); };
  const pc = function (x) { return Math.max(0, Math.round(Number(x) || 0)); };
  const book = balanceFromLedger(ledgerRows);
  const out = {};
  const cell = function (spec) {
    if (!out[spec]) out[spec] = { book: 0, bookPieces: 0, reserved: 0, reservedPieces: 0, inTransit: 0, inTransitPieces: 0, frozen: 0, frozenPieces: 0 };
    return out[spec];
  };
  Object.keys(book).forEach(function (spec) { const c = cell(spec); c.book = r3(book[spec].weight); c.bookPieces = book[spec].pieces; });
  const BUCKET = { keeper_export: 'reserved', wenxi_pending: 'inTransit', keeper_confirm: 'inTransit' };
  const held = {};   // jobId|spec → { bucket, weight, pieces }（冻结挪桶用）
  (Array.isArray(jobs) ? jobs : []).forEach(function (j) {
    if (!j || j.direction !== 'out') return;
    const bucket = BUCKET[j.status === 'exception' ? String(j.prevState || '') : String(j.status || '')];
    if (!bucket) return;
    cleanRows(j.actualRows && j.actualRows.length ? j.actualRows : j.rows).forEach(function (x) {
      const c = cell(x.spec);
      c[bucket] = r3(c[bucket] + x.weight); c[bucket + 'Pieces'] += x.pieces;
      const k = String(j._id || '') + '|' + x.spec;
      if (!held[k]) held[k] = { bucket: bucket, weight: 0, pieces: 0 };
      held[k].weight = r3(held[k].weight + x.weight); held[k].pieces += x.pieces;
    });
  });
  (Array.isArray(diffCases) ? diffCases : []).forEach(function (d) {
    const f = d && d.frozen;
    if (!f || !f.spec || ['open', 'review'].indexOf(String(d.status || '')) < 0) return;
    const c = cell(String(f.spec));
    const w = r3(f.weight), n = pc(f.pieces);
    const h = held[String(d.bizId || '') + '|' + String(f.spec)];
    if (h) {   // 挪桶：从那张单的桶里拿出（最多拿它算进去的那么多）
      const mw = Math.min(w, h.weight), mn = Math.min(n, h.pieces);
      c[h.bucket] = r3(c[h.bucket] - mw); c[h.bucket + 'Pieces'] -= mn;
      h.weight = r3(h.weight - mw); h.pieces -= mn;
    }
    c.frozen = r3(c.frozen + w); c.frozenPieces += n;
  });
  Object.keys(out).forEach(function (spec) {
    const c = out[spec];
    c.avail = r3(c.book - c.reserved - c.inTransit - c.frozen);
    c.availPieces = c.bookPieces - c.reservedPieces - c.inTransitPieces - c.frozenPieces;
    c.weight = c.avail; c.pieces = c.availPieces;
  });
  return out;
}

function hasEnough(balance, rows) {
  return cleanRows(rows).every(function (r) {
    const b = balance[r.spec] || { weight: 0, pieces: 0 };
    return Number(b.weight || 0) + 0.0004 >= r.weight && (!r.pieces || Number(b.pieces || 0) >= r.pieces);
  });
}

module.exports = { cleanRows: cleanRows, initialStatus: initialStatus, transition: transition,
  balanceFromLedger: balanceFromLedger, availOf: availOf, hasEnough: hasEnough };
