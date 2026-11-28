// d2922 · 2026-10-19 问090：库存侧——在库吨、近两周出货算够卖周、货值下沿／上沿（万元 3 位）、FIFO 成本、界面小数位
// 纸笔：高线 Φ8 在库 56 吨；近 14 天出货 40+30=70 吨（两周外 999、作废 888 不算）→ 周均 35 吨→ 够卖 56/35=1.6 周；
//   货值下沿=56×(3320−3320)/10000=0.000，上沿=56×(3370−3320)/10000=0.280 万元；FIFO 成本 3176.00。
//   螺纹钢 Φ12 在库 100 吨，出货 5 吨→ 周均 2.5→ 够卖 40.0 周；货值下沿=100×(3130−3180)/10000=−0.500，上沿=0.000。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'band.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const c = card(), g = k => c.groups.filter(x => x.grp === k)[0], it8 = g('gx').items[0], it12 = g('l12').items[0];
ok(it8.tons === 56 && it8.weekly === 35 && it8.weeks === 1.6, '1 高线 Φ8：在库 56 吨、周均出货 35、够卖 1.6 周（两周外、作废单不算）（实得 ' + [it8.tons, it8.weekly, it8.weeks] + '）');
ok(it8.dlo === 0 && it8.dhi === 0.28 && it12.dlo === -0.5 && it12.dhi === 0, '2 货值下沿／上沿（万元）纸笔值：高线 0／0.28，Φ12 −0.5／0（实得 ' + [it8.dlo, it8.dhi, it12.dlo, it12.dhi] + '）');
ok(it8.fifo === 3176 && it12.fifo === 3100, '3 FIFO 成本线来自库存里的 FIFO 均价（3176、3100）');
ok(g('l12').weeks === 40 && g('gx').weeks === 1.6 && g('l16').weeks === null, '4 组级够卖周：1.6、40.0；没有出货的组给 null（不编数）');
const v = AIU.bandView(c), cells = v.groups[0].main.imp.map(x => x.k + '=' + x.v).concat('够卖=' + v.groups[0].main.weeks).join('|');
ok(/^在库=56\.000\|货值中位=[^|]+\|货值下沿=0\.000\|货值上沿=\+0\.280\|够卖=1\.6$/.test(cells), '5 首屏数格小数位：周 1 位、万元 3 位带正负号（实得 ' + cells + '）');
const sh = v.groups[0].main.basis.map(x => x.k + '=' + x.v).join('|'), shc = v.groups[0].sheet.chart;
ok(sh === '近 5 期=+25.00|近 20 期=+100.00|20 期位置=100' && v.groups[0].sheet.px.map(x => x.v + '/' + x.v2).join('|') === '3,320.00/0.000|3,345.00/+0.140|3,370.00/+0.280', '6 依据三格与半屏三情形：元 2 位千分位、万元 3 位带正负号、位置取整（实得 ' + sh + '）');
const v12 = AIU.bandView(c).groups[1].main.imp.map(x => x.k + '=' + x.v).join('|');
ok(/货值下沿=−0\.500/.test(v12), '7 负货值用真正的减号 − 且带 3 位（实得 ' + v12 + '）');
// 反证：如果货值算反（用 last−low），第 2 项的期望必然不等
const wrong = Math.round(56 * (3320 - 3370) / 10000 * 1000) / 1000;
ok(wrong !== it8.dhi, '8 反证：把上沿算反得 ' + wrong + '，与纸笔 0.28 不等，第 2 项能红');
// 反证：未来单/作废单进出货会让够卖周变化
const dirty = F.orders().concat([{ mode: 'out', date: F.DAY, items: [{ spec: F.S8, weight: 1000 }], voided: false }]);
const c2 = BC.build({ bands: bands(), stock: F.stock(), orders: dirty, prices: F.prices(), day: F.DAY });
ok(c2.groups[0].items[0].weeks !== 1.6, '9 反证：多一笔两周内的出货，够卖周就变（' + c2.groups[0].items[0].weeks + '）——出货确实在起作用');
done();
