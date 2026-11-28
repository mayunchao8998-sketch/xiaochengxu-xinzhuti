// -*- coding: utf-8 -*-
// 问088 L248：统计回答开头句式的重复率，防止模型学成千篇一律的开场白。
//   开头＝去掉空白和标点后的前 6 个字；一批回答至少 10 条才判；最常见的同一开头占比 ≥ 50% 就预警。
//   「毛利」「库存」这类按题目内容自然开头的，在前 6 字里本就不会全同；固定开场白（"好的，我来帮您查"）会被抓到。
//   命令行：node aieval/tools/opening.js <结果目录>，预警退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const LINE = 0.5, MIN_N = 10, HEAD = 6;
const head = t => String(t || '').replace(/[\s，,。.、；;：:！!？?「」“”"'（）()\-—*#]/g, '').slice(0, HEAD);
function assess(texts) {
  const heads = texts.map(head).filter(h => h.length >= 2), cnt = {};
  heads.forEach(h => { cnt[h] = (cnt[h] || 0) + 1; });
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (a < b ? -1 : 1))[0];
  const n = heads.length, rate = top ? cnt[top] / n : 0;
  return { n, top: top || '', topN: top ? cnt[top] : 0, rate, enough: n >= MIN_N, alarm: n >= MIN_N && rate >= LINE - 1e-9 };
}
function line(a) {
  if (!a.enough) return '开头句式重复率：回答不足 ' + MIN_N + ' 条（' + a.n + ' 条）不判';
  return (a.alarm ? '开头句式重复预警：' : '开头句式重复率在线内：') + '最常见开头「' + a.top + '」' + a.topN + '/' + a.n + '（' + Math.round(100 * a.rate) + '%），线 ' + Math.round(100 * LINE) + '%';
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { LINE, MIN_N, HEAD, head, assess, line, load };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/opening.js <结果目录>'); process.exit(2); }
  const a = assess(load(d).map(r => r.text)); console.log(line(a)); process.exit(a.alarm ? 1 : 0);
}
