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
  'in|keeper_export|export': 'wenxi_pending',
  'in|wenxi_pending|upload': 'keeper_confirm',
  'in|keeper_confirm|confirm': 'completed',
  'out|keeper_export|export': 'wenxi_pending',
  'out|wenxi_pending|upload': 'keeper_confirm',
  'out|keeper_confirm|confirm': 'completed'
};
function transition(direction, status, action) {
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

function hasEnough(balance, rows) {
  return cleanRows(rows).every(function (r) {
    const b = balance[r.spec] || { weight: 0, pieces: 0 };
    return Number(b.weight || 0) + 0.0004 >= r.weight && (!r.pieces || Number(b.pieces || 0) >= r.pieces);
  });
}

module.exports = { cleanRows: cleanRows, initialStatus: initialStatus, transition: transition,
  balanceFromLedger: balanceFromLedger, hasEnough: hasEnough };
