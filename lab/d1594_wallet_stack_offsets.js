// d1594 · E11b 路 P097：卡栈展开位移照定稿 08（--o＝0/60/120px，缩放 1/.95/.9，错 40ms，520ms 弹簧）。
// 换算：定稿预览 375 宽 ≙ 750rpx，1px＝2rpx → 第二张 -120rpx、第三张及以后 -240rpx。
const L = require('./lib159')('D1594'); const { rd, ok } = L;
console.log('d1594 钱包卡栈位移');
const m = L.design.match(/o=\[\((\d+),([\d.]+)\),\((\d+),([\d.]+)\),\((\d+),([\d.]+)\)\]/);
const px = m ? [+m[1], +m[3], +m[5]] : [], sc = m ? [m[2], m[4], m[6]] : [];
ok(px.join() === '0,60,120', '定稿 o＝' + px.join('/') + 'px（缩放 ' + sc.join('/') + '）');
const app = rd('miniprogram/app.wxss');
const R = n => `.v7.v7 .s-card:nth-child(${n}){--o:${-px[Math.min(n, 3) - 1] * 2 || 0}rpx;--sc:`;
ok(app.includes('.v7.v7 .s-card:nth-child(1){--o:0rpx;--sc:1;}'), '第 1 张 0rpx、缩放 1');
ok(app.includes('.v7.v7 .s-card:nth-child(2){--o:-120rpx;--sc:.95;animation-delay:40ms;}'), '第 2 张 -120rpx（＝60px×2）、.95、错 40ms');
ok(app.includes('.v7.v7 .s-card:nth-child(3){--o:-240rpx;--sc:.9;animation-delay:80ms;}'), '第 3 张 -240rpx（＝120px×2）、.9、错 80ms');
ok(app.includes('.v7.v7 .s-card:nth-child(n+4){--o:-240rpx;--sc:.9;animation-delay:120ms;}'), '第 4 张起同第 3 张位移');
ok(app.includes('fxunstack 520ms cubic-bezier(.34,1.45,.5,1) backwards'), '520ms 弹簧不变');
const fx = rd('lab/v2fx.py');
ok(fx.includes("--o:-120rpx;--sc:.95;animation-delay:40ms") && fx.includes("--o:-240rpx;--sc:.9;animation-delay:80ms") && fx.includes("(n+4){--o:-240rpx"), '生成器 v2fx.py 同值');
ok(/@media \(prefers-reduced-motion:reduce\)\{[^\n]*\.v7\.v7 \.s-card\{animation:none;\}\}/.test(app), '减弱动态：卡栈无动画不变');
L.done('d1594');
