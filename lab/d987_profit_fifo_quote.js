// d987 · 出库定价按用户输入吨数影子分配 FIFO，不用全库均价替代
'use strict';
const assert = require('assert');
// 手算库龄终点固定北京10-07；不得随真实开机日期每天多算一天。
const RealDate = Date, fixedNow = RealDate.parse('2026-10-07T04:00:00Z');
global.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [fixedNow])); }
  static now() { return fixedNow; }
};
const { mkPage } = require('./mpload');
const orders = [
  { _id: 'i1', code: 'I-1', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 5, settled: true, costPrice: 3000 }] },
  { _id: 'i2', code: 'I-2', mode: 'in', date: '2026-10-02', items: [{ spec: 'Φ16×9000', weight: 5, settled: true, costPrice: 3400 }] }
];
const page = mkPage('pages/profit/index.js', { call: async () => [], me: { role: 'boss' } });
page._stock = page.buildStock(orders, []);
page.data = Object.assign({}, page.data, { price: '3500', si: 5, tons: '3', deliver: false, freight: 0 });
page.calc();
assert.strictEqual(page.data.one && page.data.one.even, '3,003', '3 吨只落在第一层：3000 成本＋6 天×0.45 元/吨资金费');
assert.strictEqual(page.data.cost && page.data.cost.qty, '3.000', '保本成本按输入吨数，不按全库 10 吨平均');
assert.strictEqual(page.data.cost && page.data.cost.layers, 1, '本单只使用第一层');

page.data.tons = '7';
page.calc();
assert.strictEqual(page.data.cost && page.data.cost.layers, 2, '跨层报价应使用两层');
assert.strictEqual(page.data.cost && page.data.cost.avg, '3114.29', '7 吨 FIFO 采购成本 = (5×3000+2×3400)/7');

page.data.tons = '11';
page.calc();
assert.strictEqual(page.data.one, null, '超库存的吨数不能显示一个看似确定的盈亏');
assert.match(page.data.quoteNote || '', /超过在库吨数/);

page._stock = page.buildStock([
  { _id: 'u', code: 'I-U', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 5 }] }
], []);
page.data.tons = '2';
page.calc();
assert.strictEqual(page.data.one, null, 'FIFO 首层无成本时不把待核吨当作零成本');
assert.match(page.data.quoteNote || '', /待定价/);
console.log('✅ d987 出库定价 FIFO 输入吨数分配与超量闸全过');
