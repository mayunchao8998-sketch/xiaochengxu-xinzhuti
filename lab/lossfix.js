// 问055～057 配套：亏损闸改成「算不出／待核估不出＝送领导确认」之后，旧演练里「没有任何库存层就卖」的造数会被送审。
// 这里给它们一张带成本的底货（每规格 3000 吨，每吨 100 元，早于任何演练日期），让销售结算照原样算盈利、照原样走完；断言一字不动。
'use strict';
const { S } = require('./load');
const SPECS = require('./seedstock').SPECS;
function order() {
  return {
    _id: 'SEED-IN-COST', code: 'RK20260101-98', mode: 'in', date: '2026-01-01',
    voided: false, settleStatus: 'none', party: '山西建龙实业', truck: '晋SEED02',
    items: SPECS.concat(['Φ6', 'Φ20', 'Φ22']).map(function (sp) { return { spec: sp, grade: 'HRB400E', pieces: 999, weight: 3000, settled: true, costPrice: 100, costAmount: 300000 }; }),
    totalWeight: 3000 * (SPECS.length + 3), logs: []
  };
}
function inject() {
  if (!Array.isArray(S.orders)) S.orders = [];
  if (!S.orders.some(function (o) { return o && o._id === 'SEED-IN-COST'; })) S.orders.unshift(order());
}
// 整单重置型演练（S.orders = [...] 反复重造）：每次赋值后在末尾补一张带成本底货
function auto() {
  let cur = S.orders;
  Object.defineProperty(S, 'orders', {
    configurable: false, enumerable: true,
    get: function () { return cur; },
    set: function (v) {
      cur = v;
      if (Array.isArray(cur) && !cur.some(function (o) { return o && o._id === 'SEED-IN-COST'; })) cur.push(order());
    }
  });
  S.orders = cur || [];
}
module.exports = { order: order, inject: inject, auto: auto };
