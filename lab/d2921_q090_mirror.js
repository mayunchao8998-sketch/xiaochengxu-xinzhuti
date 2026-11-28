// d2921 · 2026-10-19 问090：i ai 与 api 两份 priceband.js 必须逐字节镜像；反证少一个字节就红
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'ai.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const a = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'priceband.js'));
const b = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'priceband.js'));
ok(Buffer.compare(a, b) === 0, '1 cloudfunctions/ai/priceband.js 与 cloudfunctions/api/priceband.js 逐字节一致（' + a.length + ' 字节）');
ok(Buffer.compare(a, Buffer.concat([b, Buffer.from(' ')])) !== 0, '2 反证：一份多一个空格，比较就红');
// 两份算出的结果也一样（api 一侧在 api 目录直接 require）
let A2 = null; try { A2 = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'priceband.js')); } catch (e) { console.log(String(e.message).slice(0, 120)); }
ok(A2 && JSON.stringify(A2.priceBand(F.prices(), F.S8, F.DAY, 5)) === JSON.stringify(PB.priceBand(F.prices(), F.S8, F.DAY, 5)), '3 api 一侧算出的区间与 ai 一侧一模一样');
ok(A2 && typeof A2.grpOf === 'function' && A2.grpOf('螺纹钢 Φ14') === 'l12' && A2.grpOf('螺纹钢 Φ16') === 'l16' && A2.grpOf('盘螺 Φ8') === 'gx' && A2.grpOf('高线 Φ8') === 'gx', '4 分组：高线盘螺一组、螺纹钢 12～14、螺纹钢 16～32');
done();
