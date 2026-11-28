// G22～G29 演练共用夹具（不是演练编号）：按 weeklyreport.build 真封存「上一完整周 10-05～10-11」，今天 10-12。
// 纸笔：Φ20×12000、Φ25×12000 各 07-01 入 200 吨@900（成本层恒 900）。
//   本周（10-05～10-11）Φ20 出库各 3 笔×10 吨：宏远 880、恒基 1000、华澳 1010 → 均价 963.33，宏远低 83.33 元/吨、让利 2,500；宏远成本 900 → 毛利 −200×… 为负。
//   上周（09-28～10-04）Φ20 恒基 2 笔×10 吨@1000（毛利率 10%）。
//   老客户X：Φ25 每 14 天一单（08-01、08-15、08-29，各 5 吨@1000），今天 10-12 距上次 44 天。
//   作废：本周内作废 Φ20 出库 3 单×10 吨（计入）；另有「超卖作废」「寄存货」「上周作废」各一单（不计）。
//   本周入库 Φ20 150 吨@900（10-06）→ 进 150、出 90、净增 60。
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WR = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
const P20 = 'Φ20×12000', P25 = 'Φ25×12000';
const src = rows => ({ complete: true, stable: true, rows });
const IN = (id, date, spec, w, price, x) => Object.assign({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec, weight: w, settled: true, costPrice: price, costAmount: w * price }] }, x || {});
const OUT = (id, date, spec, w, price, cust, x) => Object.assign({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, voided: false, payStatus: 'paid', customerName: cust, party: cust, totalWeight: w, items: [{ spec, weight: w, saleAmount: w * price }] }, x || {});
const PR = (dia, guide) => ({ diameter: dia, category: '螺纹钢', date: '2026-10-09', mill: guide + 103, spread: 103 });
const orders = o => {
  o = o || {};
  const p = o.price || { 宏远: 880, 恒基: 1000, 华澳: 1010 }, L = [
    IN('I20', '2026-07-01', P20, 200, 900), IN('I25', '2026-07-01', P25, 200, 900), IN('IW', '2026-10-06', P20, o.inWeek === undefined ? 150 : o.inWeek, 900),
    OUT('X1', '2026-08-01', P25, 5, 1000, '老客户X'), OUT('X2', '2026-08-15', P25, 5, 1000, '老客户X'), OUT('X3', '2026-08-29', P25, 5, 1000, '老客户X'),
    OUT('H0', '2026-09-29', P20, 10, 1000, '恒基'), OUT('H00', '2026-10-03', P20, 10, 1000, '恒基')];
  [['宏远', 'A'], ['恒基', 'B'], ['华澳', 'C']].forEach(([c, t]) => { for (let i = 1; i <= 3; i++) L.push(OUT(t + i, '2026-10-0' + (4 + i + (t === 'B' ? 0 : t === 'C' ? 0 : 0)), P20, 10, p[c], c)); });
  const V = (id, day, x) => OUT(id, '2026-10-03', P20, 10, 950, '宏远', Object.assign({ voided: true, voidTime: new Date('2026-10-' + day + 'T03:00:00Z') }, x || {}));
  L.push(V('V1', '08'), V('V2', '09'), V('V3', '10'), V('V4', '09', { voidKind: 'oversold' }), V('V5', '09', { stockOwner: '外单位' }), V('V6', '02'));
  return L;
};
const prices = () => [PR(20, 910), PR(25, 920)];
function sealed(o, W) {
  o = o || {};
  const r = (W || WR).build({ sources: { orders: src(o.orders || orders(o)), prices: src(o.prices || prices()), plans: src([]), users: src([]), millstock: src([{ _id: 'CONFIG', fundBatches: [] }]) },
    today: '2026-10-12', asOfMs: Date.parse('2026-10-12T01:00:00Z'), approvalHours: 24, period: { kind: 'custom', start: '2026-10-05', end: '2026-10-11' }, scopeKey: 'role:boss' });
  const d = JSON.parse(JSON.stringify(Object.assign({}, r, { _id: 'role:boss|2026-10-05|2026-10-11|1', scopeKey: 'role:boss', snapshotStatus: 'sealed', revision: 1, asOfBJ: '2026-10-12 09:00', period: Object.assign({}, r.period, { kind: 'lastWeek' }) })));
  return o.mut ? o.mut(d) : d;
}
module.exports = { WR, sealed, orders, prices, IN, OUT, PR, P20, P25 };
