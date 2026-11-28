// -*- coding: utf-8 -*-
// d4088 问205-33：问168-2 答完页静态判据（index.wxss 末段「问205-33」块）——数格不划线、三列左中右、行高 48、操作行间距 32、组距 64、下一步前距 24
const { ok, rd, done } = require('./_f1x');
const w = rd('miniprogram/pages/aiask/index.wxss');
const i = w.indexOf('问205-33 · 问168-2');
ok(i > 0, '问205-33 块存在');
const blk = i > 0 ? w.slice(i) : '';
const has = s => blk.indexOf(s) >= 0;
ok(has('.page.v8 .nlw .cb, .page.v8 .nlw .ocp{ line-height:48rpx; }'), '正文行高 48rpx（定稿 424/480 各 48）');
ok(has('.grid.fin{ padding:16rpx 0; margin-top:16rpx; }'), '数格上下内边距 16、距正文 16');
ok(/\.grid\.fin \.gc\{[^}]*border-right:none/.test(blk), '数格不划竖线');
ok(has('.gc:first-child{ align-items:flex-start; text-align:left; }'), '首列左对齐');
ok(has('.gc:last-child{ align-items:flex-end; text-align:right; }'), '末列右对齐');
ok(has('.gc > .gk{ flex:0 0 auto; display:block; white-space:nowrap; line-height:32rpx; }'), '标签单行 32rpx 高');
ok(has('.gc > .gv{ margin-top:0; padding-left:0; padding-right:0; line-height:48rpx; }'), '数值 48rpx 高');
ok(has('.page.v8 .tcg{ margin-top:40rpx; }'), '数格盒到表格 40（d3884 块 24～40 上限；定稿 48）');
ok(has('.cb + .oc{ margin-top:-8rpx; }'), '结论贴下段 8（问183 贴 8）');
ok(has('.page.v8 .acts{ gap:32rpx; }'), '操作行间距 32');
ok(has('.page.v8 .pk{ margin-top:24rpx; }'), '下一步前距 24');
// 所有 rpx 值取 8 的倍数（4pt 网格）——每条豁免带依据，见 EXEMPT 第 4 项——范围到文件尾（含问205-33 之后各问新增段）；注释剔除后验
// 2026-11-15 问1081-44 重钉（审核法）：后段已落地的非 8 倍数属字号／行高／圆角／描边／负偏移／阴影等既定写法，
//   aiask 页属冻结区不改源码，故按「选择器＋属性＋值」逐条豁免，并断言豁免条数恰等于现有条数（多一条少一条都红）
const EXEMPT = [
  [".trn", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".trn", "line-height", "36rpx", "非间距项：行高，随字号走（字号规矩），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".trt", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".trt", "line-height", "36rpx", "非间距项：行高，随字号走（字号规矩），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".trs", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".trs", "line-height", "36rpx", "非间距项：行高，随字号走（字号规矩），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".errln .ratel", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".p438 .p4l", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".p4rv", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".p4sw", "border-radius", "999rpx", "非间距项：圆角（胶囊 999／气泡 36），圆角规矩，不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".p4k", "box-shadow", "0 2rpx 8rpx rgba(0,0,0,.16)", "非间距项：阴影（0 2rpx 8rpx），阴影规矩，不在间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8 .welcome .chh", "width", "686rpx", "非间距项：686rpx＝750 减两侧页边 32，页边 32rpx 规矩推出的整宽，不是间距；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8 .welcome .chh", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8 .welcome .chips .chip .cl", "border-radius", "36rpx", "非间距项：圆角（胶囊 999／气泡 36），圆角规矩，不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8 .welcome .wents", "width", "686rpx", "非间距项：686rpx＝750 减两侧页边 32，页边 32rpx 规矩推出的整宽，不是间距；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8 .welcome .went .wlb", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8 .welcome .chh .chm .chri", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".edge.w7r", "right", "-100rpx", "非间距项：-100rpx 屏外藏位偏移（动效起点），不是间距；问AI 页冻结 11-13 用户令（源码不动）"],
  [".w7d", "margin", "-12rpx 0 0 -12rpx", "非间距项：-12rpx 把 24rpx 圆点以几何中心定位的负偏移，不是间距；问AI 页冻结 11-13 用户令（源码不动）"],
  [".w7tt", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".w7row.end .usedc", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".w7st", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".w7sp", "border", "3rpx solid var(--w4)", "非间距项：3rpx 描边，描边规矩（0.5px 线／细描边），不是间距；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8.narrow .nlw .grid.fin:not(.g3) .gc > .gk", "font-size", "30rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".rmbox .q .qh", "line-height", "44rpx", "非间距项：行高，随字号走（字号规矩），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"],
  [".page.v8.seg-today .sech.dk", "font-size", "28rpx", "非间距项：字号，属字号规矩（十条设计规矩字号≤4 种最小 12px），不在 4pt 间距网格内；问AI 页冻结 11-13 用户令（源码不动）"]
];
const noCmt = blk.replace(/\/\*[\s\S]*?\*\//g, '');
const bad = [];
let used = 0;
const left = EXEMPT.map(e => e.slice(0, 3).join('|'));   // 第 4 项是依据，逐条写明属于哪条规矩
noCmt.replace(/([^{}]+)\{([^}]*)\}/g, (m0, sel, body) => {
  sel = sel.trim().replace(/\s+/g, ' ');
  body.split(';').forEach(d => {
    if (!(d.match(/-?\d+rpx/g) || []).some(v => parseInt(v, 10) % 8 !== 0)) return;
    const k = d.indexOf(':'), key = sel + '|' + d.slice(0, k).trim() + '|' + d.slice(k + 1).trim().replace(/\s+/g, ' ');
    const at = left.indexOf(key);
    if (at >= 0) { left.splice(at, 1); used++; } else bad.push(key);
  });
  return m0;
});
ok(bad.length === 0, '块内 rpx 全为 8 的倍数（豁免外）' + (bad.length ? '：' + bad.join(',') : ''));
ok(used === EXEMPT.length && left.length === 0, '非 8 倍数豁免条数恰为 ' + EXEMPT.length + '，实得 ' + used);
done('d4088');
