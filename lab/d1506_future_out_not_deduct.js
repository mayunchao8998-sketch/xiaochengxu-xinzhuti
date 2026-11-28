// d1506 · 「未来单不算在库」之二：日期在今天之后的出库单，不扣当前在库吨、不占货值。
// 样本（纸笔）：今天 2026-10-10。10-01 入 10 吨 @3000；10-05 出 2 吨（已发生）；10-11 出 4 吨、10-12 出 1 吨（未来）。
//   当前在库＝10−2＝8 吨、货值 8×3000＝24,000、均价 3000（不是 3 吨）；超卖 0；未来出库不引出「卖超」。
// 另：入 10-01 5 吨，只有 10-11 出 9 吨（未来、比库存多）→ 当前仍在库 5 吨、超卖 0。
// 用法：node lab/d1506_future_out_not_deduct.js
const C = require('./g2_future_common'); const { probe } = require('./g2_future_checks');
const { ok, near, inn, out } = C;
(async () => {
  const orders = [inn('2026-10-01', 10, 3000), out('2026-10-05', 2), out('2026-10-11', 4), out('2026-10-12', 1)];
  const snap = JSON.stringify(orders);
  const r = await probe(orders);
  Object.keys(r).forEach(k => {
    const v = r[k];
    if (/^stockRemain/.test(k)) ok(near(v.weight, 8) && near(v.cost, 24000) && near(v.over, 0) && Math.round(v.cost / v.pricedW) === 3000, k + ' 在库 8 吨／24,000／均价 3000／超卖 0（实得 ' + v.weight + '／' + v.cost + '／' + v.over + '）');
    else if (/^movingPool/.test(k)) ok(near(v.outW, 2), k + ' 出库累计只含已到日的 2 吨（实得 ' + v.outW + '）');
    else if (k === 'holdDays') ok(near(v.age, 9), '库龄＝9 天（实得 ' + v.age + '）');
    else ok(near(v.weight, 8), k + ' 在库 8 吨（实得 ' + v.weight + '）');
  });
  const big = await probe([inn('2026-10-01', 5, 3000), out('2026-10-11', 9)]);
  ok(Object.keys(big).every(k => !('weight' in big[k]) || near(big[k].weight, 5)), '未来出库比库存还多：各入口在库仍 5 吨');
  ok(Object.keys(big).filter(k => /^stockRemain/.test(k)).every(k => near(big[k].over, 0)), '未来出库不造出超卖吨');
  ok(JSON.stringify(orders) === snap && orders.length === 4, '未来单本身不删不改（仍 4 张）');
  C.done();
})();
