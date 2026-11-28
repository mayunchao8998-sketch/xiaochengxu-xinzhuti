'use strict';
// -*- coding: utf-8 -*-
// 问1081-03：入库吨与结算吨不一致（盘螺Φ10 RK20261015-001 入 35.620／结算 35.440、单价 3202、金额 113478.88＝35.44×3202）。
// 口径：库存按入库吨、金额按结算吨，不整行置待核；差额带出 qtyGap，只记不拦。金额对不上结算吨的照旧进待核（只许更严）。
const D = require('./d7535_q1082_book8');
const { F } = D;
const P = require('../cloudfunctions/api/price.js');
const K = require('../cloudfunctions/api/kpi.js');
const FIFO = require('../cloudfunctions/api/fifo.js');
const rec = F.makeRec('d7574');
const spec = '盘螺Φ10';
const base = { stockOwner: undefined, orgUnit: '贸易分公司', voided: false, createTime: new Date(2026, 9, 10), warehouse: '闻喜承岳库', party: 'FAKE_供应商', logs: [] };
const inItem = (amt, sq) => ({ spec, pieces: 0, weight: 35.62, costPrice: 3202, costAmount: amt, settled: true, settleQty: sq });
const lc = (it) => P.lineCost(it, '2026-10-15', []);
let r = lc(inItem(113478.88, 35.44));
rec.chk('G1', '金额＝结算吨×单价：不进待核，取结算金额', 'priced/113478.88', r.priced + '/' + r.amount, r.priced === true && r.amount === 113478.88 && !r.priceConflict);
rec.chk('G2', '差额记下：qtyGap＝入库−结算＝0.180 吨', '0.18', String(r.qtyGap), r.qtyGap === 0.18);
r = lc(inItem(113478.88 + 5, 35.44));
rec.chk('G3', '金额与结算吨×单价差 5 元：仍进待核（判据不放宽）', 'conflict', r.priceConflict ? 'conflict' : 'ok', r.priceConflict === true && r.priced === false);
r = lc({ spec, pieces: 0, weight: 35.62, costPrice: 3202, costAmount: 113478.88, settled: true });
rec.chk('G4', '没有 settleQty 且金额≠入库吨×单价：仍进待核', 'conflict', r.priceConflict ? 'conflict' : 'ok', r.priceConflict === true);
r = lc(inItem(114060.00, 35.44));
rec.chk('G5', '金额恰等于入库吨×单价（114,056.84 内）：旧口径不冲突，不带 qtyGap', 'no gap', String(lc(Object.assign(inItem(0, 35.44), { costAmount: 114056.84 })).qtyGap), lc(Object.assign(inItem(0, 35.44), { costAmount: 114056.84 })).qtyGap === undefined);
// 整条链：两条出库（15.830＋19.790）全取走这一层，不再置待核，毛利按结算金额成本
const ORD = [];
ORD.push(Object.assign({}, base, { _id: 'g-in', code: 'RK20261015-001', mode: 'in', date: '2026-10-15', ticketNo: 'G1', truck: '晋AG1', items: [inItem(113478.88, 35.44)], totalWeight: 35.62 }));
[['g-o1', 'SJTH-202610-011', 15.83, '2026-10-20'], ['g-o2', 'SJTH-202610-012', 19.79, '2026-10-21']].forEach(x => ORD.push(Object.assign({}, base, { _id: x[0], code: x[1], mode: 'out', date: x[3], ticketNo: '', truck: '晋M' + x[0], wxStatus: 'done', wbConfirmed: true, saleSettleStatus: 'settled', totalWeight: x[2], totalSale: D.r2(x[2] * 3600), items: [{ spec, pieces: 0, weight: x[2], salePrice: 3600, saleAmount: D.r2(x[2] * 3600) }] })));
const k = K.periodKpi(ORD.map(o => Object.assign({}, o)), [], '2026-10-01', '2026-10-31');
rec.chk('G6', '两条出库不再整行待核：待核销售 0', '0', String(k.pendSale), Number(k.pendSale) === 0);
rec.chk('G7', '成本合计＝结算金额 113478.88（35.62 吨全部取走，到分）', '113478.88', Number(k.cost).toFixed(2), D.cents(k.cost) === 11347888);
rec.chk('G8', '毛利＝销售−成本（到分）', ((D.cents(35.62 * 3600) - 11347888) / 100).toFixed(2), Number(k.gross).toFixed(2), D.cents(k.gross) === D.cents(D.r2(15.83 * 3600)) + D.cents(D.r2(19.79 * 3600)) - 11347888);
rec.finish();
