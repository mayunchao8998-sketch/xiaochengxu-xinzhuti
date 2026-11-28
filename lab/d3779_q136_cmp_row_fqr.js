// -*- coding: utf-8 -*-
// 问136：四宫格比较行标签在上、数字在下各自单行；「怎么算的 ›」胶囊与提示条、下一块上下分开（8 的倍数）
const run = require('./_a7lib');
run('d3779 问136 比较行与胶囊', (rd, ok) => {
  const w = rd('pages/report/index.wxss'), x = rd('pages/report/index.wxml'), j = rd('pages/report/index.js');
  ok(/class="kdl" wx:if="\{\{item\.cmpL\}\}"/.test(x) && /class="kdv"/.test(x), '比较行拆成标签＋数字两段');
  ok(/\.kd \.kdl,\.kd \.kdv\{[^}]*display:block;[^}]*nowrap/.test(w), '两段各自单行不折');
  ok(/cmp: diff \? diff\.t : '', cmpL: sp\.l, cmpV: sp\.v/.test(j), 'cmp 原文保留，另给 cmpL／cmpV');
  const m = (w.match(/\.fqr\{ ?display:flex; ?justify-content:flex-end; ?margin:(\d+)rpx 0 (\d+)rpx;/) || []);
  ok(m[1] && +m[1] % 8 === 0 && +m[2] % 8 === 0 && +m[2] >= 24, '胶囊外边距 ' + m[1] + '／' + m[2] + 'rpx 走 8 网格，下方留 ≥24rpx');
  ok(/\.alert,\.pill\{[^}]*margin-top:0; ?margin-bottom:24rpx; ?min-height:88rpx/.test(w), '提示条下留 24rpx、热区 ≥88rpx');
}, [{ name: '胶囊下边距撤回', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('flex-end;margin:8rpx 0 24rpx;}', 'flex-end;margin:16rpx 32rpx 0;}') : t }]);
