// -*- coding: utf-8 -*-
// 库管 qBoot 回包扫描件（d1200、d2575 共用）：管结果，不管过程。
//  按键名扫：回包任何层级不得有价格类字段名；按值扫：给定的一批数（价格表单价、加价、逐行成本、逐单金额）不得作为数字或字符串（含千分位）出现在回包任何位置；
//  汇总只许 kpiBook 里的本单位利润、毛利率、销售额、周转那几个键。
'use strict';
const KEY_RE = /price|mill|spread|cost|amount|money|fund|quota|limit|guide|prices|进价|单价|加价|金额|额度/i;
const ALLOW_KPI = ['ready', 'gross', 'sale', 'rate', 'turns', 'turnDays', 'outW', 'avgStock', 'beginW', 'endW', 'days', 'noAvgW'];
function walk(x, f, path) {
  path = path || '';
  if (Array.isArray(x)) { x.forEach((v, i) => walk(v, f, path + '[' + i + ']')); return; }
  if (x && typeof x === 'object') { Object.keys(x).forEach(k => { f('key', k, path + '.' + k); walk(x[k], f, path + '.' + k); }); return; }
  f('val', x, path);
}
// 键名：整包任何层级的价格类字段名，只要里面有内容就算漏（空数组、空对象、null 的占位键不算，如 prices:[]）
function scanKeys(data) {
  const hit = [];
  const empty = v => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
  (function rec(x, path) {
    if (Array.isArray(x)) { x.forEach((v, i) => rec(v, path + '[' + i + ']')); return; }
    if (x && typeof x === 'object') Object.keys(x).forEach(k => { if (KEY_RE.test(k) && !empty(x[k])) hit.push(path + '.' + k); rec(x[k], path + '.' + k); });
  })(data, '');
  return hit;
}
const QTY_KEY = /\.(pieces|totalPieces|weight|totalWeight|count|days|n|rows|inW|outW|[a-zA-Z]*W|[a-zA-Z]*Pieces|[a-zA-Z]*Count)(\[\d+\])*$/;
function scanVals(data, nums) {
  const want = new Set((nums || []).map(n => String(Number(n))));
  const hit = [];
  walk(data, (t, v, p) => {
    if (t !== 'val' || (typeof v !== 'number' && typeof v !== 'string')) return;
    if (QTY_KEY.test(p.replace(/\[\d+\]$/, ''))) return;   // 件数、吨数、天数一类数量键的值不拿来比价（加价 103 与「103 件」偶然相等，不算漏）
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[,，\s]/g, ''));
    if (Number.isFinite(n) && want.has(String(n))) hit.push(p + '=' + v);
  });
  return hit;
}
function scanKpi(data) {
  const kb = data && data.kpiBook;
  if (!kb) return { ok: true, extra: [] };
  const extra = Object.keys(kb).filter(k => ALLOW_KPI.indexOf(k) < 0);
  return { ok: !extra.length, extra: extra };
}
// 价格表、订单里要盯的数：单价、加价、逐行成本、逐单金额（取 ≥100 的数，免得把件数、吨数当价格误报）
function priceNums(prices, orders) {
  const s = new Set();
  const add = v => { const n = Number(v); if (Number.isFinite(n) && Math.abs(n) >= 100) s.add(Math.abs(n)); };
  (prices || []).forEach(p => { add(p.spread); (p.items || []).forEach(it => { add(it.mill); add(Number(it.mill || 0) + Number(p.spread || 0)); add(it.guide); add(it.price); }); });
  (orders || []).forEach(o => { ['totalSale', 'saleQuoteTotal', 'totalCost'].forEach(k => add(o[k])); (o.items || []).forEach(it => ['costPrice', 'costAmount', 'salePrice', 'saleAmount', 'quotePrice'].forEach(k => add(it[k]))); });
  return Array.from(s);
}
module.exports = { scanKeys, scanVals, scanKpi, priceNums, ALLOW_KPI, KEY_RE };
