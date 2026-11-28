// G05/G06/G09 演练共用夹具（不是演练编号）：按 weeklyreport.build 真封存一份「上一完整周 10-05～10-11」快照。
// 样本（纸笔）：Φ20×12000 层 A 40 吨@900（09-15）、B 25 吨@1000（09-25）、C 60 吨@1010（10-05），三层剩余吨不同；封存日指导价 910。
//   整规格成本 36000+25000+60600＝121600；现价值 910×125＝113750；浮亏 −7850 元（最重）。
//   Φ16×9000：10 吨@950（10-01），指导价 940 → 浮亏 −100 元。
//   Φ25×12000：20 吨@900（09-20），10-08 出 10 吨 售 8500（亏 500，本周亏损单 O1），剩 10 吨@900，指导价 920 → 不亏。
//   待审计划 P1：Φ20 30 吨@950（账面先出 A 层 900＋利息 → 赚；整规格均价 972.8 → 亏：账面赚、整规格亏）。
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WR = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
const P20 = 'Φ20×12000', P16 = 'Φ16×9000', P25 = 'Φ25×12000';
const src = rows => ({ complete: true, stable: true, rows });
const IN = (id, date, spec, w, price) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec, weight: w, settled: true, costPrice: price, costAmount: w * price }] });
const OUT = (id, date, spec, w, amt) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, voided: false, payStatus: 'paid', totalWeight: w, items: [{ spec, weight: w, saleAmount: amt }] });
const PR = (dia, guide) => ({ diameter: dia, category: '螺纹钢', date: '2026-10-09', mill: guide + 103, spread: 103 });
const orders = () => [IN('A', '2026-09-15', P20, 40, 900), IN('B', '2026-09-25', P20, 25, 1000), IN('C', '2026-10-05', P20, 60, 1010),
  IN('D', '2026-10-01', P16, 10, 950), IN('E', '2026-09-20', P25, 20, 900), OUT('O1', '2026-10-08', P25, 10, 8500)];
const prices = () => [PR(20, 910), PR(16, 940), PR(25, 920)];
const plan = (id, status, w, pr, t) => { const rows = [{ cat: '螺纹钢', spec: P20, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return { _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', planDate: '2026-10-09', delivery: 'self', payMode: 'credit', rows,
    totalWeight: w, logs: [], createTime: new Date(Date.parse('2026-10-09T01:00:00Z') + (t || 0) * 60000) }; };
const plans = () => [plan('P1', 'pending', 30, 950)];
function sealed(o, W) {
  o = o || {};
  const r = (W || WR).build({ sources: { orders: src(o.orders || orders()), prices: src(o.prices || prices()), plans: src(o.plans || plans()), users: src([]), millstock: src([{ _id: 'CONFIG', fundBatches: [] }]) },
    today: '2026-10-12', asOfMs: Date.parse('2026-10-12T01:00:00Z'), approvalHours: 24, period: { kind: 'custom', start: '2026-10-05', end: '2026-10-11' }, scopeKey: 'role:boss' });
  const d = JSON.parse(JSON.stringify(Object.assign({}, r, { _id: 'role:boss|2026-10-05|2026-10-11|1', scopeKey: 'role:boss', snapshotStatus: 'sealed', revision: 1, asOfBJ: '2026-10-12 09:00', period: Object.assign({}, r.period, { kind: 'lastWeek' }) })));
  return o.mut ? o.mut(d) : d;
}
module.exports = { WR, sealed, orders, prices, plans, plan, IN, OUT, PR, P20, P16, P25 };
