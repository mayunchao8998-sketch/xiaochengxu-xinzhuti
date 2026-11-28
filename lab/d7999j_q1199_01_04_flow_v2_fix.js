// -*- coding: utf-8 -*-
// d7999j · 问1199-01～04：流水行照 V2 预览——吨数列定宽（名称右边界不随右列变）、无行首 ↗、回款／发票纯文字小标无圆点、已完成为吨数下小标签；list 与 list-tool 同
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  for (const p of ['list', 'list-tool']) {
    const wx = rd('pages/' + p + '/index.wxml'), css = rd('pages/' + p + '/index.wxss');
    ok(/\.bl-r\{[^}]*flex:none;/.test(css) && !/\.bl-r\{[^}]*width:\d+rpx;/.test(css), p + ' 01／06 吨数列不定宽（名称列让宽，照 V2）');
    ok(/\n\.shead\{display:flex;/.test(css), p + ' 06 .shead 选择器在（未被并进 .bead 选择器）');
    ok(/\.card\.bl-card\{[^}]*box-shadow:none !important;/.test(css), p + ' 06 流水卡无额外阴影');
    ok(/\.v2 \.bl-row,\.v2 \.bl-row:last-child\{border-bottom:none;\}/.test(css), p + ' 06 行底线去掉（卡片底不多一道线）');
    ok(/\.bl-party \.bl-ip\{[^}]*height:48rpx;[^}]*box-shadow:none;/.test(css), p + ' 06 分公司标签扁平小标（无阴影、矮一档）');
    ok(/\.bl-row \+ \.bl-row::after\{[^}]*left:32rpx;[^}]*height:1rpx;/.test(css) && !/\.bl-row \+ \.bl-row::before/.test(css), p + ' 07 行间线画在 ::after（::before 被全局按压反馈占用，不能再画线）');
    ok(/\.bl-unit\{[^}]*border-radius:24rpx;[^}]*background:rgb\(186,215,211\);/.test(css) && /\.bl-party \.bl-ip\{[^}]*border-radius:24rpx;[^}]*background:rgb\(186,215,211\);/.test(css), p + ' 08 分公司标签填色 rgb(186,215,211)、圆角 24rpx（照 V2）');
    ok(/\.bl-day\{[^}]*margin-top:88rpx;/.test(css) && /\.day-group:first-child \.bl-day\{margin-top:48rpx;\}/.test(css), p + ' 09 每个日期组上留白补 48rpx（非首组 88、首组 48）');
    ok(/\.page\{[^}]*padding:16rpx 32rpx calc\(168rpx \+ env\(safe-area-inset-bottom\)\);/.test(css), p + ' 10 末卡之后底部留白比旧值少 32rpx（200→168，照 V2）');
    ok(!/bl-ar/.test(wx) && !/\.bl-ar\b/.test(css), p + ' 02 无行首 ↗（bl-ar）');
    ok(!/bdot/.test(wx) && !/\.bdot\b/.test(css), p + ' 03 回款／发票小标无圆点');
    ok(/<view class="bead \{\{item\.dMoney\}\}"><text>回款<\/text><\/view>/.test(wx), p + ' 03 回款小标纯文字');
    ok(/\.bl-caps \.cap\{[^}]*padding:0 16rpx;[^}]*background:/.test(css), p + ' 04 已完成是吨数下的小标签（有底）');
    ok(/class="bl-w[^"]*"[\s\S]*class="bl-caps"[\s\S]*cap \{\{item\.stTone\}\}/.test(wx), p + ' 04 已完成在吨数之下');
  }
};
const sw = (n, f, a, b) => ({ name: n, fn: (file, s) => file === f ? s.split(a).join(b) : s });
run('d7999j 问1199-01～04', chk, [
  sw('吨数列加回定宽', 'pages/list/index.wxss', '.bl-r{text-align:right;flex:none;}', '.bl-r{text-align:right;flex:none;width:168rpx;}'),
  sw('行底线加回', 'pages/list/index.wxss', '.v2 .bl-row,.v2 .bl-row:last-child{border-bottom:none;}', '.v2 .bl-row{border-bottom:1rpx solid var(--line);}'),
  sw('分公司标签加回阴影', 'pages/list/index.wxss', 'border-radius:24rpx;background:rgb(186,215,211);box-shadow:none;}\n', 'border-radius:24rpx;background:rgb(186,215,211);box-shadow:var(--sh-float);}\n'),
  sw('行间线退回 ::before', 'pages/list/index.wxss', '.bl-row + .bl-row::after{content', '.bl-row + .bl-row::before{content'),
  sw('标签退回旧填色', 'pages/list/index.wxss', 'border-radius:24rpx;background:rgb(186,215,211);box-shadow:none;}\n', 'border-radius:12rpx;background:rgba(160,196,192,.30);box-shadow:none;}\n'),
  sw('首组上留白退回 0', 'pages/list-tool/index.wxss', '.day-group:first-child .bl-day{margin-top:48rpx;}', '.day-group:first-child .bl-day{margin-top:0;}'),
  sw('底部留白加回 32', 'pages/list-tool/index.wxss', 'padding:16rpx 32rpx calc(168rpx + env(safe-area-inset-bottom));', 'padding:16rpx 32rpx calc(200rpx + env(safe-area-inset-bottom));'),
  sw('加回箭头', 'pages/list/index.wxml', '<view class="bl-mid">', '<text class="bl-ar">↗</text><view class="bl-mid">'),
  sw('加回圆点', 'pages/list-tool/index.wxml', '<text>回款</text>', '<view class="bdot"></view><text>回款</text>'),
  sw('已完成去底', 'pages/list/index.wxss', '.bl-caps .cap{padding:0 16rpx;', '.bl-caps .cap{padding:0;')
]);
