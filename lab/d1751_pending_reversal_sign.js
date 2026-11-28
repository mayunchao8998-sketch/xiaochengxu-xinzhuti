// d1751 · 2026-10-11 审核补（终审 P1-3 连带）：冲回一张待核出库时，看板期间的待核吨要按行的正负减回去。
// 引擎（shared/fifo.js）在冲回行上记的待核吨是不带号的量，周报靠「pendMilli > 0」认整行待核（weeklyreport.js windowOf），引擎不能改号；
// 看板聚合 kpi.fifoWin 按行本身正负还原。样本：9 月入 10 吨未定价、出 2 吨@3500（待核）；10 月更正 −1 吨/−3500。
//   9 月待核 2 吨／待核收入 7000；10 月待核 −1 吨／待核收入 −3500；两月合计待核 1 吨／3500；成本、毛利始终 0。
// 撤修：D1751_REVERT=1 把 fifoWin 换回「直接加 X.pendMilli」，10 月待核吨变 +1、两月合计变 3，应红。
const fs = require('fs'), path = require('path'), Module = require('module');
const P = ['miniprogram/utils/kpi.js', 'cloudfunctions/api/kpi.js', 'cloudfunctions/ai/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js'];
function loadKpi(rel) {
  const file = path.join(__dirname, '..', rel); let src = fs.readFileSync(file, 'utf8');
  if (process.env.D1751_REVERT) {
    const a = 'const pm = X.milli < 0 ? -Math.abs(X.pendMilli) : X.pendMilli;';
    if (!src.includes(a)) throw Error('撤修锚点不在 ' + rel);
    src = src.replace(a, 'const pm = X.pendMilli;');
  }
  const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)); m._compile(src, file); return m.exports;
}
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 0.0051, SP = 'Φ16×9000';
const orders = [
  { _id: 'I1', mode: 'in', voided: false, date: '2026-09-01', code: 'IN-1', party: '厂', items: [{ spec: SP, weight: 10 }], logs: [] },
  { _id: 'O1', mode: 'out', wxStatus: 'done', voided: false, date: '2026-09-10', code: 'OUT-1', party: '甲', totalWeight: 2, totalSale: 7000, items: [{ spec: SP, weight: 2, salePrice: 3500, saleAmount: 7000 }], logs: [] },
  { _id: 'C1', mode: 'out', wxStatus: 'done', voided: false, date: '2026-10-05', code: 'OUT-1-C1', correctsCode: 'OUT-1', party: '甲', totalWeight: -1, totalSale: -3500, items: [{ spec: SP, weight: -1, salePrice: 3500, saleAmount: -3500 }], logs: [] }
];
P.forEach(rel => {
  const K = loadKpi(rel);
  const s = K.periodKpi(orders, [], '2026-09-01', '2026-09-30'), o = K.periodKpi(orders, [], '2026-10-01', '2026-10-31'), all = K.periodKpi(orders, [], '2026-09-01', '2026-10-31');
  ok(s.basis === 'booking' && o.basis === 'booking', rel + ' 口径 booking（实得 ' + s.basis + '／' + o.basis + '）');
  ok(near(s.noAvgW, 2) && near(s.sale, 7000) && near(s.gSale, 0) && near(s.cost, 0) && near(s.gross, 0), rel + ' 9 月待核 2 吨、销售额 7000、计毛利收入 0、成本 0、毛利 0（实得 ' + [s.noAvgW, s.sale, s.gSale, s.cost, s.gross] + '）');
  ok(near(o.noAvgW, -1) && near(o.sale, -3500) && near(o.gSale, 0) && near(o.cost, 0) && near(o.gross, 0), rel + ' 10 月待核 −1 吨、销售额 −3500、其余 0（实得 ' + [o.noAvgW, o.sale, o.gSale, o.cost, o.gross] + '）');
  ok(near(all.noAvgW, 1) && near(all.sale, 3500) && near(s.noAvgW + o.noAvgW, all.noAvgW), rel + ' 两月合计待核 1 吨、销售额 3500，分月相加＝合计（实得 ' + [all.noAvgW, all.sale] + '）');
  ok(near(s.outW, 2) && near(o.outW, -1), rel + ' 出库吨 9 月 2、10 月 −1（实得 ' + [s.outW, o.outW] + '）');
});
// 引擎不改号：与锁定版 a7cb1772 的 shared/fifo.js 逐字相同由 d609 的 held 断言守（待核冲回行 pendMilli 仍为正）
const F = require('../shared/fifo.js');
ok(/X\.pendMilli \+= n; X\.pendSaleFen \+= sale/.test(fs.readFileSync(path.join(__dirname, '../shared/fifo.js'), 'utf8')), '引擎冲回分支仍记不带号的待核吨（周报口径不动）');
console.log(bad ? '\n❌ d1751 有 ' + bad + ' 项不过（共 ' + n + ' 项）' : '\n✅ d1751 全部通过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
