// -*- coding: utf-8 -*-
// d6511 · 问835 「今天要处理」卡空态：标题「今天要处理」下一行只有「没有」，连读成病句。
// 判据：空态是整句「今天没有要处理的事」只占一行；空态时不再出「今天要处理」标题（否则两行）；有分段也用这句；有数时标题照旧；
//       全站没有单字「没有／无」当整元素的空态；闻喜库 pages/wxtask 不碰。
// 反证：把空态改回单字「没有」、把标题恢复成空态也显示，对应断言必须变红（不改磁盘文件）。
const L = require('./lib_d313x');
const MUTS = {
  old: ['miniprogram/components/todaycard/index.wxml', '>今天没有要处理的事</view>', '>没有</view>'],
  two: ['miniprogram/components/todaycard/index.wxml', 'wx:elif="{{!ok || cells.length}}">今天要处理', 'wx:else>今天要处理']
};
L.mutate(MUTS);
const ok = L.ok, wx = L.src('miniprogram/components/todaycard/index.wxml');
ok(/<view class="tce[^"]*"[^>]*wx:if="\{\{!cells\.length && !quiet\}\}">今天没有要处理的事<\/view>/.test(wx), '空态是整句「今天没有要处理的事」（问841：一句话「本期尚无业务」在场的 quiet 态不再叠这句）');
ok(!/>没有<\/view>/.test(wx) && !/>无<\/view>/.test(wx), '不再有单字「没有」「无」当空态');
ok(/<view class="tct" wx:elif="\{\{!ok \|\| cells\.length\}\}">今天要处理<\/view>/.test(wx), '空态时不出「今天要处理」标题（整句顶替，只占一行）；有数或只画分段（ok=false）时标题照旧');
ok(/<view class="tcs" wx:if="\{\{seg\.length\}\}">/.test(wx), '有分段：分段替标题，空态仍是同一整句');
const css = L.src('miniprogram/components/todaycard/index.wxss');
ok(/\.tce\.solo\{ padding:8rpx 4rpx; \}/.test(css) && /class="tce \{\{seg\.length \? '' : 'solo'\}\}"/.test(wx), '无分段时整句贴卡顶一行（solo），有分段时留原间距');
const cp = require('child_process');
const r = cp.spawnSync('grep', ['-rnE', '--include=*.wxml', '>(没有|无|暂无)</', 'miniprogram'], { cwd: L.ROOT }).stdout.toString().split('\n').filter(l => l && !/pages\/wxtask/.test(l));
ok(r.length === 0, '全站没有单字「没有／无／暂无」当整元素的空态（实得 ' + r.length + ' 处）');
L.done(__filename, MUTS);
