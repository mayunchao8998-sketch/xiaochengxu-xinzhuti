// -*- coding: utf-8 -*-
// 问548：价格走势半屏行距——定高 112rpx（有无涨跌同高）、数字与涨跌竖排间隔 8rpx、4pt 网格、热区 ≥ 88rpx；首屏 dp-row 不动。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram/pages/stock');
const wxml = fs.readFileSync(path.join(R, 'index.wxml'), 'utf8'), wxss = fs.readFileSync(path.join(R, 'index.wxss'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function judge(x, w) {
  const r = [];
  r.push(/<view class="dp-row dpt" wx:for="\{\{dpTrend\.rows\}\}"/.test(w));
  const m = x.match(/\.dp-row\.dpt\{([^}]*)\}/);
  r.push(!!m && /height:112rpx/.test(m[1]) && /min-height:112rpx/.test(m[1]));
  const c = x.match(/\.dp-row\.dpt \.dp-chg\{([^}]*)\}/);
  r.push(!!c && /margin-top:8rpx/.test(c[1]));
  return r;
}
const base = judge(wxss, wxml);
ok(base[0], '半屏行带 dpt 类'); ok(base[1], '行高定 112rpx（≥88、8 的倍数）'); ok(base[2], '数字与涨跌间隔 8rpx');
ok(/<view class="dp-row \{\{item\.chg \? 'hit' : ''\}\}" wx:for="\{\{dp\.rows\}\}"/.test(wxml), '首屏 dp-row 原样未动（只报不改）');
ok(!judge(wxss.replace('height:112rpx; min-height:112rpx', 'min-height:84rpx'), wxml)[1], '反证：回到 84rpx 照红');
ok(!judge(wxss.replace('.dp-row.dpt .dp-chg{ margin-top:8rpx;', '.dp-row.dpt .dp-chg{ margin-top:0;'), wxml)[2], '反证：间隔去掉照红');
ok(!judge(wxss, wxml.replace('dp-row dpt', 'dp-row'))[0], '反证：去掉 dpt 类照红');
console.log(bad ? '\n❌ d5921 红' : '\n✅ d5921 全过'); process.exit(bad ? 1 : 0);
