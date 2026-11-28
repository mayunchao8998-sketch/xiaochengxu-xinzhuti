// d1607 · E5d P072：车辆记录头部车牌照定稿 27-vehicle「车牌大字」（深色粗大字、无牌框）；不改 app.wxss 全局蓝牌。
const L = require('./lib1605')('D1607'); const { rd, rule, ok } = L;
console.log('d1607 车辆记录头部车牌');
const w = rd('miniprogram/pages/vehicle/index.wxss'), x = rd('miniprogram/pages/vehicle/index.wxml');
const r = rule(w, '.vhead .plate');
ok(!!r, '页内有 .vhead .plate 规则');
ok(/background:\s*none/.test(r) && /box-shadow:\s*none/.test(r) && /text-shadow:\s*none/.test(r) && /padding:\s*0/.test(r), '无底、无牌框、无阴影');
ok(/font-size:\s*var\(--fs-num\)/.test(r) && /font-weight:\s*600/.test(r) && /color:\s*var\(--ink\)/.test(r), '大字 56rpx／600／深色 --ink');
ok(/<view class="vhead">\s*<text class="plate">\{\{truck\}\}<\/text>/.test(x), '头部仍是 .vhead>.plate（数据不动）');
ok(!/class="[^"]*plate/.test(x.replace(/<view class="vhead">[\s\S]*?<\/text>/, '')), '多余块反证：趟卡内没有第二处车牌');
L.done('d1607');
