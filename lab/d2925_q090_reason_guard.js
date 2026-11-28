// d2925 · 2026-10-19 问090：混元一句理由只许出现页面上已有的数；含页面外的数、百分号、超长一律丢弃，界面不显示理由句
// 页面上的数（高线 Φ8）：3320、3320、3370、25、100、3320、3225、56、1.6、18、18、5、20、8。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'band.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };


const it = card().groups[0].items[0];
const good = '近 5 期、近 20 期挂牌价都涨 25.00 元/吨；在库 56.000 吨只够卖 1.6 周，先补货。';
const cases = [
  [good, true, '页面数全在'],
  ['近 20 期涨 100.00 元/吨，价格区间 3,320 到 3,370。', true, '千分位写法的页面数'],
  ['在库 57 吨只够卖 1.6 周', false, '57 不在页面上'],
  ['预计涨到 3400 元/吨', false, '3400 不在页面上'],
  ['有 80% 把握', false, '含百分号'],
  ['', false, '空串'],
  ['先补货。' + '很长'.repeat(70), false, '超 120 字'],
  ['在库 56 吨，够卖 1.6 周\n先补货', false, '含换行']
];
cases.forEach((x, i) => {
  const s1 = BC.checkReason(x[0], it), s2 = AIU.reasonOk(x[0], it);
  ok((s1 !== '') === x[1] && (s2 !== '') === x[1], (i + 1) + ' 云端与小程序两处校验一致：' + x[2] + ' → ' + (x[1] ? '留' : '丢'));
});
// 界面：理由不合格 → 半屏没有理由句；合格 → 有
const mk = r => { const c = card(); c.groups[0].items[0].reason = r; return AIU.bandView(c).groups[0].sheet.reason; };
ok(mk('在库 57 吨只够卖 1.6 周') === '' && mk(good) === good, '9 半屏：不合格不显示理由句（空串），合格原样显示');
// 反证：一个放行一切的坏校验，会把页面外的 57 放进来
const loose = t => String(t || '').trim();
ok(loose('在库 57 吨只够卖 1.6 周') !== '', '10 反证：放行一切的坏校验会放过 57，第 3 项会红');
// 理由里不带成本／货值：REASON_SYS 不含这类字，输入也不含
const inp = JSON.stringify(BC.reasonInput(it, 'restock'));
ok(!/fifo|成本|货值|dlo|dhi/.test(inp) && /挂牌价/.test(inp), '11 喂给混元的输入不含成本／货值（实得 ' + inp.slice(0, 60) + '…）');
done();
