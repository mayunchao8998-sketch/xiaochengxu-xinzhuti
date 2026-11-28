// 问197：ai 云函数的 SDK 单次请求超时不得回到默认 15 秒。
// 根因：node-sdk init 取 timeout||15000，cloudbase 通道 generateText 不接单次 timeout，混元一步慢过 15 秒即 request timeout（真机 E-6S8W 等两次各约 15 秒失败）。
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
const llm = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/llm.js'), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '通过 ' : '失败 ') + m); if (!c) bad++; };
const inits = src.match(/cloud\.init\(\{[^)]*\}\)/g) || [];
ok(inits.length === 1, 'ai/index.js 只有一处 cloud.init（实有 ' + inits.length + '）');
const m = (inits[0] || '').match(/timeout:\s*(\d+)/);
const t = m ? Number(m[1]) : 0;
const b = Number(((llm.match(/const BUDGET_MS = (\d+);/) || [])[1]) || 0);
ok(t >= 30000, 'SDK 单次超时 ≥30 秒（实有 ' + t + '）');
ok(b > 0 && t <= b, 'SDK 单次超时不超过总预算 BUDGET_MS（' + t + ' ≤ ' + b + '）');
console.log(bad ? 'd3970 失败 ' + bad + ' 项' : 'd3970 全部通过');
process.exit(bad ? 1 : 0);
