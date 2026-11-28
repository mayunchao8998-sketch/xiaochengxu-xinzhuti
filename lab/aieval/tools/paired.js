// -*- coding: utf-8 -*-
// 问088 L220：改前改后在同一批题上逐题配对，报差值、标准误、相关系数，不比总分。
//   node lab/aieval/tools/paired.js 改前/results.jsonl 改后/results.jsonl
// 每题得分＝该题各次里通过的比例；只比两边都有的题；管道错（pipe）的行不算。
// 退出码：0 正常；2 用法错；没有共同题时 2。本脚本只读结果、不调模型。
'use strict';
const fs = require('fs');
const ST = require('./stats');
const baseId = id => String(id).replace(/[#@].*$/, '');
function scores(rows) {
  const by = new Map();
  rows.forEach(r => { if (r.pipe || r.error) return; const id = baseId(r.id); if (!by.has(id)) by.set(id, []); by.get(id).push(r.pass === true ? 1 : 0); });
  const out = new Map(); by.forEach((v, id) => out.set(id, ST.mean(v)));
  return out;
}
function compare(rowsA, rowsB) {
  const a = scores(rowsA), b = scores(rowsB), ids = [...a.keys()].filter(id => b.has(id)).sort();
  const xa = ids.map(id => a.get(id)), xb = ids.map(id => b.get(id)), d = ids.map((id, i) => xb[i] - xa[i]);
  const m = d.length ? ST.mean(d) : 0, se = ST.se(d);
  return {
    n: ids.length, onlyBefore: [...a.keys()].filter(id => !b.has(id)).length, onlyAfter: [...b.keys()].filter(id => !a.has(id)).length,
    ids, before: xa, after: xb, diff: d, meanDiff: m, se: se, lo: m - ST.Z * se, hi: m + ST.Z * se, corr: ST.corr(xa, xb),
    better: ids.filter((id, i) => d[i] > 0), worse: ids.filter((id, i) => d[i] < 0)
  };
}
// L221：同一场景的多种问法（错别字、口语改写）不是独立样本，按场景聚类算标准误。
//   场景名：用例自带 scene，或 sceneOf(id) 给；缺省把编号末尾的「-数字／-v数字／字母后缀」去掉，同前缀算一个场景
const defaultScene = id => String(id).replace(/[-_]?v?\d+$/, '').replace(/-[a-z]$/, '') || String(id);
function cluster(r, sceneOf) {
  const f = sceneOf || defaultScene, by = new Map();
  r.ids.forEach((id, i) => { const s = f(id); if (!by.has(s)) by.set(s, []); by.get(s).push(r.diff[i]); });
  const means = [...by.values()].map(v => ST.mean(v)), g = means.length;
  const se = ST.se(means);   // 每个场景一个点：场景均值的标准误
  return { scenes: g, se, lo: r.meanDiff - ST.Z * se, hi: r.meanDiff + ST.Z * se, byScene: Object.fromEntries(by) };
}
// L197：小差距不当真。两次评测平均差在 3 分以内（0.03）当噪声；区间（取聚类后的更宽者）跨过 0 也不据此改守则。
//   （20 题的卷一题就占 5 分，一题之差本来就超过 3 分，所以看区间这一道才是主要把关）
const NOISE = 0.03;
function verdict(r, cl) {
  const lo = Math.min(r.lo, cl ? cl.lo : r.lo), hi = Math.max(r.hi, cl ? cl.hi : r.hi);
  if (Math.abs(r.meanDiff) <= NOISE + 1e-12) return { noise: true, text: '平均差 ' + f3(r.meanDiff) + ' 在 3 分以内，当噪声，不据此改守则' };
  if (lo <= 0 && hi >= 0) return { noise: true, text: '平均差 ' + f3(r.meanDiff) + ' 但区间 ' + f3(lo) + '～' + f3(hi) + ' 跨过 0，当噪声，不据此改守则' };
  return { noise: false, text: '平均差 ' + f3(r.meanDiff) + '，区间 ' + f3(lo) + '～' + f3(hi) + ' 不跨 0，可以作为证据' };
}
const f3 = x => x === null || x === undefined ? '无' : (Math.round(x * 1000) / 1000).toFixed(3);
function line(r) {
  return '配对 ' + r.n + ' 题：平均差 ' + f3(r.meanDiff) + '，标准误 ' + f3(r.se) + '，95% 区间 ' + f3(r.lo) + '～' + f3(r.hi) + '，改前改后相关系数 ' + f3(r.corr) + '；变好 ' + r.better.length + ' 题，变差 ' + r.worse.length + ' 题';
}
const readRows = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
module.exports = { verdict, NOISE, cluster, defaultScene, compare, scores, line, baseId, readRows };
if (require.main === module) {
  const [fa, fb] = process.argv.slice(2);
  if (!fa || !fb) { console.error('用法：node lab/aieval/tools/paired.js 改前/results.jsonl 改后/results.jsonl'); process.exit(2); }
  const r = compare(readRows(fa), readRows(fb));
  if (!r.n) { console.log('没有两边都有的题'); process.exit(2); }
  r.worse.forEach(id => console.log('变差：' + id));
  console.log(line(r));
  const cl = cluster(r);
  console.log('按场景聚类：' + cl.scenes + ' 个场景，标准误 ' + f3(cl.se) + '，95% 区间 ' + f3(cl.lo) + '～' + f3(cl.hi) + (cl.scenes < r.n ? '（同场景的改写题不当独立样本）' : ''));
  console.log('判断：' + verdict(r, cl).text);
}
