// -*- coding: utf-8 -*-
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 2026-10-25 问085-y5：Fable 裁定三处。①「去导入」青瓷主胶囊、右对齐、72rpx、热区 88rpx；②.qp 高 72rpx／圆角 36rpx；③降级帧 exr／excap／xsr 白底细线。
// 带反证：每处改回旧值演练必须红（在内存里改，不碰盘）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const rd = p => fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask', p), 'utf8');
const WH = '{ background:#fff; border:0.5px solid rgba(60,66,72,.16); }';   // 问469：线 1rpx 改 0.5px
const checks = (css, wx) => {
  const r = [];
  r.push(['.qp 高 72rpx／圆角 16rpx（问469：只有 .bub/.segs 保留全圆，.qp 收成 16；不得再是 999rpx）', /\n\.qp\{[^\n]*height:72rpx; padding:0 24rpx; margin-right:16rpx; border-radius:16rpx;/.test(css) && !/\n\.qp\{[^\n]*border-radius:999rpx/.test(css)]);
  r.push(['问207 快捷四键已删：wxss 无 .quick .qp 规则（原「仍 height:auto」换钉，用户 10-31 令）', !/\.quick\b/.test(css)]);
  r.push(['.sugs2.end 右对齐', /\.sugs2\.end\{ justify-content:flex-end; \}/.test(css)]);
  r.push(['.qp.imp 青瓷主胶囊 72rpx', /\.qp\.imp\{ height:72rpx; border-radius:999rpx;[^}]*color:var\(--kink\);[^}]*background:var\(--kbp\); box-shadow:var\(--kshp\);[^}]*backdrop-filter:var\(--kbd\); \}/.test(css)]);
  r.push(['.qp.imp::after 亮边', /\.qp\.imp::after\{ box-shadow:var\(--kep\);[^}]*mask-image:var\(--kmask\); \}/.test(css)]);
  r.push(['热区外层 ≥88rpx', /\.imp-hit\{[^}]*min-height:88rpx;/.test(css)]);
  r.push(['wxml 去导入外层 sugs2 end 且热区承接 goImport', /<view class="sugs2 end" wx:if="\{\{item\.done && item\.imp\}\}"><view class="imp-hit"[^>]*bindtap="goImport"[^>]*><view class="qp imp">/.test(wx)]);
  r.push(['降级 exr 白底细线', css.includes('.page.v8.lite .exr' + WH)]);
  r.push(['降级 excap 白底细线', css.includes('.lite .excap' + WH)]);
  r.push(['降级 xsr 白底细线', css.includes('.lite .xsr' + WH)]);
  r.push(['降级 xsr.on 不动', css.includes('.lite .xsr.on{ background:#DCEBEA; }')]);
  return r;
};
const css = rd('index.wxss'), wx = rd('index.wxml');
checks(css, wx).forEach(([m, c]) => ok(c, m));
// 反证：逐处改回旧值，必须红
const rev = [
  ['去导入改回非青瓷', css.replace('.qp.imp{ height:72rpx;', '.qp.imp{ height:64rpx;'), wx],
  ['去导入不右对齐', css.replace('.sugs2.end{ justify-content:flex-end; }', '.sugs2.end{ }'), wx],
  ['热区缩回', css.replace('min-height:88rpx;', 'min-height:72rpx;'), wx],
  ['wxml 外层去掉 end', css, wx.replace('class="sugs2 end"', 'class="sugs2"')],
  ['.qp 改回 64', css.replace('height:72rpx; padding:0 24rpx; margin-right:16rpx; border-radius:16rpx;', 'height:64rpx; padding:0 24rpx; margin-right:16rpx; border-radius:32rpx;'), wx],
  ['exr 改回', css.replace('.page.v8.lite .exr' + WH, '.page.v8.lite .exr{ background:#EFEFEC; }'), wx],
  ['excap 改回', css.replace('.lite .excap' + WH, '.lite .excap{ background:#ECE8E1; }'), wx],
  ['xsr 改回', css.replace('.lite .xsr' + WH, '.lite .xsr{ background:#F2F2EF; }'), wx],
];
rev.forEach(([n, c, w]) => ok(c !== css || w !== wx, '反证素材有效：' + n) && ok(checks(c, w).some(x => !x[1]), '反证：' + n + ' 后演练变红'));
console.log(fail ? '✗ d3766 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✓ d3766 全过 ' + pass + ' 项');
process.exit(fail ? 1 : 0);
