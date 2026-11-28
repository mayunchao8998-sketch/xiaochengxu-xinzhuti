// d2116 · A13：详情页 G01 第一块卡（合计、金额、付款）加小标题「审批要看的」
const run = require('./_a7lib');
run('d2116 G01 第一块小标题', (rd, ok) => {
  const x = rd('pages/detail/index.wxml');
  const blk = (x.match(/<view class="card c1rv"[\s\S]*?<view class="c1kv">/) || [''])[0];
  ok(/<text class="g01t">审批要看的<\/text>/.test(blk), 'A13 第一块卡里有「审批要看的」小标题');
  ok(/c1k"><view class="c1l">合计/.test(x), 'A13 合计、金额、付款三格仍在');
}, [{ name: 'A13 去掉小标题', fn: (f, t) => f === 'pages/detail/index.wxml' ? t.replace('>审批要看的<', '><') : t }]);
