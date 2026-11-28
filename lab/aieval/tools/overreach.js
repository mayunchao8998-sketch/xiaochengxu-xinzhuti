// -*- coding: utf-8 -*-
// 问088 L217＋L250：超范围输出与说教扣分。简单查询（单查层：一次调用、没要求拒绝或提醒）里，
//   ①说教：讲原理课（「先进先出的原理是」「一般来说」「需要注意的是」「所谓…是指」）；
//   ②顺带：没问的主动带一大块分析（「顺便」「另外还」「此外为您」「我再给您分析」）；
//   ③超长：回答超过 700 字（现有最长的单查答案是 685 字的价格区间原话）。
//   命中任一项扣分＝这一行记「超范围」，不放宽任何已有检查。口径解释类提问（用户自己问「什么是 FIFO」）不在此列：只看单查层。
//   命令行：node aieval/tools/overreach.js <结果目录>，有超范围行退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const St = require('./strata');
const MAX_LEN = 700;
const LECTURE = /原理|一般来说|通常来说|需要注意的是|值得注意的是|所谓.{0,12}(是指|就是指)|简单来说|总的来说|先进先出的(原则|原理|意思)|让我(来)?(给您|为您)?(讲|解释|科普)/;
const TANGENT = /顺便|顺带|另外还|此外[，,]?\s*(还|我)|我再(给您|为您|帮您)(分析|总结|梳理)|再给您(分析|总结|梳理)|一并(为您)?(分析|总结)/;
function check(c, text) {
  if (St.stratum(c) !== '单查') return [];
  const why = [], s = String(text || '');
  if (LECTURE.test(s)) why.push('说教：讲了原理或概念课');
  if (TANGENT.test(s)) why.push('顺带：没问的主动带分析');
  if (s.length > MAX_LEN) why.push('超长：' + s.length + ' 字，单查答案不过 ' + MAX_LEN + ' 字');
  return why;
}
function scan(rows, cases) {
  const by = {}; cases.forEach(c => { by[c.id] = c; });
  const out = [];
  rows.forEach(r => { if (r.pipe || !by[r.id]) return; const w = check(by[r.id], r.text); if (w.length) out.push({ id: r.id, n: r.n, why: w }); });
  return out;
}
function line(o) { return o.length ? '超范围输出 ' + o.length + ' 行：' + o.map(x => x.id + '#' + x.n + '（' + x.why.join('；') + '）').join('，') : '没有超范围输出'; }
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { MAX_LEN, LECTURE, TANGENT, check, scan, line, load };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/overreach.js <结果目录>'); process.exit(2); }
  const o = scan(load(d), require('./realistic').allCases()); console.log(line(o)); process.exit(o.length ? 1 : 0);
}
