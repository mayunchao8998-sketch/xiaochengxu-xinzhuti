'use strict';
const assert = require('assert'), W = require('../cloudfunctions/api/weeklyreport');
const src = rows => ({ rows, complete: true, stable: true });
const sources = { orders: src([
  { _id: 'fixture-in', code: 'IN-FIXTURE', mode: 'in', date: '2026-09-21', items: [{ spec: 'Φ16×9000', weight: 10, costPrice: 3000, costAmount: 30000, settled: true }] },
  { _id: 'fixture-out', code: 'OUT-FIXTURE', mode: 'out', wxStatus: 'done', date: '2026-09-28', items: [{ spec: 'Φ16×9000', weight: 20, saleAmount: 68000 }] }
]), prices: src([]), plans: src([]), users: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 200000 }]) };
const r = W.build({ sources, today: '2026-10-03', asOfMs: Date.parse('2026-10-03T01:00:00Z') });
assert(r.ready && r.summary.pendingMilli === 10000 && r.summary.quantityMilli === 10000 && r.summary.quantityMilli + r.summary.pendingMilli === 20000 && r.summary.saleFen === 3400000 && r.summary.cogsFen === 3000000 && r.summary.grossFen === 400000, '20吨一行只找到10吨成本（问820 只待核缺的部分）：已计 10 吨（售 34000、成本 30000、毛利 4000）＋待核 10 吨＝整行 20 吨');
assert(r.specs[0].details.length === 1 && r.specs[0].details[0].quantityMilli === 10000, '已计的 10 吨有明细，缺的 10 吨只进待核');
assert(r.asOfBJ === '2026-10-03 09:00', '取数截至精确到北京时间分钟');
console.log('d605：通过 3、失败 0');
