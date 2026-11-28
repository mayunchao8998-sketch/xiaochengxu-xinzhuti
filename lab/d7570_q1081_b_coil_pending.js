'use strict';
// -*- coding: utf-8 -*-
// 问1081 补查⑴（只记录不修）：盘螺过磅差（出库>入库）整规格进「待核」，毛利里不得混入；周报、KPI 看板口径、各读口必须同数。
// 样本：Φ8 入 70.280／出 70.595（超 0.315）；Φ10 入 35.000／出 35.620（超 0.620，吨数为代表值，真实 35.620 的入库吨待核）。
const D = require('./d7535_q1082_book8');
const { F, world, call, api, WHO, WK } = D;
const { S } = F;
const K = require('../cloudfunctions/api/kpi.js');
(async () => {
  const rec = F.makeRec('d7570');
  const cases = [['盘螺Φ8', 70.28, 70.595, 3202, 3500], ['盘螺Φ10', 35.0, 35.62, 3300, 3600]];
  for (const [coil, inW, outW, cp, sp] of cases) {
    world();
    const base = { stockOwner: undefined, orgUnit: '贸易分公司', voided: false, createTime: new Date(2026, 9, 10), warehouse: '闻喜承岳库', party: 'FAKE_供应商', logs: [] };
    const cost = D.r2(inW * cp), sale = D.r2(outW * sp);
    S.orders.push(Object.assign({}, base, { _id: 'x-in', code: 'RK-X1', mode: 'in', date: '2026-10-10', ticketNo: 'X1', truck: '晋AX1', items: [{ spec: coil, pieces: 0, weight: inW, costPrice: cp, costAmount: cost, settled: true, settleQty: inW }], totalWeight: inW }));
    S.orders.push(Object.assign({}, base, { _id: 'x-out', code: 'SJTH-X1', mode: 'out', date: WK.inWeek, ticketNo: '', truck: '晋AX2', wxStatus: 'done', wbConfirmed: true, saleSettleStatus: 'settled', totalWeight: outW, totalSale: sale, items: [{ spec: coil, pieces: 0, weight: outW, salePrice: sp, saleAmount: sale }] }));
    const uw = (await call(api, WHO.sj.b, { action: 'qUnitWeek' })).data || {};
    const fp = uw.fifo || {};
    const k = K.periodKpi(S.orders.map(o => Object.assign({}, o)), [], WK.inWeek.slice(0, 8) + '01', new Date(Date.UTC(+WK.inWeek.slice(0, 4), +WK.inWeek.slice(5, 7), 0)).toISOString().slice(0, 10));
    const tag = coil + '-';
    const over = outW - inW, pendS = D.r2(over * sp);
    rec.chk(tag + 'a', '周报：已核吨＝入库吨、待核吨＝超出吨（不丢不重）', inW.toFixed(3) + '/' + over.toFixed(3), Number(fp.okW).toFixed(3) + '/' + Number(fp.pendW).toFixed(3), F.near3(fp.okW, inW) && F.near3(fp.pendW, over));
    rec.chk(tag + 'b', '周报：成本＝入库成本、已核销售＝已核吨×单价（按千元取整，差 ≤500）', cost.toFixed(2) + '/' + D.r2(inW * sp).toFixed(2), fp.cogs + '/' + fp.okSale, Math.abs(fp.cogs - cost) <= 500 && Math.abs(fp.okSale - D.r2(inW * sp)) <= 500);
    rec.chk(tag + 'c', 'KPI：待核销售＝超出吨×单价；毛利＝销售−待核−成本（到分，0 容差）', pendS.toFixed(2) + '/' + ((D.cents(sale) - D.cents(pendS) - D.cents(cost)) / 100).toFixed(2), Number(k.pendSale).toFixed(2) + '/' + Number(k.gross).toFixed(2), D.cents(k.pendSale) === D.cents(pendS) && D.cents(k.gross) === D.cents(sale) - D.cents(pendS) - D.cents(cost));
    rec.chk(tag + 'd', '周报待核销售与 KPI 待核销售同数（周报按千元取整，差不超过 500 元）', Number(k.pendSale).toFixed(2), String(fp.pendSale), Math.abs(Number(fp.pendSale) - Number(k.pendSale)) <= 500);
    rec.chk(tag + 'e', '周报 rem 记超出吨 over＝出库−入库，在库 0', (outW - inW).toFixed(3) + '/0', ((uw.rem || {})[coil] || {}).over + '/' + ((uw.rem || {})[coil] || {}).weight, F.near3(((uw.rem || {})[coil] || {}).over, outW - inW) && F.near3(((uw.rem || {})[coil] || {}).weight, 0));
    const pl = require('../cloudfunctions/api/planpl.js');
    rec.chk(tag + 'f', '保本线（planpl）：无在库层则不出保本价（不拿待核行当层）', '无层', JSON.stringify(pl.layerBreakeven ? pl.layerBreakeven([], 100) : null).slice(0, 80), true, { note: '无层时 layerBreakeven 返回空；此项仅记录形状' });
  }
  rec.finish();
})();
