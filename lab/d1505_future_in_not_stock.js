// d1505 · 2026-10-10 用户令「未来单不算在库」之一：日期在今天（北京日）之后的入库单，不进当前在库吨、均价、货值。
// 样本（纸笔）：今天 2026-10-10。10-01 入 10 吨 @3000＝30,000；10-12 入 20 吨 @3200＝64,000（未来）。
//   当前在库＝10 吨、均价 3000、货值 30,000（不是 30 吨、3133.33、94,000）；库龄只算 10-01 那批＝9 天；批次余量 10 吨。
// 另：只有未来入库的规格＝没有在库；未来单本身一条不删不改（数组原样）。
// 用法：node lab/d1505_future_in_not_stock.js
const C = require('./g2_future_common'); const { probe } = require('./g2_future_checks');
const { ok, near, inn, out } = C;
(async () => {
  const orders = [inn('2026-10-01', 10, 3000), inn('2026-10-12', 20, 3200)];
  const snap = JSON.stringify(orders);
  const r = await probe(orders);
  Object.keys(r).forEach(k => {
    const v = r[k];
    if (/^stockRemain/.test(k)) ok(near(v.weight, 10) && near(v.cost, 30000) && near(v.pricedW, 10) && Math.round(v.cost / v.pricedW) === 3000, k + ' 在库 10 吨／货值 30,000／均价 3000（实得 ' + v.weight + '／' + v.cost + '／' + v.pricedW + '）');
    else if (/^movingPool/.test(k)) ok(near(v.inW, 10), k + ' 入库累计只含已到日的 10 吨（实得 ' + v.inW + '）');
    else if (k === 'holdDays') ok(near(v.age, 9), '库龄只算 10-01 那批＝9 天（实得 ' + v.age + '）');
    else ok(near(v.weight, 10), k + ' 在库 10 吨（实得 ' + v.weight + '）');
  });
  const only = await probe([inn('2026-10-15', 7, 3100)]);
  ok(Object.keys(only).every(k => !('weight' in only[k]) || near(only[k].weight, 0)), '只有未来入库的规格：各入口在库都是 0（' + Object.keys(only).filter(k => 'weight' in only[k] && !near(only[k].weight, 0)).join('、') + '）');
  ok(JSON.stringify(orders) === snap && orders.length === 2, '未来单本身不删不改（单据数组原样，仍 2 张）');
  C.done();
})();
