// d1452 · 2026-10-10 F2 A3：导出收发存 sfcRows 复用 shared/fifo，与 kpi 同口径。
// 手算（价涨两批）：10-01 入 10@3000；10-02 出 4；10-03 入 10@4000；10-04 出 8 → 出库成本 12000+(18000+8000)=38000，期末 8 吨@4000=32000（fifoLeft）。
// 同日进出（10-01 入 10@3000、同日出 4）：引擎待核，出库列 0、待核 4 吨，期末结存 6 吨 18000（货已扣住，同 fifoLeft）。
// 先出后进（10-01 出 4，10-02 入 10@3000）：问820 借货补还——缺的 4 吨由 10-02 这批补还，出库列 12000（4×3000）、over 0，期末 6 吨 18000（原：出库列 0、over 4、期末 10 吨 30000）。
// 另：一车两行同批价不同（入库 2 行）、期前出库扣期前车（期初）、金额恒等（期初+入库−出库−待核＝期末）。
// 用法：node lab/d1452_f2_a3_sfc_uses_fifo.js
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths(); require('./load');
const path = require('path'), ROOT = path.join(__dirname, '..');
const K = require(ROOT + '/miniprogram/utils/kpi.js'), F = require(ROOT + '/miniprogram/utils/fifo.js'), P = require(ROOT + '/miniprogram/utils/price.js');
const exp = require(ROOT + '/cloudfunctions/export/index.js')._t;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const IN = (code, date, items) => ({ _id: code, code, mode: 'in', date, items });
const OUT = (code, date, items) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, items });
const S = 'Φ16×9000', inn = (w, amt) => ({ spec: S, weight: w, costAmount: amt, costPrice: amt / w, settled: true });
const sl = (w, amt) => ({ spec: S, weight: w, salePrice: amt / w, saleAmount: amt });
const tot = r => r.rows.reduce((a, x) => ({ open: a.open + (x.openAmt || 0), inn: a.inn + (x.inAmt || 0), out: a.out + (x.outAmt || 0), close: a.close + (x.closeAmt || 0), closeW: a.closeW + (x.closeW || 0) }), { open: 0, inn: 0, out: 0, close: 0, closeW: 0 });
const A = [IN('I1', '2026-10-01', [inn(10, 30000)]), OUT('O1', '2026-10-02', [sl(4, 14000)]), IN('I2', '2026-10-03', [inn(10, 40000)]), OUT('O2', '2026-10-04', [sl(8, 28800)])];
const a = exp.sfcRows(A, [], '2026-10-01', '2026-10-31'), ta = tot(a), ka = K.periodKpi(A, [], '2026-10-01', '2026-10-31');
const fl = F.fifoLeft(F.fifoBuild(A, (it, o) => P.lineCost(it, o.date, []))), fa = fl[S] || { costFen: 0, milli: 0 };
ok(ta.out === 38000 && ta.out === ka.outCost, 'A 出库金额 ' + ta.out + ' ＝ kpi 出库成本 ' + ka.outCost + '（手算 38000）');
ok(ta.close === 32000 && ta.close * 100 === fa.costFen && ta.closeW * 1000 === fa.milli, 'A 期末 ' + ta.closeW + ' 吨 ' + ta.close + ' ＝ fifoLeft（手算 8 / 32000）');
ok(a.rows.length === 2 && a.rows[0].outW === 10 && a.rows[0].outP === 3000 && a.rows[1].outW === 2 && a.rows[1].outAmt === 8000, 'A 两车各一行：第 1 车出 10 吨@3000，第 2 车出 2 吨 8000');
ok(Math.abs(ta.inn - ta.out - ta.close) < 0.005, 'A 金额恒等：入库 70000 − 出库 38000 ＝ 期末 32000');
const D = [IN('I1', '2026-10-01', [inn(10, 30000)]), OUT('O1', '2026-10-01', [sl(4, 14000)])];
const d = exp.sfcRows(D, [], '2026-10-01', '2026-10-31'), td = tot(d), kd = K.periodKpi(D, [], '2026-10-01', '2026-10-31');
ok(td.out === 0 && td.out === kd.outCost && kd.noAvgW === 4, 'D 同日进出：出库列 ' + td.out + ' ＝ kpi 成本 ' + kd.outCost + '，kpi 待核 ' + kd.noAvgW + ' 吨');
ok((d.pend || {})[S] === 4 && td.closeW === 6 && td.close === 18000, 'D 待核 ' + (d.pend || {})[S] + ' 吨记在 pend，期末 ' + td.closeW + ' 吨 ' + td.close + '（手算 4 / 6 / 18000，同 fifoLeft）');
const I = [OUT('O1', '2026-10-01', [sl(4, 14000)]), IN('I1', '2026-10-02', [inn(10, 30000)])];
const i = exp.sfcRows(I, [], '2026-10-01', '2026-10-31'), ti = tot(i), ki = K.periodKpi(I, [], '2026-10-01', '2026-10-31');
ok(ti.out === 12000 && ti.out === ki.outCost && !((i.over || {})[S] > 0) && ki.noAvgW === 0, 'I 先出后进：借货补还，出库列 ' + ti.out + ' ＝ kpi 成本 ' + ki.outCost + '，over ' + (i.over || {})[S] + ' 吨，kpi 待核 ' + ki.noAvgW + '（手算 12000 / 无 / 0）');
ok(ti.closeW === 6 && ti.close === 18000, 'I 期末 6 吨 18000（后入库那车被借走 4 吨：10 − 4）');
const E = [IN('I1', '2026-09-01', [inn(10, 30000)]), OUT('O1', '2026-09-05', [sl(4, 14000)]), OUT('O2', '2026-10-05', [sl(3, 10500)])];
const e = exp.sfcRows(E, [], '2026-10-01', '2026-10-31'), te = tot(e);
ok(e.rows.length === 1 && e.rows[0].openW === 6 && e.rows[0].openAmt === 18000 && e.rows[0].outW === 3 && e.rows[0].outAmt === 9000 && e.rows[0].closeW === 3 && e.rows[0].closeAmt === 9000, 'E 期前出库扣期前车：期初 6 吨 18000，本期出 3 吨 9000，期末 3 吨 9000：' + JSON.stringify(e.rows[0]));
console.log(bad ? '❌ d1452 ' + bad + ' 项不过' : '✅ d1452 全过');
process.exit(bad ? 1 : 0);
