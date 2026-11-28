// -*- coding: utf-8 -*-
// 问901 第 8.1 节（审核裁）：提货计划草稿先核预付额度。程序硬判，模型只转述；不下「可提货／可出库」的结论。
//   本单所需＝Σ（草稿吨数 × 今日指导价）；可用＝公司预付额度 − 已用（与 getCredit 同源）。
//   取不到（额度读失败、缺指导价、没有吨数）一律说「单据里没有」，绝不当成够用。不动 blockPrepay／planGate（开关归用户定）。
'use strict';

// avail、need 单位：元；null＝没取到。返回 { state:'short'|'ok'|'unknown', availYuan, needYuan, noPriceSpecs }
function judge(availYuan, needYuan, noPriceSpecs) {
  const miss = noPriceSpecs && noPriceSpecs.length;
  if (!Number.isFinite(availYuan) || !Number.isFinite(needYuan) || miss) return { state: 'unknown', availYuan: Number.isFinite(availYuan) ? availYuan : null, needYuan: Number.isFinite(needYuan) && !miss ? needYuan : null, noPriceSpecs: noPriceSpecs || [] };
  return { state: needYuan > availYuan ? 'short' : 'ok', availYuan, needYuan, noPriceSpecs: [] };
}
// rows：草稿行 [{spec,weight}]；guideOf(spec)→指导价元/吨或 0／NaN
function need(rows, guideOf) {
  let sum = 0, tons = 0; const noPrice = [];
  (rows || []).forEach(x => { if (!x || !x.spec || !(x.weight > 0)) return; const g = Number(guideOf(x.spec)); if (!(g > 0)) { if (noPrice.indexOf(x.spec) < 0) noPrice.push(x.spec); return; } sum += x.weight * g; tons += x.weight; });
  return { needYuan: tons > 0 || noPrice.length ? sum : NaN, tons, noPrice };
}
const w3 = y => (Number(y) / 10000).toFixed(3);
// 只在「不足」或「取不到」时出提示；够用时不出（不下可提货结论）。返回 { text, grid } 或 null
function hint(j) {
  if (!j || j.state === 'ok') return null;
  if (j.state === 'unknown') return { text: '预付额度或本单金额在单据里没有，不能判断额度够不够，不当作够用。', grid: [{ 标签: '可用额度（万元）', 数: j.availYuan == null ? '单据里没有' : w3(j.availYuan) }, { 标签: '本单所需（万元）', 数: j.needYuan == null ? '单据里没有' : w3(j.needYuan) }], src: '公司预付额度（配置）减已用；本单按今日指导价估' };
  return { text: '预付额度不足，先补预付。', grid: [{ 标签: '可用额度（万元）', 数: w3(j.availYuan) }, { 标签: '本单所需（万元）', 数: w3(j.needYuan) }], src: '公司预付额度（配置）减已用；本单按今日指导价估' };
}
module.exports = { judge, need, hint };
