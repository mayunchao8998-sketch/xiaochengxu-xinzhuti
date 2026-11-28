// -*- coding: utf-8 -*-
// d8099 · 问1259-03／04／05 AI 建议详情落地：推荐理由块（服务端 explain.summary＋来源）、方案块中性玻璃选中青瓷、四项次要操作降为无框图标文字行、青底字 #4A4F4E、底栏只留暂缓＋确认方案
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const W = rd('pages/aitrade/detail.wxml'), J = rd('pages/aitrade/detail.js'), C = rd('pages/aitrade/detail.wxss');
anti('推荐理由取 explain.summary、来源取 sources 标签（不自拟）', t => /d\.why = d\.explain && typeof d\.explain\.summary === 'string' \? d\.explain\.summary : ''/.test(t) && /d\.whySrc = \(d\.sources \|\| \[\]\)\.map\(function \(x\) \{ return x\.label; \}\)/.test(t), J, t => t.replace("d.explain.summary : ''", "'为什么' : ''"));
anti('理由块只挂推荐方案（首个）并带来源行', t => /wx:if="\{\{si === 0 && d\.why\}\}"><text class="wt">\{\{d\.why\}\}<\/text><text class="ws" wx:if="\{\{d\.whySrc\}\}">来源　\{\{d\.whySrc\}\}<\/text>/.test(t), W, t => t.replace('si === 0 && d.why', 'd.why'));
anti('四项次要操作为无框图标文字行（非胶囊）', t => /<view class="ops"[\s\S]*?<view class="op"[^>]*bindtap="reject"><text class="zx"><\/text>拒绝<\/view>[\s\S]*?bindtap="askAdvice"><text class="zs"><\/text>问AI/.test(t) && !/<view class="pill" wx:if="\{\{canAct && !rb\.unit\}\}" bindtap="reject"/.test(t), W, t => t.replace('<view class="op" wx:if="{{canAct && !rb.unit}}" bindtap="reject">', '<view class="pill" wx:if="{{canAct && !rb.unit}}" bindtap="reject">'));
anti('操作行热区 ≥88rpx、无底色无框', t => /\.op\{[^}]*min-height:88rpx/.test(t) && !/\.op\{[^}]*background/.test(t), C, t => t.replace('min-height:88rpx; flex:1 1 0', 'min-height:60rpx; flex:1 1 0'));
anti('方案块：中性玻璃，选中青瓷染色', t => /\.scn\.on,\.lite \.scn\.on\{ padding:24rpx 32rpx;[^}]*border-radius:32rpx;[^}]*background:var\(--cel-a4\); color:var\(--cel-ink\);[^}]*box-shadow:var\(--sh-glass\),var\(--sh-float\); \}/.test(t), C, t => t.replace('background:var(--cel-a4); color:var(--cel-ink)', 'background:#FFFDFA; color:var(--ink)'));
anti('青底字一律 #4A4F4E（--cel-ink）', t => /\.scn\.on \.sn,\.scn\.on \.sl,\.scn\.on \.gl,\.scn\.on \.gv,\.scn\.on \.chip\{ color:var\(--cel-ink\); \}/.test(t) && /\.wt\{[^}]*color:var\(--cel-ink\)/.test(t) && /\.btn\.main\{[^}]*color:var\(--cel-ink\)/.test(t), C, t => t.replace('.wt{ display:block; font-size:var(--fs-2); line-height:1.4; color:var(--cel-ink); }', '.wt{ display:block; font-size:var(--fs-2); line-height:1.4; color:var(--cel-11); }'));
anti('页边 32rpx、组距 48rpx', t => /\.page\{[^}]*padding:16rpx 32rpx/.test(t) && /\.sec\{ margin:48rpx 0 16rpx; \}/.test(t), C, t => t.replace('.sec{ margin:48rpx 0 16rpx; }', '.sec{ margin:32rpx 0 16rpx; }'));
anti('底栏仍是暂缓＋确认方案', t => /bindtap="defer">暂缓<\/view>\s*<view class="btn main[^"]*"[^>]*bindtap="confirm">确认方案/.test(t), W, t => t.replace('bindtap="confirm">确认方案', 'bindtap="confirm">确认'));
ok(!/[·]/.test(W), 'wxml 不用「·」串数字');
const T = rd('pages/taskcenter/index.wxml');
anti('任务中心优先块两层行：粗标题＋附注＋已等数格', t => /<text class="pn">\{\{item\.name\}\}<\/text><view class="pw">/.test(t) && /<view class="pwt" wx:if="\{\{item\.waitH\}\}"><text class="pwk">已等（小时）<\/text><text class="pwv">\{\{item\.waitH\}\}<\/text><text class="pwd">\{\{item\.day\}\}<\/text>/.test(t), T, t => t.replace('<text class="pwv">{{item.waitH}}</text>', '<text class="pwv">{{item.day}}</text>'));
console.log(bad ? '\n❌ d8099 ' + bad + ' 项不对' : '\n✅ d8099 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0);
// 问1305-162：detail.wxss `.wt` 行高 1.5→1.4（d2430 真回归修样式），本演练反证的替换锚点跟新，判据不变
