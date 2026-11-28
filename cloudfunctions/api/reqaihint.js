'use strict';
// 2026-10-25 问088补 L411：审批「已处理」卡内的 AI 提示（卖低了／压价）。纯规则，不读库、不调模型。
// 只对「改单且动了出库／直发单价」的已处理申请出；算不出（没价、没指导价）就不出，不编。
// 谁能看由 index.js 的 actListRequests 把关（公司领导、贸易分公司领导、运维；分公司与科室领导、其他岗位一律不下发）。
const PRICE = require('./price.js');

function money(v) {
  const n = Math.round(Number(v) * 100) / 100;
  const s = Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, function () { return ','; });
  return (n < 0 ? '−' : '') + s;
}
// 逐行按吨加权的单价；只数有吨有价的行
function avgOf(items, priceFn) {
  let s = 0, w = 0;
  (items || []).forEach(function (it) {
    const t = Number(it && it.weight) || 0, p = priceFn(it);
    if (t > 0 && p > 0) { s += t * p; w += t; }
  });
  return w > 0 ? s / w : 0;
}
// q：已处理的改单申请（单据日期、原单价取申请提交时存的基准快照 q.base，不再读订单）；prices：已展开的价表；cfg：提醒门槛（lowPrice）
function hintOf(q, prices, cfg) {
  if (cfg && cfg.off && cfg.off.lowPrice) return null;   // 运维在提醒门槛页关了「卖低了」就不出
  if (!q || q.type !== 'edit' || (q.status !== 'approved' && q.status !== 'rejected')) return null;
  if (q.orderMode !== 'out' && q.orderMode !== 'direct') return null;
  const items = q.changes && q.changes.items;
  if (!Array.isArray(items) || !items.length) return null;
  const base = q.base || {}, day = String(base.date || '');
  if (!day) return null;
  // 指导价按「新单价那几行」同样的吨加权，保证成交价与指导价是同一批吨
  let ds = 0, gs = 0, w = 0;
  items.forEach(function (it) {
    const t = Number(it && it.weight) || 0, p = Number(it && it.salePrice) || 0;
    const g = PRICE.priceOf(prices, it && it.spec, day);
    if (t > 0 && p > 0 && g > 0) { ds += t * p; gs += t * g; w += t; }
  });
  if (!(w > 0)) return null;
  const deal = Math.round(ds / w * 100) / 100, guide = Math.round(gs / w * 100) / 100;
  const diff = Math.round((guide - deal) * 100) / 100;
  const th = Number(cfg && cfg.lowPrice) || 30;
  if (!(diff >= th)) return null;   // 没低到门槛不提示
  const oldItems = String(base.items || '').split(';').filter(Boolean).map(function (r) { const a = r.split('|'); return { weight: Number(a[1]) || 0, salePrice: Number(a[3]) || 0 }; });
  const old = avgOf(oldItems, function (it) { return it.salePrice; });
  const kind = old > 0 && deal < old - 0.005 ? '压价' : '卖低了';
  const result = q.status === 'approved' ? '批准' : '驳回';
  const advise = '驳回';   // 低于门槛的价，AI 的建议恒为驳回；事前可以拦，这里只记不拦
  return { kind: kind, deal: money(deal), guide: money(guide), diff: money(diff), advise: advise, result: result, adopted: result === advise };
}
// 页顶汇总：提示条数、已采纳、未采纳
function summaryOf(list) {
  let n = 0, a = 0;
  (list || []).forEach(function (x) { if (x && x.aiHint) { n++; if (x.aiHint.adopted) a++; } });
  return { n: n, adopted: a, notAdopted: n - a };
}
module.exports = { hintOf: hintOf, summaryOf: summaryOf, money: money };
