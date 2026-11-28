// -*- coding: utf-8 -*-
// 问088 L252：功效分析——要分辨「提高 d 个百分点」至少要多少题，再定留出卷题量。只算数，不调模型。
//   node lab/aieval/tools/power.js [--p 0.85] [--delta 0.03] [--alpha 0.05] [--power 0.8]
// 口径：两次评测用不同题（独立样本、双侧）的保守算法：
//   n ＝ (z(1-α/2)+z(power))² × (p1(1-p1)+p2(1-p2)) ÷ (p2-p1)²     每份卷各要 n 题
// 同一批题配对比较时需要的题更少，但取决于题间相关，这里不假设，按保守算。
// 重采样（每题多跑几次）只压缩「模型自己的随机」，压不掉「题抽样」的方差，所以这里的 n 是题数，不是次数。
'use strict';
const fs = require('fs'), path = require('path');
// 标准正态分位（Acklam 近似，精度够用）
function zOf(p) {
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const lo = 0.02425, hi = 1 - lo; let q, r;
  if (p < lo) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > hi) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
// p1：现在的通过率；delta：想分辨的提高幅度（0.03＝3 个百分点）
function needN(p1, delta, alpha, power) {
  alpha = alpha == null ? 0.05 : alpha; power = power == null ? 0.8 : power;
  const p2 = Math.min(1, p1 + delta);
  if (!(p2 > p1) || p1 < 0) throw new Error('提高幅度必须是正数，且现在的通过率不能为负');
  const z = zOf(1 - alpha / 2) + zOf(power);
  return Math.ceil(z * z * (p1 * (1 - p1) + p2 * (1 - p2)) / ((p2 - p1) * (p2 - p1)));
}
function heldoutSize() {
  let n = 0;
  try { n += JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'heldout', 'cases.json'), 'utf8')).length; } catch (e) { }
  return n;
}
module.exports = { zOf, needN, heldoutSize };
if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const p = arg('p', 0.85), dl = arg('delta', 0.03), al = arg('alpha', 0.05), pw = arg('power', 0.8);
  const n = needN(p, dl, al, pw), have = heldoutSize();
  console.log('现在通过率 ' + Math.round(p * 100) + '%，要分辨提高 ' + Math.round(dl * 1000) / 10 + ' 个百分点（显著性 ' + al + '，把握度 ' + pw + '）：每份卷至少 ' + n + ' 题');
  console.log('现有留出卷 ' + have + ' 题：' + (have >= n ? '够' : '不够，差 ' + (n - have) + ' 题；分辨不了这么小的提高，要么扩卷、要么只宣布大幅度的提高'));
  for (const d2 of [0.05, 0.1, 0.2]) console.log('  参考：提高 ' + Math.round(d2 * 100) + ' 个百分点要 ' + needN(p, d2, al, pw) + ' 题');
}
