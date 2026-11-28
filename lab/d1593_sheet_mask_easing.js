// d1593 · E11b 路 P096：半屏遮罩淡入缓动照定稿 07（.go .e7 .mk7 fadein 460ms @E＝cubic-bezier(.2,.8,.2,1)）；弹层 460ms cubic-bezier(.25,.9,.3,1)、位移 0→72% -7px→0 不变（-14rpx）；.lite 无动画。
const L = require('./lib159')('D1593'); const { rd, ok } = L;
console.log('d1593 半屏遮罩缓动');
const c = rd('miniprogram/components/sheet/index.wxss');
ok(/\.go \.e7 \.mk7\{animation:fadein 460ms @E;/.test(L.design) && /EASE='cubic-bezier\(\.2,\.8,\.2,1\)'/.test(require('fs').readFileSync(__dirname + '/../docs/设计/动效光效-20261004/_src/gen.py', 'utf8')), '定稿：遮罩 fadein 460ms，@E＝cubic-bezier(.2,.8,.2,1)');
ok(/\.sheet-mask\{ animation:fxmaskin 460ms cubic-bezier\(\.2,\.8,\.2,1\) both; \}/.test(c), '遮罩淡入 460ms cubic-bezier(.2,.8,.2,1)');
ok(/\.sheet\{ animation:fxsheetup 460ms cubic-bezier\(\.25,\.9,\.3,1\) both; \}/.test(c), '弹层 460ms cubic-bezier(.25,.9,.3,1) 不变');
ok(L.kf(c, 'fxmaskin') === '@keyframesfxmaskin{from{opacity:0;}to{opacity:1;}}'.replace(/;/g, ';').replace(/;}/g, '}') || /@keyframesfxmaskin\{from\{opacity:0;?\}to\{opacity:1;?\}\}/.test(L.kf(c, 'fxmaskin')), '遮罩关键帧 0→1，同定稿 fadein');
ok(/72%\{ transform:translateY\(-14rpx\)/.test(c) && /-7px/.test(L.design), '弹层过冲 72% -14rpx（＝定稿 -7px×2）不变');
ok(/\.sheet\.lite, \.sheet-mask\.lite\{ animation:none; \}/.test(c) && /@media \(prefers-reduced-motion:no-preference\)\{\n\.sheet\{/.test(c), '.lite 无动画；动画只在 no-preference 内');
ok(/\.sheet-mask\.out\{ visibility:visible; animation:fxmaskout 320ms cubic-bezier\(\.25,\.9,\.3,1\) both; \}/.test(c), '收起遮罩 320ms 不动（定稿无关键帧可比）');
L.done('d1593');
