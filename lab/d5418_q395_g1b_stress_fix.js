// -*- coding: utf-8 -*-
// 问395 G1b 385-16/17：钱块四格长数缩字号不出自身盒（.long；集采四格块已随 1184-03 删，原三条断言原文见 docs/问1184-03-演练退役清单-C组.md）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const rd = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  \u2705 ' : '  \u274c ') + m); };
// 二轮修1102 项10（问385-17）：同一行两格字号一致——本格或同行另一格超 10 字符就同缩（待核格跟着在库格缩）
const PAIRM = "v.cards[index % 2 ? index - 1 : index + 1]";
const chkM = w => w.includes('<view class="kv {{item.val.length > 10 || (' + PAIRM + ' && ' + PAIRM + ".val.length > 10) ? 'long' : ''}}\">{{item.val}}<text class=\"ku\"");
const w = rd('miniprogram/pages/report/index.wxml');
ok(chkM(w), '钱块四格：同一行两格同缩（问385-17 同口径）');
ok(!chkM(w.replace(' || (' + PAIRM + ' && ' + PAIRM + '.val.length > 10)', '')), '反证：钱块只看本格长度必红');
// 行为：按 wxml 同一口径算 集采长数帧 四格是否 long
const L = cs => cs.map((c, i) => c.length > 10 || (cs[i % 2 ? i - 1 : i + 1] !== undefined && cs[i % 2 ? i - 1 : i + 1].length > 10));
ok(JSON.stringify(L(['12,345,678.900', '12,345,678.900', '1,234,567.890', '98,765.432'])) === '[true,true,true,true]', '行为：在库长、待核 10 字符——待核同缩');
ok(JSON.stringify(L(['70.037', '88.120', '164.802', '0.000'])) === '[false,false,false,false]', '行为：短数四格都不缩');
ok(JSON.stringify(L(['12,345,678.900', '1.000', '2.000', '3.000'])) === '[true,true,false,false]', '行为：只缩长数所在那一行');
console.log(bad ? 'd5418 失败 ' + bad : 'd5418 全过 ' + n + ' 项'); process.exit(bad ? 1 : 0);
