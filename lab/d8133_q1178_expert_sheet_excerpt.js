// -*- coding: utf-8 -*-
// d8133 · 问1178 专家观点半屏：有摘录出大标题＋要点加粗＋摘录；没有摘录维持原样（照通过的预览）
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  const wx = rd('pages/prices/index.wxml'), css = rd('pages/prices/index.wxss'), ex = rd('pages/prices/expert.js');
  const sv = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/expert.js'), 'utf8');
  ok(/title: clean\(x\.title, TITLE_MAX\), excerpt: clean\(x\.excerpt, EXCERPT_MAX\)/.test(sv) && /EXCERPT_MAX = 500/.test(sv), '服务端 viewRow 带标题和摘录（摘录 ≤500 字，清洗）');
  ok(/title: it\.title \|\| '', excerpt: it\.excerpt \|\| ''/.test(ex), '客户端 viewOf 带标题和摘录');
  ok(/<view class="ex-ttl" wx:if="\{\{exSheet\.title && exSheet\.excerpt\}\}">\{\{exSheet\.title\}\}<\/view>\s*<view class="ex-rows">/.test(wx), '有摘录时大标题在三行信息之上');
  ok(/class="ex-full \{\{exSheet\.excerpt \? 'ex-sum' : ''\}\}">\{\{exSheet\.text\}\}/.test(wx) && /<view class="ex-ex" wx:if="\{\{exSheet\.excerpt\}\}">\{\{exSheet\.excerpt\}\}<\/view>/.test(wx), '要点加粗、摘录在后；无摘录不出摘录块');
  ok(/\.ex-ttl\{padding:8rpx 0 0;font-size:var\(--fs-4\);line-height:48rpx;font-weight:600;/.test(css), '大标题样式照预览');
  ok(/\.ex-full\.ex-sum\{padding:24rpx 0 0;font-weight:600;\}/.test(css), '要点样式照预览');
  ok(/\.ex-ex\{margin-top:16rpx;max-height:480rpx;overflow:hidden;padding-bottom:16rpx;font-size:var\(--fs-3\);line-height:48rpx;/.test(css), '摘录最多十行、行高 48rpx');
  ok(/\.ex-full\{padding:32rpx 16rpx 0;/.test(css), '无摘录时要点样式不变');
};
const sw = (n, f, a, b) => ({ name: n, fn: (file, s) => file === f ? s.split(a).join(b) : s });
run('d8133 问1178 专家观点半屏', chk, [
  sw('去掉大标题', 'pages/prices/index.wxml', 'class="ex-ttl"', 'class="ex-ttlX"'),
  sw('摘录无限高', 'pages/prices/index.wxss', 'max-height:480rpx;', ''),
  sw('客户端不带摘录', 'pages/prices/expert.js', "excerpt: it.excerpt || ''", "x: 1")
]);
