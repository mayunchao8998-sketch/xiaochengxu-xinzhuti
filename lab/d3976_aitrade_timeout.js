// 问197-7：aitrade 云函数的 SDK 单次请求超时不得回到默认 15 秒（同 d3970 对 ai 的守卫）。
// llm.js 的 TIMEOUT_MS 与 cloud.init timeout 对齐且不超过它，也不超过总预算 BUDGET_MS。
'use strict';
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '../cloudfunctions/aitrade/');
const src = fs.readFileSync(dir + 'index.js', 'utf8');
const llm = fs.readFileSync(dir + 'llm.js', 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '通过 ' : '失败 ') + m); if (!c) bad++; };
const inits = src.match(/cloud\.init\(\{[^)]*\}\)/g) || [];
ok(inits.length === 1, 'aitrade/index.js 只有一处 cloud.init（实有 ' + inits.length + '）');
const t = Number(((inits[0] || '').match(/timeout:\s*(\d+)/) || [])[1] || 0);
const b = Number(((llm.match(/const BUDGET_MS = (\d+);/) || [])[1]) || 0);
const l = Number(((llm.match(/const TIMEOUT_MS = (\d+);/) || [])[1]) || 0);
ok(t >= 30000, 'SDK 单次超时 ≥30 秒（实有 ' + t + '）');
ok(l > 0 && l <= t, 'llm.js TIMEOUT_MS 不超过 SDK 超时（' + l + ' ≤ ' + t + '）');
ok(b > 0 && t <= b && l <= b, 'SDK 超时与 TIMEOUT_MS 不超过总预算 BUDGET_MS（' + t + '／' + l + ' ≤ ' + b + '）');
ok(l >= 30000, 'llm.js TIMEOUT_MS ≥30 秒，没退回 20 秒');
console.log(bad ? 'd3976 失败 ' + bad + ' 项' : 'd3976 全部通过');
process.exit(bad ? 1 : 0);
