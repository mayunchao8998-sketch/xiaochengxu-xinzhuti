// -*- coding: utf-8 -*-
// 问259-C · 考场判分补「钱数」：原来只看选没选对工具，现在标准答案里凡是毛利、成本、在库货值，都由本文件在本地桩数据（订单原始行）上
// 按先进先出（FIFO）独立算出一份，再和工具回的数逐项比；一元、一个千分位都不放过（只收严，没有容差）。
// 独立：不引用 cloudfunctions/ai/fifo.js、finnum.js 的任何函数，只用订单原始行（入库单 mode=in 的 weight/costAmount，出库单 mode=out 的 weight/saleAmount）。
// 口径：先入先出；一张出库只扣「入库日早于出库日」的层（同日入库当天先后不明，不扣）；成本按层累计分配到整数元，层扣完恰好等于层成本；作废单不算；
//       毛利＝销售额−成本；在库货值＝各层剩余成本合计，万元三位小数。
// 用法：const m = require('./score_money'); m.fifo(orders, { from, to }) → { 规格: { 销售吨, 销售额, 成本, 毛利, 在库吨, 货值元 } }；
//       m.scoreMargin(orders, 工具回的数据, { from, to }) / m.scoreValue(orders, 工具回的数据, { asOf }) → { ok, diffs[] }
'use strict';
const milli = t => Math.round(Number(t) * 1000);
const lineOf = (o, it, i) => ({ date: String(o.date || ''), code: String(o.code || ''), i: i, spec: String(it.spec || ''), w: milli(it.weight), cost: Math.round(Number(it.costAmount) || 0), sale: Math.round(Number(it.saleAmount) || 0) });
const cmp = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : a.i - b.i;

function fifo(orders, opt) {
  opt = opt || {};
  const ins = [], outs = [];
  (orders || []).forEach(o => {
    if (!o || o.voided) return;
    (o.items || []).forEach((it, i) => { if (o.mode === 'in') ins.push(lineOf(o, it, i)); else if (o.mode === 'out') outs.push(lineOf(o, it, i)); });
  });
  ins.sort(cmp); outs.sort(cmp);
  const R = {};
  const row = s => R[s] || (R[s] = { 销售吨毫: 0, 销售额: 0, 成本: 0, 在库毫: 0, 货值元: 0, 未对上毫: 0 });
  const layers = ins.map(l => ({ l: l, left: l.w, paid: 0, took: 0 }));
  outs.forEach(o => {
    if (opt.asOf && o.date > opt.asOf) return;
    let need = o.w, cost = 0;
    layers.filter(y => y.l.spec === o.spec && y.l.date < o.date).forEach(y => {
      if (need <= 0 || y.left <= 0) return;
      const use = Math.min(need, y.left);
      y.took += use;
      const cum = Math.round(y.l.cost * y.took / y.l.w);   // 累计分配：这一层扣完时各次之和恰好等于层成本
      cost += cum - y.paid; y.paid = cum; y.left -= use; need -= use;
    });
    const inRange = (!opt.from || o.date >= opt.from) && (!opt.to || o.date <= opt.to);
    if (!inRange) return;
    const r = row(o.spec);
    r.销售吨毫 += o.w - need; r.销售额 += need ? Math.round(o.sale * (o.w - need) / o.w) : o.sale; r.成本 += cost; r.未对上毫 += need;
  });
  layers.forEach(y => { const r = row(y.l.spec); r.在库毫 += y.left; r.货值元 += y.l.cost - y.paid; });
  const out = {};
  Object.keys(R).forEach(s => { const r = R[s]; out[s] = { 销售吨: r.销售吨毫 / 1000, 销售额: r.销售额, 成本: r.成本, 毛利: r.销售额 - r.成本, 在库吨: r.在库毫 / 1000, 货值元: r.货值元, 未对上吨: r.未对上毫 / 1000 }; });
  return out;
}
const wan = yuan => (Math.round(yuan / 10) / 1000).toFixed(3);   // 元→万元三位

// 毛利：工具回 table（groupBy=spec 每规格一行：组、销售吨、销售额、成本、毛利）
function scoreMargin(orders, res, opt) {
  const std = fifo(orders, opt), diffs = [], tab = (res && res.table) || [];
  if (!tab.length) diffs.push('工具没回表（table 空），钱数无从比');
  const seen = {};
  tab.forEach(r => {
    const s = std[r.组]; seen[r.组] = 1;
    if (!s) { diffs.push('工具多回了规格 ' + r.组); return; }
    if (Number(String(r['销售额（元）']).replace(/,/g, '')) !== s.销售额) diffs.push(r.组 + ' 销售额 工具 ' + r['销售额（元）'] + ' ≠ 标准 ' + s.销售额);
    if (Number(String(r['成本（元）']).replace(/,/g, '')) !== s.成本) diffs.push(r.组 + ' 成本 工具 ' + r['成本（元）'] + ' ≠ FIFO 标准 ' + s.成本);
    if (Number(String(r['毛利（元）']).replace(/,/g, '')) !== s.毛利) diffs.push(r.组 + ' 毛利 工具 ' + r['毛利（元）'] + ' ≠ FIFO 标准 ' + s.毛利);
    if (Number(r.销售吨).toFixed(3) !== s.销售吨.toFixed(3)) diffs.push(r.组 + ' 销售吨 工具 ' + r.销售吨 + ' ≠ 标准 ' + s.销售吨.toFixed(3));
  });
  Object.keys(std).forEach(s => { if (std[s].销售吨 > 0 && !seen[s]) diffs.push('工具漏了规格 ' + s); });
  return { ok: diffs.length === 0, diffs: diffs, std: std };
}
// 在库货值：工具回 table（规格、在库吨、货值万元）和 text 里「在库货值 X 万元」的合计
function scoreValue(orders, res, opt) {
  const std = fifo(orders, opt), diffs = [], tab = (res && res.table) || [];
  let tot = 0;
  Object.keys(std).forEach(s => { tot += std[s].货值元; });
  if (!tab.length) diffs.push('工具没回表（table 空），货值无从比');
  tab.forEach(r => {
    const s = std[r.规格];
    if (!s) { diffs.push('工具多回了规格 ' + r.规格); return; }
    if (String(r.货值万元) !== wan(s.货值元)) diffs.push(r.规格 + ' 货值万元 工具 ' + r.货值万元 + ' ≠ FIFO 标准 ' + wan(s.货值元));
    if (Number(r.在库吨).toFixed(3) !== s.在库吨.toFixed(3)) diffs.push(r.规格 + ' 在库吨 工具 ' + r.在库吨 + ' ≠ 标准 ' + s.在库吨.toFixed(3));
  });
  const m = /在库货值 (-?[\d.]+) 万元/.exec((res && res.text) || '');
  if (!m) diffs.push('文字里没有「在库货值 X 万元」');
  else if (opt && opt.total !== false && m[1] !== wan(tot)) diffs.push('文字货值合计 ' + m[1] + ' ≠ FIFO 标准 ' + wan(tot));
  return { ok: diffs.length === 0, diffs: diffs, std: std };
}
module.exports = { fifo, scoreMargin, scoreValue, wan };
