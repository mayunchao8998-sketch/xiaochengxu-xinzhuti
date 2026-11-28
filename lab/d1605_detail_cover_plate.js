// d1605 · E5d P005～P008：单据详情封面车牌照定稿 05（半透明白描边小块），不是全局蓝牌渐变；全局 .plate 与 app.wxss 不动。
const L = require('./lib1605')('D1605'); const { rd, rule, ok } = L;
console.log('d1605 详情封面车牌');
const w = rd('miniprogram/pages/detail/index.wxss'), x = rd('miniprogram/pages/detail/index.wxml');
const r = rule(w, '.dh-band .plate');
ok(!!r, '页内有 .dh-band .plate 规则（封面车牌专用）');
ok(/border:\s*1rpx solid var\(--white-a8\)/.test(r), '白描边 1rpx var(--white-a8)（问113-F1，原 rgba(255,255,255,.55)）');
ok(/background:\s*rgba\(255,255,255,\.10\)/.test(r), '底＝半透明白 .10，盖掉蓝渐变');
ok(/box-shadow:\s*none/.test(r) && /text-shadow:\s*none/.test(r), '去掉蓝牌的内描边阴影与字影');
ok(/<text class="plate dh-plate" wx:if="\{\{o\.truck\}\}">\{\{o\.truck\}\}<\/text>/.test(x), '封面车牌节点仍是 .plate.dh-plate（数据不动）');
ok(/\.plate \{[\s\S]*#3B74C0/.test(rd('miniprogram/app.wxss')), '多余块反证：全局 .plate 蓝渐变原样保留（不改 app.wxss）');
L.done('d1605');
