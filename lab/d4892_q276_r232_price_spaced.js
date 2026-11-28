// -*- coding: utf-8 -*-
// d4892 问276 R232（问308 瘦身：出口 dayFix／priceFix 已删，此处只剩判分两项）：判分不把「3300/3320」拆成 33、20；3,300.00 与 3300 按数值同数。
// 反证：D4892_MUT=oldgrade 退回旧判分正则 → ①红。
const fs = require('fs'), path = require('path');
let bad = 0;
const t = (n, c, w) => { if (c) console.log('  ✓ ' + n); else { bad++; console.log('  ✗ ' + n + (w ? '  ' + w : '')); } };
let g;
if (process.env.D4892_MUT === 'oldgrade') {
  const src = fs.readFileSync(path.join(__dirname, 'aieval', 'grade276.js'), 'utf8').replace('(?<![\\d.,])\\d{1,2}[-/]\\d{1,2}(?![\\d.,])', '\\d{1,2}[-/]\\d{1,2}');
  const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, q => require(q.charAt(0) === '.' ? path.join(__dirname, 'aieval', q) : q), path.join(__dirname, 'aieval')); g = m.exports;
} else g = require('./aieval/grade276.js');
const item = { id: 'x', q: '看售价', exp: { tools: ['getPrice'] } };
const r = g.grade(item, { text: '售价 3300/3320 元/吨', calls: [{ name: 'getPrice', args: {} }], toolOut: ['3300 3320'] });
const nm = r.checks.find(x => x.k === 'number');
t('① 判分不把「3300/3320」拆成 33、20（工具里有 3300、3320 时通过，且不报 33／20）', nm.ok && !/33、|20/.test(nm.why), nm.why);
const r2 = g.grade(item, { text: '售价 3300/3320 元/吨', calls: [{ name: 'getPrice', args: {} }], toolOut: ['3,300.00 3,320.00'] });
const n2 = r2.checks.find(x => x.k === 'number');
t('② 判分按数值比，3,300.00 与 3300 同数', n2.ok, n2.why);
console.log(bad ? `❌ d4892 有 ${bad} 处不对` : '✅ d4892 全部通过');
process.exit(bad ? 1 : 0);
