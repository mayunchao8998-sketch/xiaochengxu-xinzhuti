// -*- coding: utf-8 -*-
// 评测统计小工具（问088 L204 / L197 / L220 / L252 共用）。只做算术，不调模型。
'use strict';
const Z = 1.96;
const clamp01 = x => Math.max(0, Math.min(1, x));
// 通过率的 95% 区间：均值 ± 1.96×标准误（二项标准误 √(p(1-p)/n)）。n=0 返回 null
function interval(k, n) {
  if (!(n > 0)) return null;
  const p = k / n, se = Math.sqrt(p * (1 - p) / n);
  return { p, se, lo: clamp01(p - Z * se), hi: clamp01(p + Z * se), k, n };
}
const pct = x => Math.round(100 * x) + '%';
// 「13/20（区间 41%～85%）」；n=0 写「0/0」
function fmt(k, n) {
  const r = interval(k, n);
  return r ? k + '/' + n + '（区间 ' + pct(r.lo) + '～' + pct(r.hi) + '）' : '0/0';
}
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
function sd(a) { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); }
function se(a) { return a.length ? sd(a) / Math.sqrt(a.length) : 0; }
function corr(a, b) {
  const n = Math.min(a.length, b.length); if (n < 2) return null;
  const ma = mean(a.slice(0, n)), mb = mean(b.slice(0, n)); let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) * (a[i] - ma); sbb += (b[i] - mb) * (b[i] - mb); }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : null;   // 一边全相同＝没有相关系数
}
module.exports = { Z, interval, fmt, pct, mean, sd, se, corr };
