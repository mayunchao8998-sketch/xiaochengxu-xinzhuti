// d1649 · F1 路 9（P109）：导出成功戳数格里单位和数字的间距照定稿（exportsign-现在改后：.c9 .v u{margin-left:2px}）＝ 4rpx
const F = require('./_f1x');
const S = 'miniprogram/pages/pickup-tool/exportsign/index.wxss';
const gap = s => { const m = s.match(/\.cu\s*\{[^}]*margin-left:\s*(\d+)rpx/); return m ? Number(m[1]) : -1; };
console.log('【d1649】导出成功戳：单位间距 2px（4rpx）');
F.three('.cu 间距', [S], m => gap(m[S]) === 4, { [S]: s => s.replace(/(\.cu\s*\{[^}]*margin-left:)4rpx/, '$114rpx') });
F.done('d1649');
