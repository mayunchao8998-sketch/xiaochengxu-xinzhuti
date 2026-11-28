// -*- coding: utf-8 -*-
// d4906 问197-2：耗时分布汇总的算法钉死（分位、轮数分桶、慢题点名），并核 run276 真把每题往返毫秒记进了 rows[].ms。
// 末行「共 N 项，通过 M，失败 K」。反证：D4906_MUT=pct 把分位取错；=rounds 把 3 轮以上并进 2 轮 → 必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, 'aieval', 'latency.js'), 'utf8');
if (process.env.D4906_MUT === 'pct') src = src.replace('Math.ceil(q * b.length) - 1', 'Math.floor(q * b.length) - 1');
if (process.env.D4906_MUT === 'rounds') src = src.replace("k >= 3 ? '3+'", "k >= 9 ? '3+'");
const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports);
const L = m.exports;
let pass = 0, fail = 0; const ck = (n, ok) => { ok ? pass++ : fail++; console.log((ok ? '通过 ' : '失败 ') + n); };
const rows = [{ id: 'a', ms: [100] }, { id: 'b', ms: [100, 300] }, { id: 'c', ms: [200, 200, 600] }, { id: 'd', ms: [] }, { id: 'e', ms: [50, 50, 50, 50] }];
const s = L.summarize(rows);
ck('题数 5', s.n === 5);
ck('轮数分桶 0/1/2/3+ = 1/1/1/2', s.rounds['0'] === 1 && s.rounds['1'] === 1 && s.rounds['2'] === 1 && s.rounds['3+'] === 2);
ck('均轮数 10/5=2', s.roundsAvg === 2);
ck('整题毫秒 p50＝200（5 个数取第 3 个），最长 1000', s.totalMs.p50 === 200 && s.totalMs.max === 1000);
ck('单轮毫秒 p90＝300 或 600 之上取整规则（10 个数 p90＝第 9 个小到大）', s.perCallMs.p90 === 300);
ck('慢题点名：最慢是 c（3 轮 1000ms）', s.slowTop[0] === 'c#3轮1000ms');
ck('空卷不崩', L.summarize([]).n === 0 && L.summarize(null).line.indexOf('题数 0') === 0);
const r276 = fs.readFileSync(path.join(__dirname, 'aieval', 'run276.js'), 'utf8');
ck('run276 逐题记 ms 并出耗时行', /ms: LAT\.slice\(\)/.test(r276) && /latency\.js'\)\.summarize\(rows\)/.test(r276));
console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
if (fail) process.exit(1);
