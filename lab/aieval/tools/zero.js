// -*- coding: utf-8 -*-
// 问088 L213：某题连续 3 次（轮）通过率都是 0，先查题和判分器，不先怪模型。
//   本工具列出这些题，并随每题附上它没过的检查项，给「训练分诊第一步」用（第 61 轮 rx08 按进价重裁就是这么查出来的）。
//   固定流程：①题面有没有写歪（吨按 3 位小数比，合理的数值表述不能被拒）；②判分器有没有误杀（判分加严时必留「误杀样例」）；③才轮到改模型侧示范。
//   只出名单，不改任何判分、不放宽。命令行：node aieval/tools/zero.js <结果目录 旧→新 …>，有 0% 题退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const ZERO_N = 3;
function zeros(runs) {
  const h = {}, why = {};
  runs.forEach(rows => {
    const by = {}; rows.forEach(r => { (by[r.id] = by[r.id] || []).push(r); });
    Object.keys(by).forEach(id => {
      if (by[id].some(r => r.pipe)) return;
      (h[id] = h[id] || []).push(by[id].some(r => r.pass));          // 这一轮有没有任何一次过
      const bad = []; by[id].forEach(r => (r.checks || []).forEach(c => { if (!c.ok && bad.indexOf(c.name) < 0) bad.push(c.name); }));
      why[id] = bad;
    });
  });
  return Object.keys(h).sort().filter(id => h[id].length >= ZERO_N && h[id].slice(-ZERO_N).every(x => !x)).map(id => ({ id: id, checks: why[id] }));
}
function line(z) {
  return z.length ? '长期 0% 的题 ' + z.length + ' 道，先查题和判分器：' + z.map(x => x.id + '（' + (x.checks.join('、') || '无失败项') + '）').join('；') : '没有连续 ' + ZERO_N + ' 轮 0% 的题';
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { ZERO_N, zeros, line, load };
if (require.main === module) {
  const ds = process.argv.slice(2);
  if (!ds.length) { console.log('用法：node aieval/tools/zero.js <结果目录 旧→新 …>'); process.exit(2); }
  const z = zeros(ds.map(load)); console.log(line(z)); process.exit(z.length ? 1 : 0);
}
