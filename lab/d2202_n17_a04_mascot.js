// d2202 · A04：问 AI 页吉祥物按高度等比缩到预览高度，素材不改，aspectFit，宽随比例
const run = require('./_a7lib');
run('d2202 A04 吉祥物等比', (rd, ok) => {
  const w = rd('pages/aiask/index.wxss'), x = rd('pages/aiask/index.wxml');
  const m = w.match(/\n\.mascot\{\s*width:(\d+)rpx;\s*height:(\d+)rpx;/);
  ok(m && +m[2] === 208, '1 .mascot 高度＝预览 208rpx（实得 ' + (m && m[2]) + '）');
  ok(m && Math.abs(+m[1] / +m[2] - 0.75) < 0.005, '2 宽高比 3:4 不变形（实得 ' + (m && m[1]) + '×' + (m && m[2]) + '）');
  ok(/mascot[^>]*mode="aspectFit"|mode="aspectFit"[^>]*mascot/.test(x), '3 图仍 aspectFit');
  ok(/\.hero\.sm \.mascot\{/.test(w), '4 缩小态保留');
}, [
  { name: '高度还原 200', fn: (f, t) => f === 'pages/aiask/index.wxss' ? t.replace('width:156rpx; height:208rpx;', 'width:150rpx; height:200rpx;') : t },
  { name: '宽度拉变形', fn: (f, t) => f === 'pages/aiask/index.wxss' ? t.replace('width:156rpx; height:208rpx;', 'width:208rpx; height:208rpx;') : t },
  { name: '改成拉伸', fn: (f, t) => f === 'pages/aiask/index.wxml' ? t.replace(/mode="aspectFit"/g, 'mode="scaleToFill"') : t }
]);
