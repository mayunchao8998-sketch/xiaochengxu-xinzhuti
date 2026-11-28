// 演练 d6953 · 问894 主报告条 11／12／19／21 与负运费：单价金额冲突进待核、批次剩余合计＝引擎、资金半屏合计取原始数且不夹零、显示层走 r2
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
const PR = require('../miniprogram/utils/price.js');
const FS = require('../miniprogram/utils/fundsheet.js');
const SB = require('../miniprogram/utils/specbatch.js');
const PP = require('../miniprogram/utils/planpl.js');
console.log('\n【d6953】问894 数字口径');
// ---- 11 已结算正数行：单价与金额互相矛盾进待核（同负数行），不静默取其一
{
  const lc = (it) => PR.lineCost(it, '2026-09-11', []);
  const bad1 = lc({ spec: 'Φ20×12000', weight: 10, settled: true, costPrice: 3000, costAmount: 31000 });
  eq([bad1.priceConflict, bad1.priced, bad1.amount], [true, false, 0], '11 单价×吨≠金额（差 1000 元）：priceConflict、不计价');
  const good = lc({ spec: 'Φ20×12000', weight: 10, settled: true, costPrice: 3016.67, costAmount: 30166.7 });
  eq([good.priceConflict === true, good.priced, good.amount], [false, true, 30166.7], '11 单价取到分、金额按原值：不冲突');
  const only = lc({ spec: 'Φ20×12000', weight: 10, settled: true, costAmount: 30000 });
  eq([only.price, only.amount, only.priced], [3000, 30000, true], '11 只有金额：单价倒推，不冲突');
}
// ---- 12 批次剩余合计＝引擎剩余
{
  const P = (date, g) => ({ diameter: 20, category: '螺纹钢', date, mill: g + 103, spread: 103 });
  const prices = [P('2026-09-10', 3380), P('2026-09-16', 3440), P('2026-09-22', 3500)];
  const S = 'Φ20×12000';
  const orders = [
    { _id: 'i1', code: 'RK-1', mode: 'in', date: '2026-09-11', items: [{ spec: S, weight: 20, settled: true, costPrice: 3420 }] },
    { _id: 'i2', code: 'RK-2', mode: 'in', date: '2026-09-17', items: [{ spec: S, weight: 28.6 }] },
    { _id: 'o1', code: 'XS-1', mode: 'out', date: '2026-09-16', items: [{ spec: S, weight: 12, saleAmount: 42720 }] },
    { _id: 'o0', code: 'XS-0', mode: 'out', date: '2026-09-05', items: [{ spec: S, weight: 1.5, saleAmount: 5000 }] },   // 先出后入：引擎按借货由后入批次补还
    { _id: 'o2', code: 'XS-2', mode: 'out', date: '2026-09-22', items: [{ spec: S, weight: 9.9, saleAmount: 35046 }] }
  ];
  const R = PR.batchLots(orders, prices, { all: true, end: '2026-09-30', today: '2026-09-30' });
  const E = PR.stockLayers(orders, prices, '2026-09-30').specs;
  const sumL = R.specs.reduce((t, sp) => t + sp.lots.reduce((u, L) => u + L.left, 0), 0);
  const sumE = Object.keys(E).reduce((t, k) => t + E[k].layers.reduce((u, y) => u + y.leftMilli, 0), 0) / 1000;
  ok(Math.abs(sumL - sumE) < 0.0005 && sumE > 0, '12 批次页剩余合计 ' + sumL + ' ＝ 引擎剩余 ' + sumE);
}
// ---- 19 资金半屏：合计取原始数再舍；出库成本不夹零
{
  const x = { limit: 100000, used: 33333, stock: 10000, direct: 30000 };   // 倒减 = −6667（口径不一致）
  const fb = [{ no: 1, date: '08-01', amount: '3.333', used: '1.111', remain: '2.222' }, { no: 2, date: '08-02', amount: '3.333', used: '1.111', remain: '2.222' }, { no: 3, date: '08-03', amount: '3.333', used: '1.111', remain: '2.222' }];
  const t = FS.build('avail', x, fb);
  eq(t.tbl.foot, ['合计', '10.000', '3.333', '6.667'], '19 合计＝原始数 100000／33333／66667 元各自舍到万元，不是三个已舍字符串相加');
  const src = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/fundsheet.js'), 'utf8');
  ok(!/Math\.max\(0,\s*used\s*-\s*stock\s*-\s*direct\)/.test(src), '19 源码里出库成本不再 Math.max(0, …) 夹零');
}
// ---- 21 显示层统一走 r2：30.005×2855 这类半分不少进 1 分
{
  const src = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/specbatch.js'), 'utf8');
  ok(/require\('\.\/fmt\.js'\)/.test(src) && !/toFixed\(2\)/.test(src.replace(/\/\/.*$/gm, '')), '21 specbatch 单价走 fmt.money（r2），不再 toFixed(2)');
  const pl = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/planpl.js'), 'utf8');
  ok(!/Number\([^)]*\)\.toFixed\(2\)|[^2]\)\.toFixed\(2\)/.test(pl.replace(/r2\([^;]*?\)\.toFixed\(2\)/g, '')), '21 planpl 里的 toFixed(2) 全部先过 r2');
  eq([PP.money ? PP.money('1234567.50') : ''], ['1,234,567.50'], '21 planpl.money 只加千分位、两位小数由 r2().toFixed(2) 给');
}
// ---- 负运费：计划侧不夹零（建单／改单／重提／G01／试算）
{
  const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const n = (src.match(/Math\.max\(0,\s*Number\([^)]*freight[^)]*\)/g) || []).length;
  eq([n], [0], '负运费 计划侧不再有 Math.max(0, Number(…freight…)) 夹零');
}
console.log('\n' + (bad ? '❌ d6953 有 ' + bad + ' 处不对' : '✅ d6953 全部通过'));
process.exit(bad ? 1 : 0);
