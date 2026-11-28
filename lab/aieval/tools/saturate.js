// -*- coding: utf-8 -*-
// 问088 L205：饱和监控。某一卷连续 3 次通过率（pass^k，管道题不计）都是 100% 且不少于 10 题，就标「饱和」：
//   这一卷再过不算进步证据，要补难题。只出提示行，不改任何门槛；有饱和卷退出码 1。
//   命令行：node aieval/tools/saturate.js <结果目录 旧→新 …>
'use strict';
const fs = require('fs'), path = require('path');
const SAT_N = 3, MIN_Q = 10;
function perSet(rows) {
  const by = {}; rows.forEach(r => { const s = r.set || 'dev'; ((by[s] = by[s] || {})[r.id] = by[s][r.id] || []).push(r); });
  const out = {};
  Object.keys(by).forEach(s => {
    const ids = Object.keys(by[s]).filter(id => !by[s][id].some(r => r.pipe));
    out[s] = { n: ids.length, k: ids.filter(id => by[s][id].every(r => r.pass)).length };
  });
  return out;
}
function assess(runs) {
  const ps = runs.map(perSet), sets = {};
  ps.forEach(p => Object.keys(p).forEach(s => { sets[s] = 1; }));
  return Object.keys(sets).sort().map(s => {
    const tail = ps.map(p => p[s]).filter(Boolean).slice(-SAT_N);
    const full = tail.length >= SAT_N && tail.every(x => x.n >= MIN_Q && x.k === x.n);
    return { set: s, saturated: full, runs: tail.length, last: tail.length ? tail[tail.length - 1] : null };
  });
}
function line(a) {
  const sat = a.filter(x => x.saturated);
  if (!sat.length) return '无饱和卷（' + a.map(x => x.set + ' ' + (x.last ? x.last.k + '/' + x.last.n : '无数据')).join('，') + '）';
  return '饱和卷：' + sat.map(x => x.set + ' ' + x.last.k + '/' + x.last.n).join('，') + '，连续 ' + SAT_N + ' 次满分，再过不算进步证据，要补难题';
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { SAT_N, MIN_Q, perSet, assess, line, load };
if (require.main === module) {
  const ds = process.argv.slice(2);
  if (!ds.length) { console.log('用法：node aieval/tools/saturate.js <结果目录 旧→新 …>'); process.exit(2); }
  const a = assess(ds.map(load)); console.log(line(a)); process.exit(a.some(x => x.saturated) ? 1 : 0);
}
