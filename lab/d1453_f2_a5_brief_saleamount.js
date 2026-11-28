// d1453 · 2026-10-10 F2 A5：brief 销售额取行 saleAmount（同 kpi），不再按行 round(吨×单价)。
// 样本：3.333 吨 × 3000，saleAmount 录 10000（吨×单价＝9999）；两行各 3.333 吨、saleAmount 各 10000，当日合计 20000。
// 手算：brief 当日销售额＝10000（累计 10000）＝kpi.outSale；多行 20000。镜像 brief.js 两份逐字一致。
// 用法：node lab/d1453_f2_a5_brief_saleamount.js
const path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..');
const K = require(ROOT + '/miniprogram/utils/kpi.js'), B = require(ROOT + '/miniprogram/utils/brief.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const S = 'Φ16×9000';
const IN = { _id: 'I1', code: 'I1', mode: 'in', date: '2026-10-01', items: [{ spec: S, weight: 10, costAmount: 30000, costPrice: 3000, settled: true }] };
const O1 = { _id: 'O1', code: 'O1', mode: 'out', wxStatus: 'done', date: '2026-10-02', totalSale: 10000, items: [{ spec: S, weight: 3.333, salePrice: 3000, saleAmount: 10000 }] };
const b1 = B.buildBrief([IN, O1], [], {}, '2026-10-02'), k1 = K.periodKpi([IN, O1], [], '2026-10-02', '2026-10-02');
ok(b1.out.sale === 10000 && b1.out.sale === k1.outSale, '单行：brief 当日销售额 ' + b1.out.sale + ' ＝ kpi ' + k1.outSale + '（手算 10000，旧算法 9999）');
const O2 = { _id: 'O2', code: 'O2', mode: 'out', wxStatus: 'done', date: '2026-10-02', totalSale: 10000, items: [{ spec: S, weight: 3.333, salePrice: 3000, saleAmount: 10000 }] };
const b2 = B.buildBrief([IN, O1, O2], [], {}, '2026-10-02');
ok(b2.out.sale === 20000, '两单合计 ' + b2.out.sale + '（手算 20000）');
ok(b1.saleAll === b1.out.sale, '单头 totalSale 累计 ' + b1.saleAll + ' 对 行销售额 ' + b1.out.sale + ' 一致');
const O3 = { _id: 'O3', code: 'O3', mode: 'out', wxStatus: 'done', date: '2026-10-03', totalSale: 0, items: [{ spec: S, weight: 1, salePrice: 0, saleAmount: 0 }] };
const b3 = B.buildBrief([IN, O1, O3], [], {}, '2026-10-03');
ok(b3.out.sale === 0, '没录金额的行不进销售额（得 ' + b3.out.sale + '）');
ok(fs.readFileSync(ROOT + '/miniprogram/utils/brief.js', 'utf8') === fs.readFileSync(ROOT + '/cloudfunctions/dailyExportMail/brief.js', 'utf8'), 'brief.js 两份镜像逐字一致');
console.log(bad ? '❌ d1453 ' + bad + ' 项不过' : '✅ d1453 全过');
process.exit(bad ? 1 : 0);
