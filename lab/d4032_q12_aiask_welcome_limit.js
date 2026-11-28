// -*- coding: utf-8 -*-
// d4032 · 问12（10-31）pages/aiask：
//   ask01 欢迎页照问205-69／问207 定稿（推荐行无图标、无四个快捷钮、无上一问钮）；
//   ask14 次数用完提示：回答区已写同一句时顶部条不再重复（limitDup 门），无回答区时顶部条仍是唯一提示。
//   反证：图标／快捷钮／hasq／prevb 回写、limitDup 门去掉、重置去掉，都必须变红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0, total = 0;
const ok = (c, m, sink) => { total++; if (!c) sink.push(m); };
function check(R) {
  const bad = [];
  const wx = R('pages/aiask/index.wxml'), ss = R('pages/aiask/index.wxss'), js = R('pages/aiask/index.js');
  ok(!/class="ci cic-|cic-\{\{/.test(wx), '推荐行又带图标 .ci', bad);
  // 2026-11-16 问1104-33 重钉：问942（fca337fda）把「试着问问」.w7try／.w7cap 整块换成首屏循环滚动的 .chips.tk；判据不变（推荐行无图标）且加严：块必须取得到、块内不许有任何图标
  const tb = (wx.match(/<view class="chips tk"[\s\S]*?<view class="sgent"/) || [''])[0];
  ok(tb.length > 0 && !/w7ic|class="ci |cic-/.test(tb), '推荐行（.chips.tk 循环滚动块）又带图标（或块丢了）', bad);
  ok(!/class="quick"|class="qp qk-/.test(wx), 'wxml 又出快捷钮', bad);
  ok(!/hasq/.test(wx) && !/\.hasq/.test(ss), '又有 hasq 抬高类', bad);
  ok(!/\.quick\b|\.qk-|\.cic-|\.chip \.ci\b/.test(ss), 'wxss 残留快捷钮／图标规则', bad);
  ok(!/prevb|previ/.test(wx) && !/prevTap/.test(js), '输入条又有上一问钮', bad);
  ok(!/CHIP_IC|chipIc/.test(js), 'js 又按关键词给推荐行图标', bad);
  ok(/tkRows: 3/.test(js) && /wx:for="\{\{tkList\}\}"/.test(wx), '欢迎推荐行不是三行循环滚动（问942 现行：tkRows 3 + tkList）', bad);
  ok(/class="quotatip" wx:elif="\{\{usedUp && !limitDup\}\}"/.test(wx), '顶部次数条缺 limitDup 门', bad);
  ok(/usedUp: true, limitDup: true/.test(js), '回答区写次数句时没置 limitDup', bad);
  ok((js.match(/limitDup: false/g) || []).length >= 4, '换身份／无痕／新对话／初值没重置 limitDup', bad);
  return bad;
}
const bad0 = check(real);
bad0.forEach(m => { fails++; console.log('❌ ' + m); });
console.log('aiask 欢迎页与次数提示检查：' + (bad0.length ? '红 ' + bad0.length : '全绿'));
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const W = 'pages/aiask/index.wxml', S = 'pages/aiask/index.wxss', J = 'pages/aiask/index.js';
const CP = [
  ['回写推荐行图标', mut(W, s => s.replace('<view class="chip" wx:for="{{tkList}}"', '<view class="ci cic-{{item.ic}}"></view><view class="chip" wx:for="{{tkList}}"'))],
  ['试着问问块内回写入口图标', mut(W, s => s.replace('<text class="cl">', '<view class="w7ic w7ic-box"></view><text class="cl">'))],
  ['回写快捷钮', mut(W, s => s.replace('<view class="aigen">', '<scroll-view class="quick" scroll-x></scroll-view><view class="aigen">'))],
  ['回写 hasq', mut(W, s => s + '\n<view class="page hasq"></view>')],
  ['回写 quick 样式', mut(S, s => s + '\n.dockq .quick{ margin:0; }')],
  ['回写上一问钮', mut(W, s => s + '\n<view class="prevb"></view>')],
  ['回写 chipIc', mut(J, s => s + '\nconst CHIP_IC = {};')],
  ['推荐行改五行', mut(J, s => s.replace('tkRows: 3', 'tkRows: 5'))],
  ['去掉 limitDup 门', mut(W, s => s.replace('usedUp && !limitDup', 'usedUp'))],
  ['回答区不置 limitDup', mut(J, s => s.replace('usedUp: true, limitDup: true', 'usedUp: true'))],
  ['去掉 limitDup 重置', mut(J, s => s.replace(/limitDup: false/g, 'x: 0'))],
];
CP.forEach(([n, R]) => { const b = check(R); total++; if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d4032 失败 ' + fails : '✅ d4032 全部通过');
process.exit(fails ? 1 : 0);
