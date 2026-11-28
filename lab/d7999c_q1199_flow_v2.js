// -*- coding: utf-8 -*-
// d7999c · 问1199 V2：流水日期组一个圆角容器、条目间内缩细线、首行单位胶囊在客户名前、回款／发票小标在车号规格下、数格留在条目底部左对齐
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  const wx = rd('pages/list/index.wxml'), css = rd('pages/list/index.wxss'), tw = rd('pages/list-tool/index.wxml');
  const head = s => /<view class="bl-party"><text class="bl-ip"[^>]*>\{\{item\.inUnit\}\}<\/text><text class="bl-pn">/.test(s);
  ok(head(wx) && head(tw), '首行：单位胶囊在客户名之前（流水与 list-tool 同）');
  const mid = (wx.match(/<view class="bl-mid">[\s\S]*?<view class="bl-r">/) || [''])[0];
  ok(/bl-sub[\s\S]*bl-beads/.test(mid), '回款／发票小标在车号规格那行下面（bl-mid 内）');
  ok(/\.card\.bl-card\{background:linear-gradient\(180deg/.test(css), '日期组容器是一块圆角玻璃（bl-card）');
  ok(/\.bl-row \+ \.bl-row::after\{[^}]*left:32rpx;[^}]*height:1rpx/.test(css), '条目间内缩 1rpx 细线（左缩 32rpx）');
  ok(/\.bl-gc\{[^}]*align-items:flex-start;/.test(css) && !/\.bl-gc \+ \.bl-gc\{/.test(css), '数格标签上数字下、左对齐、无竖线');
  ok(/\.bl-day\{[^}]*margin-top:88rpx;/.test(css), '日期组距 margin-top 88rpx（问1199-09 日期组上留白 48 照 V2：原 40＋48）');
  ok(/class="bl-ng"/.test(wx) && /bl-gk/.test(wx), '数格仍在条目里（销售金额／结算单价／业务经理，入库件数／业务日期／录入时间）');
};
const sw = (n, f, a, b) => ({ name: n, fn: (file, s) => file === f ? s.split(a).join(b) : s });
run('d7999c 问1199 流水 V2', chk, [
  sw('胶囊挪回客户名后', 'pages/list/index.wxml', '<text class="bl-ip" wx:if="{{item.inUnit}}">{{item.inUnit}}</text><text class="bl-pn">{{item.party}}</text>', '<text class="bl-pn">{{item.party}}</text><text class="bl-ip" wx:if="{{item.inUnit}}">{{item.inUnit}}</text>'),
  sw('容器改回透明', 'pages/list/index.wxss', '.card.bl-card{background:linear-gradient(180deg', '.card.bl-card{background:transparent;x:(180deg'),
  sw('数格改回居中带竖线', 'pages/list/index.wxss', 'align-items:flex-start;}', 'align-items:center;}'),
  sw('去掉内缩细线', 'pages/list/index.wxss', '.bl-row + .bl-row::after{content', '.bl-row + .bl-rowX::after{content')
]);
