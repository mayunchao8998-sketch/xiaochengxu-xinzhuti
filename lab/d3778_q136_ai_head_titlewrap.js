// -*- coding: utf-8 -*-
// 问136：AI 建议标题与卡左缘对齐；价差卡标题里「数＋单位」不拆行（吨不单独甩到第二行）
const run = require('./_a7lib');
const AC = require('../miniprogram/pages/report/aicards.js');
run('d3778 问136 AI 建议标题', (rd, ok) => {
  const w = rd('pages/report/index.wxss'), x = rd('pages/report/index.wxml');
  ok(/\.aih\{[^}]*margin:24rpx 0 0;/.test(w), 'AI 建议标题左外边距 0，与卡左缘对齐');
  ok(/class="aitt"><block wx:if="\{\{item\.titleSegs\}\}">/.test(x) && /\.aitt \.nw\{[^}]*nowrap/.test(w), '标题分段，数＋单位段不折行');
  const out = AC.build({ aiOn: true, rk: { sp: { strip: [{ title: '同周同规格，业务经理之间价差 75 元/吨', cells: [], label: '', act: '' }] } } });
  const c = (out || []).filter(i => i.id === 'spread')[0];
  ok(c && c.title === '同周同规格，业务经理之间价差 75 元/吨', '标题原文不变');
  ok(c && c.titleSegs && c.titleSegs.some(g => g.nw && g.t === '75 元/吨') && c.titleSegs.map(g => g.t).join('') === c.title, '「75 元/吨」成一个不拆段，拼回原文');
}, [{ name: '去掉不折行段样式', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('.aitt .nw{display:inline-block;white-space:nowrap;}', '') : t }]);
