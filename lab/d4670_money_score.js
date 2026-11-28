// -*- coding: utf-8 -*-
// d4670 · 问259-C：考场判分补「钱数」——毛利、成本、在库货值由 lab/ai_bank/score_money.js 在桩数据订单行上按 FIFO 独立算出，再和工具（getMargin、getStockValue）实际回的数逐项比，零容差。
//   a 判分器自测：手算两层 FIFO（30000＋2×3200＝36400，剩 25600）
//   b 默认桩：getMargin 按规格（毛利 -11760）与 getStockValue（66.000 万元）判分通过
//   c 多层桩：加一批入库、Φ18 第一批只剩 60 吨，出库 102 吨跨两层——成本 310200、毛利 -15960、Φ18 货值 17.980 万元，工具必须同数（若误按平均成本会红）
//   反证：r1 工具毛利差 1 元、r2 货值差 0.001 万元、r3 把成本换成加权平均、r4 把 FIFO 换成后进先出，判分器都必须判红；r5 工具没回表也红
const { run, T } = require('./d2690_fn_common');
const M = require('./ai_bank/score_money');
const clone = o => JSON.parse(JSON.stringify(o));
const multi = S => {   // 多层桩：in1 只剩 60 吨，另加 09-10 入库 100 吨 @3100
  const in1 = S.orders.find(o => o._id === 'in1'); in1.items[0].weight = 60; in1.items[0].costAmount = 180000; in1.totalWeight = 60;
  S.orders.push({ _id: 'in3', code: 'RK-3', mode: 'in', voided: false, date: '2026-09-10', party: '山西建龙实业', truck: '晋M00003', settleStatus: 'settled', verified: true, items: [{ spec: 'Φ18×9000', weight: 100, pieces: 40, settled: true, costPrice: 3100, costAmount: 310000 }], totalWeight: 100 });
};
(async () => {
  // a 判分器自测
  const t = [{ mode: 'in', code: 'A', date: '2026-08-01', items: [{ spec: 'x', weight: 10, costAmount: 30000 }] }, { mode: 'in', code: 'B', date: '2026-08-05', items: [{ spec: 'x', weight: 10, costAmount: 32000 }] }, { mode: 'out', code: 'C', date: '2026-08-10', items: [{ spec: 'x', weight: 12, saleAmount: 42000 }] }];
  const a = M.fifo(t, {}).x;
  T.ok(a.成本 === 36400 && a.毛利 === 5600 && a.货值元 === 25600 && a.在库吨 === 8, 'a 判分器自测：成本 36400、毛利 5600、剩 25600（' + a.成本 + '／' + a.毛利 + '／' + a.货值元 + '）');
  const same = M.fifo([{ mode: 'in', code: 'A', date: '2026-08-10', items: [{ spec: 'x', weight: 10, costAmount: 30000 }] }, { mode: 'out', code: 'C', date: '2026-08-10', items: [{ spec: 'x', weight: 5, saleAmount: 20000 }] }], {}).x;
  T.ok(same.销售吨 === 0 && same.未对上吨 === 5 && same.货值元 === 30000, 'a 同日入库不扣层（先后不明），出库挂未对上');

  // b 默认桩
  let S0 = null;
  const mg = await run('o-bT', 'getMargin', { groupBy: 'spec', from: '2026-09-01', to: '2026-09-20' }, S => { S0 = clone(S.orders); });
  const sv = await run('o-bT', 'getStockValue', {});
  const rm = M.scoreMargin(S0, mg, { from: '2026-09-01', to: '2026-09-20' }), rv = M.scoreValue(S0, sv, { asOf: '2026-09-20' });
  T.ok(rm.ok && Number(String((mg.table[0] || {})['毛利（元）']).replace(/,/g, '')) === -11760, 'b 默认桩毛利判分通过（-11760）：' + rm.diffs.join('；'));
  T.ok(rv.ok && /在库货值 66\.000 万元/.test(sv.text), 'b 默认桩货值判分通过（66.000 万元）：' + rv.diffs.join('；'));

  // c 多层桩
  let S1 = null;
  const mg2 = await run('o-bT', 'getMargin', { groupBy: 'spec', from: '2026-09-01', to: '2026-09-20' }, S => { multi(S); S1 = clone(S.orders); });
  const sv2 = await run('o-bT', 'getStockValue', {}, multi);
  const rm2 = M.scoreMargin(S1, mg2, { from: '2026-09-01', to: '2026-09-20' }), rv2 = M.scoreValue(S1, sv2, { asOf: '2026-09-20' });
  const std18 = rm2.std['Φ18×9000'];
  T.ok(std18.成本 === 310200 && std18.毛利 === -15960 && std18.货值元 === 179800, 'c 多层桩标准答案手算：成本 310200、毛利 -15960、剩 179800（' + std18.成本 + '／' + std18.毛利 + '／' + std18.货值元 + '）');
  T.ok(rm2.ok, 'c 多层桩 getMargin 与 FIFO 标准同数：' + rm2.diffs.join('；') + ' 工具=' + JSON.stringify(mg2.table));
  T.ok(rv2.ok, 'c 多层桩 getStockValue 与 FIFO 标准同数：' + rv2.diffs.join('；') + ' 工具=' + String(sv2.text).slice(0, 40));

  // 反证：改工具回的数，判分器必须红
  const r1 = clone(mg2); r1.table[0]['毛利（元）'] = Number(String(r1.table[0]['毛利（元）']).replace(/,/g, '')) + 1;
  T.ok(!M.scoreMargin(S1, r1, { from: '2026-09-01', to: '2026-09-20' }).ok, 'r1 工具毛利差 1 元 → 判红');
  const r2 = clone(sv2); r2.table.forEach(r => { if (/Φ18/.test(r.规格)) r.货值万元 = (Number(r.货值万元) + 0.001).toFixed(3); });
  T.ok(!M.scoreValue(S1, r2, { asOf: '2026-09-20' }).ok, 'r2 货值差 0.001 万元 → 判红');
  const avg = Math.round((180000 + 310000) / 160 * 102);   // 加权平均成本
  const r3 = clone(mg2); r3.table[0]['成本（元）'] = avg; r3.table[0]['毛利（元）'] = Number(String(r3.table[0]['销售额（元）']).replace(/,/g, '')) - avg;
  T.ok(avg !== 310200 && !M.scoreMargin(S1, r3, { from: '2026-09-01', to: '2026-09-20' }).ok, 'r3 把成本换成加权平均（' + avg + '）→ 判红');
  const lifo = Math.round(310000 / 100 * 100 + 180000 / 60 * 2);   // 后进先出：先扣 09-10 那批 100 吨再扣 2 吨旧批
  const r4 = clone(mg2); r4.table[0]['成本（元）'] = lifo; r4.table[0]['毛利（元）'] = Number(String(r4.table[0]['销售额（元）']).replace(/,/g, '')) - lifo;
  T.ok(lifo !== 310200 && !M.scoreMargin(S1, r4, { from: '2026-09-01', to: '2026-09-20' }).ok, 'r4 后进先出（成本 ' + lifo + '）→ 判红');
  T.ok(!M.scoreMargin(S1, { text: '毛利 -15960 元' }, { from: '2026-09-01', to: '2026-09-20' }).ok && !M.scoreValue(S1, { text: '在库货值 54.580 万元' }, {}).ok, 'r5 工具没回表 → 判红（文字对了也不算）');
  T.end();
})();
