// 演练 d2592 · 问079 同类：入库待核弹层单据照片（ihimg 外套 ihw）
const { rd, rule, ok, done, tealMax, hasFileIcon, greyBlock } = require('./d2590_lib');
const css = rd('pages/add-tool/sheets/inbound-hold-sheet/index.wxss'), wx = rd('pages/add-tool/sheets/inbound-hold-sheet/index.wxml');
const w = rule(css, '.ihw'), bf = rule(css, '.ihw::before'), im = rule(css, '.ihimg');
ok(/width:\s*200rpx/.test(w) && /height:\s*200rpx/.test(w) && /border-radius:\s*24rpx/.test(w), '.ihw 200rpx 方块、圆角 24rpx');
ok(/rgba\(92,170,172,\.34\)/.test(w) && tealMax(w) <= 0.45, '青瓷染色玻璃（≤.45）');
ok(hasFileIcon(bf) && /z-index:\s*-1/.test(bf), '线性文件图标垫在图下');
ok(/background:\s*transparent/.test(im) && !greyBlock(im), '图本身透明，无灰底');
ok(/<view class="ihw"[^>]*><image class="ihimg"/.test(wx), 'wxml 图外套 .ihw');
ok(/bindtap="viewPhoto"/.test(wx) && /data-u="\{\{item\}\}"/.test(wx), '点开大图的绑定保留');
ok(!(!greyBlock('background:rgba(118,112,104,.08)')), '反证：改回近乎无色灰底后断言变红');
ok(!/<view class="ihw"/.test(wx.replace('<view class="ihw"', '<view class="x"')), '反证：去掉外套后 wxml 断言变红');
done('d2592');
