// -*- coding: utf-8 -*-
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 2026-10-25 问AI 底部重叠：输入条(.foot)压快捷钮图标上半、「我的计划」右侧被切、额度徽标压智能体卡（问135 已整块去掉徽标）。
// 静态断言 + 反证（在内存里改回旧值，演练必须红，不碰盘）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask', p), 'utf8');
const num = (s, re) => { const m = s.match(re); return m ? +m[1] : NaN; };
const checks = (css, js) => {
  const r = [];
  const c = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // 问207 用户 10-31 令：四个快捷钮整体作废（原行高 150／dockq 186／对话态抬高／四钮页边等断言随之换成「不存在」）；只剩 aigen 行，输入条仍须压不到它
  const agMt = num(c, /\.aigen\{ margin-top:(\d+)rpx/), agH = num(c, /\.dockq \.aigen\{ height:(\d+)rpx/);
  const dkB = num(c, /\.dockq\{[^}]*bottom:calc\((\d+)rpx \+ env/);
  const footB = num(c, /\.foot\{[^}]*bottom:calc\((\d+)rpx \+ env\(safe-area-inset-bottom\)\)/);
  r.push(['问207 wxss 无 .quick／.hasq 规则', !/\.quick\b|\.hasq/.test(c)]);
  r.push(['.foot 底偏移 ≥ dockq(aigen 行) 顶 + 16rpx 且 8 的倍数', footB >= dkB + agMt + agH + 16 && footB % 8 === 0]);
  r.push(['降级帧／无痕不改 .foot／.dockq 底偏移', !/\.(lite|incog)[^{}]*\.(foot|dockq)\s*\{[^}]*bottom\s*:/.test(c)]);
  r.push(['量占位时让出稿件药丸（88＋16rpx → 112rpx）', /bdg = this\.data\.cdDn > 0 \? 112 \* W \/ 750 : 0/.test(js) && /H - r\.top \+ 16 \* W \/ 750 \+ bdg/.test(js)]);
  return r;
};
const css = rd('index.wxss'), js = rd('index.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } return c; };
checks(css, js).forEach(([m, c]) => ok(c, m));
const rev = [
  ['无快捷钮时 .foot 退回 56', css.replace('right:32rpx; bottom:calc(64rpx', 'right:32rpx; bottom:calc(56rpx'), js],
  ['快捷钮规则又出现（问207 撤修）', css + '\n.dockq .quick{ margin:0; width:100%; }', js],
  ['hasq 抬高又出现（问207 撤修）', css + '\n.page.hasq .foot{ bottom:calc(224rpx + env(safe-area-inset-bottom)); }', js],
  ['降级帧另设 foot 底偏移', css + '\n.page.v8.lite .foot{ bottom:calc(100rpx + env(safe-area-inset-bottom)); }', js],
  ['量占位不让药丸', css, js.replace('+ bdg)', ')')],
];
rev.forEach(([n, c, j]) => ok(c !== css || j !== js, '反证素材有效：' + n) && ok(checks(c, j).some(x => !x[1]), '反证：' + n + ' 后演练变红'));
console.log(fail ? '✗ d3770 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✓ d3770 全过 ' + pass + ' 项');
process.exit(fail ? 1 : 0);
