// d2920 · 2026-10-19 问090：不足 3 期也下发 enough:false 与 n；区间算法一字未改（对照 改前基线 c0af56a1 的旧版逐字段比）；新字段纸笔对数
// 纸笔（高线 Φ8 逐期 +5，3200→3320，25 期）：drift 5，σ 取下限 10，h=5，中值 3320+25=3345，半宽 1.28×10×√5=28.62，低 r10(3316.38)=3320，高 r10(3373.62)=3370；
//   chg5=3320−3295=25，chg20=3320−3220=100，max20=3320，min20=3225；命中：起点 i=2…19（共 18 个），每个实际值=当期+25 都落进区间，hit20=18，hitN=18。
//   螺纹钢 Φ12 逐期 −5：低 3130，高 3180。Φ16 只 2 期：enough:false，n:2。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'ai.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const bs = bands(), b8 = bs[0], b12 = bs[1], b16 = bs[2];
ok(b16.enough === false && b16.n === 2 && b16.grp === 'l16' && b16.low === undefined, '1 不足 3 期（Φ16 只 2 期）下发 enough:false、n:2、grp，不出区间（实得 ' + JSON.stringify(b16) + '）');
const b0 = PB.priceBand([], F.S8, F.DAY, 5);
ok(b0.enough === false && b0.n === 0, '2 一期都没有：enough:false、n:0');
const b3 = PB.priceBand(F.prices().filter(p => p.category === '高线' && F.DAYS.slice(-3).indexOf(p.date) >= 0), F.S8, F.DAY, 5);
ok(b3.enough === true && b3.n === 3, '3 恰 3 期出区间（边界）');
ok(b8.low === 3320 && b8.high === 3370 && b12.low === 3130 && b12.high === 3180, '4 区间纸笔值：高线 3320～3370、螺纹钢 Φ12 3130～3180（实得 ' + [b8.low, b8.high, b12.low, b12.high] + '）');
ok(b8.chg5 === 25 && b8.chg20 === 100 && b8.max20 === 3320 && b8.min20 === 3225 && b8.hit20 === 18 && b8.hitN === 18, '5 新字段纸笔值：chg5 25、chg20 100、max20 3320、min20 3225、hit20 18/18（实得 ' + [b8.chg5, b8.chg20, b8.max20, b8.min20, b8.hit20, b8.hitN] + '）');
// 算法不变：拿 HEAD（即基线 c0af56a1）的旧版工具对照
const Module = require('module');
function loadAs(src, name) { const fn = path.join(F.A, name), m = new Module(fn, null); m.filename = fn; m.paths = Module._nodeModulePaths(F.A); m._compile(src, fn); return m.exports; }
let oldSrc = '';
try { oldSrc = cp.execFileSync('git', ['show', 'c0af56a1:cloudfunctions/ai/priceband.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 20000 }); } catch (e) { oldSrc = ''; }
ok(oldSrc.length > 500, '6 能取到 改前基线 c0af56a1 的旧版 priceband.js');
if (oldSrc) {
  const OLD = loadAs(oldSrc, 'priceband_head.js');
  const same = (nb, ob) => ['spec', 'asOf', 'enough', 'n', 'horizon', 'from', 'lastDate', 'last', 'ma5', 'ma20', 'chg5', 'chg20', 'drift', 'sigma', 'low', 'high', 'trend'].every(k => JSON.stringify(nb[k]) === JSON.stringify(ob[k]));
  const all = [F.S8, F.S12, F.S16].every(s => {
    const nb = PB.priceBand(F.prices(), s, F.DAY, 5), ob = OLD.priceBand(F.prices(), s, F.DAY, 5);
    if (!ob.enough) return nb.enough === false;
    return same(nb, ob);
  });
  ok(all, '7 三个规格的旧字段（low/high/last/drift/sigma/ma/trend…）与 改前基线 c0af56a1 的旧版逐字段一致，算法未改');
  const TAMP = loadAs(fs.readFileSync(path.join(F.A, 'priceband.js'), 'utf8').replace('Math.max(stdev(recent), 10)', 'Math.max(stdev(recent), 40)'), 'priceband_tamper.js');
  const tb = TAMP.priceBand(F.prices(), F.S8, F.DAY, 5), ob8 = OLD.priceBand(F.prices(), F.S8, F.DAY, 5);
  ok(tb.low !== ob8.low || tb.high !== ob8.high, '8 反证：篡改 σ 下限 10→40 后区间变了，第 7 项的比较能红（篡改 ' + tb.low + '～' + tb.high + ' vs 旧 ' + ob8.low + '～' + ob8.high + '）');
}
done();
