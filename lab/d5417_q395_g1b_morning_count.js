// -*- coding: utf-8 -*-
// 问395 G1b：晨会数格里计数（张、笔、单、车）不带小数、满千加千分位；吨、万元仍 3 位、元 2 位
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), assert = require('assert');
const P = path.join(__dirname, '..', 'cloudfunctions/ai/morning.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
function load(src) { const m = { exports: {} }; const dir = path.dirname(P); new Function('module', 'exports', 'require', src)(m, m.exports, r => require(r.startsWith('.') ? path.join(dir, r) : r)); return m.exports; }
const src = fs.readFileSync(P, 'utf8');
const chk = mod => {
  const c = mod.cellsOf({ table: [{ 出库单: '1234.0', 单: 3, 张: '3.0', '销售吨（吨）': '123456.789', '毛利（万元）': '1247.42' }] }, '晨');
  const v = k => (c.cells.find(x => x.label === k) || {}).value;
  return v('出库单') === '1,234' && v('晨（单）') === '3' && v('晨（张）') === '3' && v('销售吨（吨）') === '123,456.789' && v('毛利（万元）') === '1,247.420';
};
ok(chk(load(src)), '计数无小数、满千分位；吨万元 3 位带千分位');
ok(!chk(load(src.replace(/    if \(\/\^-\?\\d\+\(\\\.0\+\)\?\$\/\.test\(sv\)[^\n]*\n/, ''))), '反证：去掉计数整数化必红');
console.log(bad ? 'd5417 失败 ' + bad : 'd5417 全过 ' + n + ' 项'); process.exit(bad ? 1 : 0);
