// -*- coding: utf-8 -*-
// d8132 · 问1175 流水日期组间距（照通过的预览：组距 margin-top 40rpx（内容口径 72＝24＋8＋40）、标签下 0、卡内上 0）＋三本账分段只给该看的人
const run = require('./_a7lib.js');
const BU = require('../miniprogram/utils/bookunits.js');
const OU = require('../miniprogram/utils/orgunits.js');
const chk = (rd, ok) => {
  const css = rd('pages/list/index.wxss'), wx = rd('pages/list/index.wxml'), js = rd('pages/list/index.js');
  ok(/\.bl-day\{[^}]*padding:0 8rpx 0 !important;margin-top:40rpx;/.test(css), '日期组距 margin-top 40rpx（内容口径 72＝24＋8＋40）、标签下不留内边距');
  ok(/\.bl-card\{padding:0 32rpx 8rpx !important;\}/.test(css), '日期组卡内上 0、下 8rpx、左右 32rpx');
  ok(/\.day-group:first-child \.bl-day\{margin-top:0;\}/.test(css), '首组不留组距');
  ok(!/\.bl-day\{[^}]*(border|::before)/.test(css), '日期组之间不画横线分组');
  ok(!/class="lbook"/.test(wx) && !/bookItems|onBookPick/.test(wx + js), '流水页没有页内账分段（问1300-11：只跟看板当前账）');
  const n = me => { try { return BU.booksFor(me).length; } catch (e) { return -1; } };
  ok(n({ role: 'admin' }) === 3, '运维看到三段（自营／集采／本部）');
  ok(n({ role: 'boss', orgUnit: OU.TOP_UNIT }) === 3, '公司领导（杨晓锋一类）看到三段');
  ok(n({ role: 'sales', orgUnit: '' }) === 1, '业务员不出分段');
};
const sw = (n, f, a, b) => ({ name: n, fn: (file, s) => file === f ? s.split(a).join(b) : s });
run('d8132 问1175 流水日期组距', chk, [
  sw('组距写成 72', 'pages/list/index.wxss', 'margin-top:40rpx;}', 'margin-top:72rpx;}'),
  sw('组距写成 80', 'pages/list/index.wxss', 'margin-top:40rpx;}', 'margin-top:80rpx;}'),
  sw('卡内上边距恢复', 'pages/list/index.wxss', '.bl-card{padding:0 32rpx 8rpx', '.bl-card{padding:8rpx 32rpx'),
  sw('页内账分段恢复', 'pages/list/index.wxml', "<block wx:if=\"{{view === 'ledger'}}\">", '<view class="lbook"><unitseg items="{{bookItems}}" /></view><block wx:if="{{view === \'ledger\'}}">')
]);
