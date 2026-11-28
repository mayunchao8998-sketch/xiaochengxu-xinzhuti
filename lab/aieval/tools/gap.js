// -*- coding: utf-8 -*-
// 问088 L256：自动算训练卷与留出卷的通过率差距，超线就出预警行（第 61 轮坐实过拟合）。
//   通过率＝pass^k：同一题所有次数都过才算过；含管道问题的题不进分母（不让限流冒充过拟合）。
//   线：差距 ≥ 15 个百分点（噪声线 3 分的 5 倍）；任一边不足 10 题不判。
//   命令行：node aieval/tools/gap.js <训练卷结果目录> <留出卷结果目录>，预警时退出码 1。预警行可原样贴台账顶行。
'use strict';
const fs = require('fs'), path = require('path');
const GAP_LINE = 0.15, MIN_N = 10;
function rate(rows) {
  const by = {}; rows.forEach(r => { (by[r.id] = by[r.id] || []).push(r); });
  const ids = Object.keys(by).filter(id => !by[id].some(r => r.pipe));
  return { n: ids.length, k: ids.filter(id => by[id].every(r => r.pass)).length, skipped: Object.keys(by).length - ids.length };
}
function assess(trainRows, heldRows) {
  const t = rate(trainRows), h = rate(heldRows);
  if (t.n < MIN_N || h.n < MIN_N) return { alarm: false, enough: false, t, h, gap: null };
  const gap = t.k / t.n - h.k / h.n;
  return { alarm: gap >= GAP_LINE - 1e-9, enough: true, t, h, gap };
}
const pc = x => Math.round(100 * x) + '%';
function line(a) {
  if (!a.enough) return '训练卷与留出卷差距：样本不足（训练 ' + a.t.n + ' 题，留出 ' + a.h.n + ' 题，各需 ' + MIN_N + ' 题）不判';
  const body = '训练卷 ' + a.t.k + '/' + a.t.n + '（' + pc(a.t.k / a.t.n) + '），留出卷 ' + a.h.k + '/' + a.h.n + '（' + pc(a.h.k / a.h.n) + '），差距 ' + Math.round(100 * a.gap) + ' 分，线 ' + Math.round(100 * GAP_LINE) + ' 分';
  return (a.alarm ? '过拟合预警：' : '训练卷与留出卷差距在线内：') + body;
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { GAP_LINE, MIN_N, rate, assess, line, load };
if (require.main === module) {
  const [a, b] = process.argv.slice(2);
  if (!a || !b) { console.log('用法：node aieval/tools/gap.js <训练卷结果目录> <留出卷结果目录>'); process.exit(2); }
  const r = assess(load(a), load(b)); console.log(line(r)); process.exit(r.alarm ? 1 : 0);
}
