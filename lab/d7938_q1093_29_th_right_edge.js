// -*- coding: utf-8 -*-
// 问1184-03：删集采只看吨块后表头只剩「按规格」「谁卖的」两行，故数量判据由 ≥3 改为恰好 2。
// 问1093-29（问962）：经营报告「按规格」「谁卖的」两表，表头文字右缘对齐数字右缘。表头以全角「）」收尾，字形右侧留白约 0.64 字宽（出图量尺：375 下表头比数字短 15.4rpx），用负边距抵掉。
// 反证：MUT=1 去掉负边距，应变红。 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d7938_q1093_29_th_right_edge.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram') + '/';
let s = fs.readFileSync(R + 'pages/report/index.wxss', 'utf8');
if (process.env.MUT === '1') s = s.replace(/\n\.tr\.th \.c\{position:relative;left:\.64em;\}[^\n]*/, '');
let bad = 0, total = 0;
const ok = (c, m) => { total++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
console.log('【d7938】问1093-29 两表表头右缘对齐数字右缘' + (process.env.MUT === '1' ? '（反证）' : ''));
ok(/\.tr\.th \.c\{position:relative;left:\.64em;\}/.test(s), '表头数列右移 0.64em（relative，抵全角「）」右侧留白）');
ok(/\.tr\.th \.c1\{margin-left:\.64em;\}/.test(s), '表头末列让出 0.64em，列间距仍 ≥16rpx（d3707 不放宽）');
ok(/\.c\{[^}]*text-align:right/.test(s), '表头与数据行同列同为右对齐');
const w = fs.readFileSync(R + 'pages/report/index.wxml', 'utf8');
const ths = w.match(/<view class="tr th">[^\n]*<\/view>/g) || [];
ok(ths.length === 2 && ths.every(t => (t.match(/<text class="c">([^<]*)<\/text>/g) || []).every(x => /）<\/text>$/.test(x))), '所有表头数列都以「）」收尾（负边距按此量定；换了写法要重量）');
console.log(bad ? '\n❌ d7938 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7938 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
