// d1680 · wp3 P081：按日导单浮层照定稿 29——标题居中、✕ 右置；开始/结束日期收进一张圆角玻璃卡，标签定宽值紧跟；.lite 白底描边；
//   对账钮、月份行「按日导单／导出 Excel」两钮（d1643）原样保留；背景范围小标 .lscope 留（规格 04:64 明写保留）
const L = require('./lib1605')('D1680'); const { rd, rule, ok } = L;
console.log('d1680 按日导单浮层');
const w = rd('miniprogram/pages/list/index.wxss'), x = rd('miniprogram/pages/list/index.wxml');
ok(/<view class="dcard">\s*<picker[\s\S]*?onDocEnd[\s\S]*?<\/picker>\s*<\/view>/.test(x), '两个日期 picker 同在 .dcard 一张卡里');
const t = rule(w, '.dtt-x'), tx = rule(w, '.dtx');
ok(/justify-content:\s*center/.test(t) && /position:\s*relative/.test(t), '标题居中（.dtt-x center）');
ok(/position:\s*absolute/.test(tx) && /right:/.test(tx), '✕ 绝对定位右置');
const c = rule(w, '.dcard');
ok(/border-radius/.test(c) && /gradient/.test(c), '.dcard 圆角玻璃卡');
ok(/width:\s*\d+rpx/.test(rule(w, '.dcard .dk')) && /flex-start/.test(rule(w, '.dcard .drow')), '标签定宽、值紧跟（不再两端对齐）');
ok(/border:\s*1rpx solid/.test(rule(w, '.lite .dcard')), '.lite 描边降级');
ok(/doExportUnitRecon/.test(x) && /class="sumex"/.test(x) && /bindtap="exportMenu"/.test(x) && !/class="exps"/.test(x), '多余块反证：对账钮、合并后的导出入口都在（问285-02）');
ok(/class="lscope"/.test(x), '范围小标 .lscope 保留（04 规格 :64）');
L.done('d1680');
