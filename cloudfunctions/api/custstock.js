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
  'out|keeper_confirm|returnWenxi': 'wenxi_pending'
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

function hasEnough(balance, rows) {
  return cleanRows(rows).every(function (r) {
    const b = balance[r.spec] || { weight: 0, pieces: 0 };
    return Number(b.weight || 0) + 0.0004 >= r.weight && (!r.pieces || Number(b.pieces || 0) >= r.pieces);
  });
}

module.exports = { cleanRows: cleanRows, initialStatus: initialStatus, transition: transition,
  balanceFromLedger: balanceFromLedger, hasEnough: hasEnough };
