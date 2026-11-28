// -*- coding: utf-8 -*-
// 2026-10-25 问135：问 AI 欢迎区快捷问题胶囊统一高度／字号、等宽两列；去掉「今日剩余（次）」数格（前端不显示，服务端额度判定不动）。
// 带反证：在内存里改回旧写法，演练必须红，不碰盘。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const num = (s, re) => { const m = s.match(re); return m ? +m[1] : NaN; };
const checks = (wx, css, js) => {
  const r = [], c = css.replace(/\/\*[\s\S]*?\*\//g, '');
  r.push(['wxml 无剩余次数数格（ctg／ctk／ctv／今日剩余）', !/class="ctg"|class="ctk"|class="ctv"|今日剩余/.test(wx)]);
  r.push(['wxss 无 .ctg 样式残留', !/\.ctg\{|\.ctk\{|\.ctv\{/.test(c)]);
  r.push(['服务端额度判定一行不动：usedUp 仍由 leftCalls 判', /usedUp: c\.leftCalls <= 0/.test(js)]);
  const blk = (c.match(/\.welcome \.chips \.chip\{[^}]*\}/) || [''])[0];
  const h = num(blk, /(?:^|[{ ;])height:(\d+)rpx/), mh = num(blk, /min-height:(\d+)rpx/), fs_ = num(blk, /font-size:(\d+)rpx/);
  r.push(['胶囊高度一致 88rpx（height＝min-height，≥热区）', h === 88 && mh === 88]);
  r.push(['胶囊字号统一 28rpx（问554／问586 后单列，行高 40rpx）', fs_ === 28 && /line-height:40rpx/.test(blk)]);
  r.push(['胶囊一行不换行', /white-space:nowrap/.test(blk) && /\.welcome \.chips \.chip \.cl\{[^}]*text-overflow:ellipsis[^}]*white-space:nowrap/.test(c)]);
  r.push(['单列等宽：宽 100%，行间 8rpx（问554／问586 定 A，去行间横线）', /width:100%/.test(blk) && /\.welcome \.chips \.chip \+ \.chip\{[^}]*margin-top:8rpx/.test(c) && /\.welcome \.chips\{[^}]*width:686rpx/.test(c)]);
  r.push(['内距 0、外距 0（全在 8 的倍数）', /margin:0;/.test(blk) && /padding:0;/.test(blk)]);
  r.push(['降级帧／无痕胶囊规则不改高度字号', !/\.(lite|incog)[^{}]*\.chip\{[^}]*(height|font-size)/.test(c)]);
  return r;
};
const wx = rd('miniprogram/pages/aiask/index.wxml'), css = rd('miniprogram/pages/aiask/index.wxss'), js = rd('miniprogram/pages/aiask/index.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } return c; };
checks(wx, css, js).forEach(([m, c]) => ok(c, m));
const rev = [
  ['数格加回', wx + '\n<view class="ctg"><text class="ctk">今日剩余（次）</text></view>', css, js],
  ['样式残留', wx, css + '\n.ctg{ margin-left:auto; }', js],
  ['额度判定被改', wx, css, js.replace('usedUp: c.leftCalls <= 0', 'usedUp: false')],
  ['高度不一', wx, css.replace('width:100%; height:88rpx; min-height:88rpx; margin:0; padding:0;', 'width:100%; min-height:88rpx; margin:0; padding:0;'), js],
  ['字号退回 24', wx, css.replace('padding:0; font-size:28rpx; line-height:40rpx; white-space:nowrap; }', 'padding:0; font-size:24rpx; line-height:40rpx; white-space:nowrap; }'), js],
  ['允许换行', wx, css.replace('font-size:28rpx; line-height:40rpx; white-space:nowrap; }', 'font-size:28rpx; line-height:40rpx; }'), js],
  ['宽度不等', wx, css.replace('box-sizing:border-box; width:100%; height:88rpx;', 'box-sizing:border-box; width:auto; height:88rpx;'), js],
  ['行距改 12', wx, css.replace('.welcome .chips .chip + .chip{ margin-top:8rpx; }', '.welcome .chips .chip + .chip{ margin-top:12rpx; }'), js],
];
rev.forEach(([n, w, c, j]) => ok(w !== wx || c !== css || j !== js, '反证素材有效：' + n) && ok(checks(w, c, j).some(x => !x[1]), '反证：' + n + ' 后演练变红'));
console.log(fail ? '✗ d3780 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✓ d3780 全过 ' + pass + ' 项');
process.exit(fail ? 1 : 0);
