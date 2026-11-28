// -*- coding: utf-8 -*-
// d7406 问1052-14：import 页热区 96、plan 页间距落 8 的倍数、热区补偿负边距与内边距成对且热区≥88
const fs = require('fs');
let bad = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; }
const imp = fs.readFileSync('miniprogram/pages/import/index.wxss', 'utf8');
const pl = fs.readFileSync('miniprogram/pages/plan/index.wxss', 'utf8');
ok(!/(?:height|min-height|line-height)\s*:\s*92rpx/.test(imp), 'import 页没有 92rpx 的高度');
// 问1052-25：.pd／.plink 的 96 被 .gcap 的 88rpx 盖掉、零效果，已删；热区高度只认 .gcap 的 88（≥88）
const pdBlocks = imp.match(/\.(?:pd|plink)\s*\{[^}]*\}/g) || [];
ok(pdBlocks.length >= 2 && !pdBlocks.some(b => /(?:^|[;{\s])(?:height|line-height)\s*:/.test(b)), 'import .pd／.plink 不再带被 .gcap 盖掉的高度／行高');
ok(/\.gcap\s*\{[^}]*height:\s*88rpx/.test(fs.readFileSync('miniprogram/app.wxss', 'utf8') + imp), '.gcap 高 88rpx（热区≥88）');
ok(!/\.rgs\{[^}]*margin-right:12rpx/.test(pl), 'plan .rgs 间距不是 12');
const del = pl.match(/\.cbrow-top \.pdel\{ padding:[^}]*\}/);
ok(!!del && /padding:24rpx 32rpx; margin:-24rpx -24rpx;/.test(del[0]), 'plan .pdel 内边距 24/32、负边距 -24 成对');
const own = pl.match(/\.pfix \.ownpick\{[^}]*\}/);
ok(!!own && /padding:24rpx 16rpx; margin:-24rpx -16rpx;/.test(own[0]), 'plan .ownpick 内边距与负边距成对（热区纵向只增不减）');
ok(!/\.pkdv\{ margin-top:4rpx/.test(pl) && !/\.numunit\{ margin:0 0 4rpx/.test(pl), 'plan .pkdv／.numunit 间距 8');
console.log(bad ? 'd7406 未通过：' + bad + ' 项' : '结果：✅ 全部通过');
process.exit(bad ? 1 : 0);
