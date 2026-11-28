// -*- coding: utf-8 -*-
// d7917 · 问1093-07（AI 半边）：p162 报告核数不再认「平均成本」列（口径一律 FIFO，不出平均成本这个指标）。
//   反证：把那一行加回去 → 本演练变红。
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'p162.js');
const check = src => !/name === '平均成本'/.test(src) && /name === '平均售价'/.test(src);
const s = fs.readFileSync(SRC, 'utf8');
const green = check(s);
const added = s.replace("  return null;\n}\n// 周报现算快照", "  if (name === '平均成本') return t.q > 0 ? { v: t.cogs / t.q * 10, f: 'cost' } : null;\n  return null;\n}\n// 周报现算快照");
const red = added !== s && !check(added);
console.log((green ? '  ✓ ' : '  ✗ ') + 'p162.colOf 没有「平均成本」列');
console.log((red ? '  ✅ ' : '  ❌ ') + '反证：加回「平均成本」那一行 → 变红');
console.log(green && red ? '✅ 全部通过（含反证）' : '❌ 失败');
process.exit(green && red ? 0 : 1);
