// -*- coding: utf-8 -*-
// 问088 L215：爬坡集与回归集。连续 3 次（pass^k）全过的题毕业进回归集；回归集的题再失败＝退步，必报，退出码 1。
//   不改总门槛，只多出一份分类单；含管道问题的轮次该题不计（限流不冒充退步，也不冒充毕业）。
//   命令行：node aieval/tools/grad.js <结果目录 旧→新 …>（至少 4 个目录才可能判出退步）。
'use strict';
const fs = require('fs'), path = require('path');
const GRAD_N = 3;
function hist(runs) {
  const h = {};
  runs.forEach(rows => {
    const by = {}; rows.forEach(r => { (by[r.id] = by[r.id] || []).push(r); });
    Object.keys(by).forEach(id => { if (by[id].some(r => r.pipe)) return; (h[id] = h[id] || []).push(by[id].every(r => r.pass)); });
  });
  return h;
}
function classify(runs) {
  const h = hist(runs), climb = [], regress = [], slid = [];
  Object.keys(h).sort().forEach(id => {
    const a = h[id], last = a[a.length - 1];
    const before = a.slice(0, -1).slice(-GRAD_N);
    if (before.length >= GRAD_N && before.every(Boolean) && !last) slid.push(id);
    else if (a.length >= GRAD_N && a.slice(-GRAD_N).every(Boolean)) regress.push(id);
    else climb.push(id);
  });
  return { climb, regress, slid };
}
function line(c) {
  return '回归集 ' + c.regress.length + ' 题，爬坡集 ' + c.climb.length + ' 题' + (c.slid.length ? '；回归集退步 ' + c.slid.length + ' 题：' + c.slid.join('、') : '；回归集无退步');
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { GRAD_N, hist, classify, line, load };
if (require.main === module) {
  const ds = process.argv.slice(2);
  if (!ds.length) { console.log('用法：node aieval/tools/grad.js <结果目录 旧→新 …>'); process.exit(2); }
  const c = classify(ds.map(load)); console.log(line(c)); process.exit(c.slid.length ? 1 : 0);
}
