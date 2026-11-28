// 问090 演练共用夹具（不是演练本体）：25 个工作日挂牌价、库存、近两周出货
const path = require('path');
const A = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const HOL = require(path.join(A, 'holiday.js'));
const PRC = require(path.join(A, 'price.js'));
function workdays(n, until) {
  const out = []; let d = until;
  const step = s => { const t = new Date(s + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
  while (out.length < n) { if (HOL.isWorkday(d) !== false) out.push(d); d = step(d); }
  return out.reverse();
}
const DAY = '2026-10-16';
const DAYS = workdays(25, DAY);
// 高线 Φ8 逐期 +5（3200→3320）；螺纹钢 Φ12 逐期 −5（3300→3180）；螺纹钢 Φ16 只 2 期（不足 3 期）
function prices() {
  const ps = [];
  DAYS.forEach((d, i) => {
    ps.push({ diameter: 8, category: '高线', date: d, mill: 3200 + 5 * i, spread: 103 });
    ps.push({ diameter: 12, category: '螺纹钢', date: d, mill: 3300 - 5 * i, spread: 103 });
  });
  DAYS.slice(-2).forEach((d, i) => ps.push({ diameter: 16, category: '螺纹钢', date: d, mill: 3150 + 10 * i, spread: 103 }));
  return ps;
}
const S8 = '高线 Φ8×9000', S12 = '螺纹钢 Φ12×9000', S16 = '螺纹钢 Φ16×9000';
const stock = () => ({
  [S8]: { bal: 56, avg: 3176, pricedW: 56 },
  [S12]: { bal: 100, avg: 3100, pricedW: 100 },
  [S16]: { bal: 30, avg: 3000, pricedW: 30 }
});
const outDay = PRC.stockCutDay(DAY);   // 随演练时钟变（固定时钟下会早于 DAY），订单日期一律相对它取
const minus = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };
function orders() {
  return [
    { mode: 'out', wxStatus: 'done', date: outDay, items: [{ spec: S8, weight: 40 }, { spec: S12, weight: 5 }] },   // 问1081-05：FIFO 出库需闻喜库 wxStatus
    { mode: 'out', wxStatus: 'done', date: minus(outDay, 3), items: [{ spec: S8, weight: 30 }] },
    { mode: 'out', wxStatus: 'done', date: '2026-09-01', items: [{ spec: S8, weight: 999 }] },     // 两周外，不算
    { mode: 'out', wxStatus: 'done', voided: true, date: outDay, items: [{ spec: S8, weight: 888 }] }  // 作废，不算
  ];
}
module.exports = { A, DAY, DAYS, prices, stock, orders, S8, S12, S16, workdays };
