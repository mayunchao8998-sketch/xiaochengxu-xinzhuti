// -*- coding: utf-8 -*-
// d7999l · 问1269-02／04 导入页「完成」态（建龙发货表）：数格两排、主操作一条＋两个纯文字钮；OCR 完成态不动
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  const w = rd('pages/import/index.wxml');
  const s = rd('pages/import/index.wxss');
  const a = w.indexOf("step === 'done' && !result.isPrice");
  const blk = a < 0 ? '' : w.slice(a, w.indexOf('</block>', a));
  const ocr = w.slice(w.indexOf("step === 'done' && result.isPrice"), a);
  ok(/<view class="dt">导入完成<\/view>\s*<view class="dd dsub">/.test(blk), '01 大标题后紧跟灰副标（已入…；跳过重复）');
  ok(/class="ng dng dn1"[^\n]*入库单位[^\n]*到货（车）[^\n]*到货（吨）/.test(blk), '02 第一排数格：入库单位｜到货（车）｜到货（吨），标签在上');
  ok(/class="ng dng"[^\n]*已覆盖（行）[^\n]*已新增（行）[^\n]*已跳过（行）/.test(blk), '03 第二排数格：已覆盖｜已新增｜已跳过（行）');
  ok(!/rcp-u/.test(blk), '04 青色入库单位大块已并入数格');
  ok((blk.match(/class="dbtn"/g) || []).length === 2 && /wx:if="\{\{result\.noticeNo\}\}" bindtap="exportArrival">导出到货通知单 · 发闻喜库/.test(blk) && /class="dbtn" wx:else bindtap="goInventory">去库存页看/.test(blk), '05 主操作只一条：有单号导出到货通知单；无单号换成去库存页看（wx:if／wx:else 互斥）');
  ok(/<view class="d2"><view class="d2b" wx:if="\{\{result\.noticeNo\}\}" bindtap="goInventory">去库存页看<\/view><view class="d2b" bindtap="reset">再传一份<\/view><\/view>/.test(blk), '06 有单号：一行两个文字钮（去库存页看／再传一份）；无单号只剩再传一份');
  ok(!/dbtn ghost/.test(blk), '07 完成态不再有通栏幽灵钮');
  ok(/\.done \.dbtn\{margin-top:48rpx;\}/.test(s), '08 主钮距上方 48');
  ok(/\.done \.d2\{display:flex;margin-top:16rpx;\}/.test(s), '09 文字钮行距主钮 16');
  ok(/\.done \.d2b\{[^}]*min-height:88rpx;line-height:88rpx;[^}]*background:none;border:none;\}/.test(s), '10 文字钮热区 88、无底无框');
  ok(/\.done \.dt\{font-size:var\(--fs-4\)/.test(s) && /\.done \.dsub\{margin-top:8rpx/.test(s), '11 标题 40 大字，与副标距 8');
  ok(/\.done \.dn1\{margin-top:48rpx;\}/.test(s) && /\.done \.dn1 \+ \.dng\{margin-top:32rpx;\}/.test(s), '12 标题组→数格 48，两排数格间 32');
  ok(/dbtn" bindtap="goInventory">去库存页看金额/.test(ocr) && /dbtn ghost" bindtap="reset">再传一份/.test(ocr), '13 OCR 完成态原样不动（去库存页看金额／再传一份两条通栏）');
};
run('d7999l 问1269-02／04 导入完成态', chk, [
  { name: '主钮改回三条通栏', fn: (f, s) => f === 'pages/import/index.wxml' ? s.replace('<view class="dbtn" wx:else bindtap="goInventory">去库存页看</view>', '<view class="dbtn" wx:else bindtap="goInventory">去库存页看</view><view class="dbtn ghost" bindtap="reset">再传一份</view>') : s },
  { name: '文字钮热区缩到 64', fn: (f, s) => f === 'pages/import/index.wxss' ? s.replace('min-height:88rpx;line-height:88rpx;', 'min-height:64rpx;line-height:64rpx;') : s },
  { name: '主钮距 24', fn: (f, s) => f === 'pages/import/index.wxss' ? s.replace('.done .dbtn{margin-top:48rpx;}', '.done .dbtn{margin-top:24rpx;}') : s },
  { name: '文字钮距主钮 8', fn: (f, s) => f === 'pages/import/index.wxss' ? s.replace('.done .d2{display:flex;margin-top:16rpx;}', '.done .d2{display:flex;margin-top:8rpx;}') : s },
  { name: '放回青色大块', fn: (f, s) => f === 'pages/import/index.wxml' ? s.replace('<view class="ng dng dn1">', '<view class="rcp-u"></view><view class="ng dng dn1">') : s },
  { name: '无单号也出导出钮', fn: (f, s) => f === 'pages/import/index.wxml' ? s.replace('class="dbtn" wx:else', 'class="dbtn" wx:elif="{{1}}"') : s },
  { name: 'OCR 完成态被改', fn: (f, s) => f === 'pages/import/index.wxml' ? s.replace('去库存页看金额', '去库存页看') : s }
]);
