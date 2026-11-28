// -*- coding: utf-8 -*-
// 问197-9 运费直答：纯函数 freightq.ask。判据：认得出的地区给表值；同名不一致不猜；无地区/非运费问句不接；反证删表值就红。
const path = require('path');
const R = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const F = require(path.join(R, 'freight.js')).FREIGHT;
let n = 0, okc = 0;
const ok = (c, m) => { n++; if (c) okc++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
function run(Q) {
  const r1 = Q.ask('送到天镇县运费多少');
  ok(r1.ok && r1.rows[0].v === 38 && /运费（元\/吨） 38\.00/.test(r1.text), '天镇县 38.00 元/吨（表值），数格标签在上');
  ok(!/·/.test(r1.text), '不用「·」串数字');
  const r2 = Q.ask('大同市 城区 运费');
  ok(r2.ok && r2.rows[0].v === 49, '带市名的城区取该市 49');
  const r3 = Q.ask('运到太原市区运费');
  ok(r3.ok && r3.rows[0].v === 0, '太原市区 0.00');
  const r4 = Q.ask('送到城区运费多少');
  const cityVals = Array.from(new Set(F.filter(f => f.region === '城区').map(f => f.v)));
  ok(cityVals.length > 1 ? (!r4.ok && r4.why === 'ambiguous') : r4.ok, '同名「城区」多价时不猜（ambiguous）');
  ok(!Q.ask('今天库存多少').ok && Q.ask('今天库存多少').why === 'not-freight', '非运费问句不接');
  ok(!Q.ask('运费多少').ok && Q.ask('运费多少').why === 'no-region', '没说地区不接');
  return r1;
}
const Q0 = require(path.join(R, 'freightq.js'));
run(Q0);
// 问1081-24：带地区的保本／盈亏／报价问法不是问运费，运费固定流程不抢；明说「运费」的照接
{ const g1 = Q0.ask('Φ16×9000 送到应县保本价'); ok(g1.ok === false && g1.why === 'not-freight', '问1081-24：「送到应县保本价」不被运费直答抢走');
  const g2 = Q0.ask('送到应县报价多少，赚不赚'); ok(g2.ok === false, '问1081-24：「送到应县报价」「赚不赚」不被运费直答抢走');
  const g3 = Q0.ask('送到应县运费多少'); ok(g3.ok === true, '问1081-24：明说运费的照接'); }
// 反证：把表值全改 99，应有断言变红
const saved = F.map(f => f.v); F.forEach(f => { f.v = 99; });
const before = okc; const nb = n;
const out = console.log; const lines = []; console.log = s => lines.push(s);
run(Q0);
console.log = out;
F.forEach((f, i) => { f.v = saved[i]; });
const red = lines.filter(s => /❌/.test(s)).length;
n = nb + 0; okc = before;
ok(red > 0, '反证：表值被改后断言变红（' + red + ' 项）');
console.log('\n共 ' + n + ' 项，通过 ' + okc + '，失败 ' + (n - okc));
process.exit(n === okc ? 0 : 1);
