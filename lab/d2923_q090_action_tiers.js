// d2923 · 2026-10-19 问090：动作三档（够卖 <2 周补货、>10 周控量、其余观望）阈值常量集中一处；边界值
// 纸笔：1.9→补货；2.0→观望（不含）；10.0→观望（不含）；10.1→控量；null（无出货）→观望。夹具：高线 1.6 周补货、螺纹钢 Φ12 40.0 周控量、Φ16 无出货观望。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'ai.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };


ok(BC.BAND_ACT.RESTOCK_WEEKS === 2 && BC.BAND_ACT.CUT_WEEKS === 10 && BC.BAND_ACT.OUT_DAYS === 14 && BC.BAND_ACT.UP_RESTOCK_WEEKS === 4 && BC.BAND_ACT.DN_CUT_WEEKS === 6 && BC.BAND_ACT.CONF_MIN_N === 10, '1 阈值常量集中在 BAND_ACT：2 周、10 周、出货看 14 天（问144 加 4、6 周与回测样本下限 10）');
const t = [[1.9, 'restock'], [0, 'restock'], [2, 'watch'], [5, 'watch'], [10, 'watch'], [10.1, 'cut'], [40, 'cut'], [null, 'watch'], [undefined, 'watch']];
ok(t.every(x => BC.actOf(x[0]) === x[1]), '2 三档边界：' + t.map(x => x[0] + '→' + BC.actOf(x[0])).join('，'));
const c = card();
ok(c.groups.map(g => g.act).join() === 'restock,cut,watch', '3 夹具三组动作：补货、控量、观望（实得 ' + c.groups.map(g => g.act) + '）');
ok(c.head === '先补高线／盘螺，螺纹钢 12～14 控量', '4 顶部结论一句（实得 ' + c.head + '）');
const src = fs.readFileSync(path.join(F.A, 'bandcard.js'), 'utf8').replace(/\/\/.*$/gm, '');
const lits = (src.match(/[<>]=? *(2|10)\b/g) || []);
ok(lits.length === 0, '5 bandcard.js 里不散落写死的 2／10 比较（实得 ' + JSON.stringify(lits) + '）');
// 反证：阈值改一档，夹具动作应变
const keep = BC.BAND_ACT.RESTOCK_WEEKS; BC.BAND_ACT.RESTOCK_WEEKS = 1;
const moved = BC.actOf(1.6); BC.BAND_ACT.RESTOCK_WEEKS = keep;
ok(moved === 'watch' && BC.actOf(1.6) === 'restock', '6 反证：补货阈值 2→1，1.6 周就从补货变观望（改常量真起作用），改回即恢复');
// 反证：作废的出货不影响动作；两周外出货不影响
const c3 = BC.build({ bands: bands(), stock: F.stock(), orders: F.orders().filter(o => !o.voided), prices: F.prices(), day: F.DAY });
ok(c3.groups[0].items[0].weeks === 1.6, '7 去掉作废单后同样 1.6 周（作废单本来就没算）');
done();
