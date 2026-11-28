// -*- coding: utf-8 -*-
// 问088 L107：先宽后窄。开放性问题（这周哪里不对、要不要补货、有什么问题）先看全貌，再聚焦某规格。
// 做法：模型第一步就带规格去查「窄」工具、而且这一问里还没看过全貌，就不执行这一步，回一句让它先不带规格查概览（每问最多拦一次）；
// 看全貌的工具：getDaily、getStock／getHolding／getStockValue／getProfitRemind／getSpecPriority 不带规格。
// 代价：被拦的问句多一步模型往返（约多一次混元调用，tokens 约 +1 倍的单步量），不多查数据；开关 m23.wide，默认关。
const OPEN_RE = /哪里不对|哪儿不对|哪不对|有什么问题|有啥问题|哪些问题|哪里有问题|怎么回事|整体|全面|总体|要不要补|该不该补|补货|询价/;
const NARROW = ['getStock', 'getHolding', 'getRunout', 'getBreakeven', 'getBreakevenFifo', 'getStockValue', 'getSellOrHold', 'getHoldInterest'];
const WIDE = ['getDaily', 'getStock', 'getHolding', 'getStockValue', 'getProfitRemind', 'getSpecPriority', 'getBizSummary'];
const NOTE = '这类问题先看全貌：请先不带规格调用概览（如 getDaily 或不填规格的库存），再聚焦到某个规格。';
// state 是本次提问的 ctx（只用 ctx.wide 一个字段）；返回 null＝放行，否则是 runTool 该直接返回的对象
function check(q, name, args, state) {
  if (!state) return null;
  const w = state.wide || (state.wide = { seen: false, asked: false });
  const a = args && typeof args === 'object' ? args : {};
  const hasSpec = !!(a.spec || a.specs);
  if (WIDE.indexOf(name) >= 0 && !hasSpec) { w.seen = true; return null; }
  if (w.seen || w.asked || !OPEN_RE.test(String(q || ''))) return null;
  if (NARROW.indexOf(name) < 0 || !hasSpec) return null;
  w.asked = true;
  return { retry: true, error: '先宽后窄', note: NOTE };
}
module.exports = { check, OPEN_RE, NARROW, WIDE, NOTE };
