// -*- coding: utf-8 -*-
// 2026-10-19 问088 L152：工具合并试点的闸门。纯函数，不读库不调模型。
//   合并只许发生在「岗位名单相同、数据来源相同」的两个工具之间；开关 CONFIG.mergeStock 默认关，关着时工具表和行为与现在逐字节相同。
//   getStock 与 getInboundBatches 的岗位名单不同（客户有前者无后者）、数据来源不同（结存 vs 先进先出测算批次）、
//   权限判断不同（后者另拒分公司领导和分公司业务经理、库管不给价格列），故本次不合并；本函数把这个判断留成可测的一条线。
'use strict';
const SOURCE = { getStock: '结存', getInboundBatches: '先进先出测算' };   // 两个工具各自的数据来源（见 tools2.inboundBatches 的 source）
function sameSet(a, b) { const x = (a || []).slice().sort(), y = (b || []).slice().sort(); return x.length === y.length && x.every((v, i) => v === y[i]); }
// INTENTS：assistant.js 的 INTENTS；TOOLS：assistant.js 的 TOOLS。返回 { ok, why }
function canMerge(INTENTS, TOOLS, a, b) {
  if (!TOOLS[a] || !TOOLS[b]) return { ok: false, why: '工具不存在' };
  if (!sameSet(INTENTS[TOOLS[a].intent].roles, INTENTS[TOOLS[b].intent].roles)) return { ok: false, why: '岗位名单不同' };
  if (!SOURCE[a] || SOURCE[a] !== SOURCE[b]) return { ok: false, why: '数据来源不同' };
  return { ok: true, why: '' };
}
module.exports = { SOURCE, canMerge };
