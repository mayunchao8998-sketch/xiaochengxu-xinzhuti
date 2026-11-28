'use strict';
const assert = require('assert');
const W = require('../cloudfunctions/api/weeklyreport');
const source = rows => ({ complete: true, stable: true, rows });
const docs = [
  { _id: 'i1', code: 'IN-A', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 25, settled: true, costPrice: 3000, costAmount: 75000 }] },
  { _id: 'i2', code: 'IN-B', mode: 'in', date: '2026-09-21', items: [{ spec: 'Φ16×9000', weight: 15, settled: true, costPrice: 3200, costAmount: 48000 }] },
  { _id: 'o1', code: 'OUT-A', mode: 'out', wxStatus: 'done', date: '2026-09-20', orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 10, saleAmount: 33000 }] },
  { _id: 'o2', code: 'OUT-B', mode: 'out', wxStatus: 'done', date: '2026-09-28', orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 20, saleAmount: 68000 }] }
];
const input = { sources: { orders: source(docs), prices: source([]), plans: source([]), users: source([{ _id: 'manager-a', _openid: 'fake-sales-a', role: 'sales', status: 'active' }]),
  millstock: source([{ _id: 'CONFIG', fundBatches: [{ id: 'fund-test', date: '2026-09-01', amount: 200000 }] }]) }, today: '2026-10-03', asOfMs: Date.parse('2026-10-03T01:00:00Z'),
  period: { kind: 'custom', start: '2026-09-28', end: '2026-09-28' } };
let count = 0;
function ck(c, m) { count++; assert(c, m); console.log('PASS', m); }
const r = W.build(input);
ck(r.ready && r.complete && r.blocks.length === 5, '五块完整，同一FIFO服务');
ck(r.summary.quantityMilli === 20000 && r.summary.saleFen === 6800000 && r.summary.cogsFen === 6100000 && r.summary.grossFen === 700000, '20吨扣旧15新5：收入68000成本61000毛利7000元');
ck(r.summary.fundingFen === 19800 && r.summary.afterFundingFen === 680200, '资金15×27×.45+5×7×.45=198元，扣后6802元');
// 2026-10-09 杨总报：在库均价改移动加权（9-20 出10吨按3000，9-21 进15吨@3200 → 30吨均3100，9-28 出20吨）；旧全历史均价3075会被卖完的老批次稀释
// 2026-10-11 用户令改先进先出：出 10 扣 IN-A，出 20 扣 IN-A 剩 15＋IN-B 5，余 IN-B 10 吨×3200＝32000（原 10-09 移动加权 3100×10＝31000）
ck(r.inventory.bookValueFen === 3200000 && r.inventory.fundUsedFen === 12300000 && r.inventory.fundLimitFen === 20000000, '货值先进先出10×3200=32000，已用累计123000不改');
ck(r.specs[0].details.length === 2 && r.specs[0].details[0].inLine === 0 && r.specs[0].details[1].quantityMilli === 5000, '一条入库明细×出库明细，两层不合并');
ck(!/fake-sales-a|salesOpenid|costPrice|costAmount/.test(JSON.stringify(r)), '不出原身份和原行');
const a = W.build(Object.assign({}, input, { period: { kind: 'custom', start: '2026-09-28', end: '2026-09-28' }, comparePeriod: ['2026-09-20', '2026-09-20'] }));
ck(a.factors.displayYuan.volume === 3000 && a.factors.displayYuan.price === 2000 && a.factors.displayYuan.cost === -1000, '手算三因素3000+2000−1000=4000');
ck(a.factors.exact.total.numerator === '400000' && a.factors.exact.total.denominator === '1', '底层有理数严格对平400000分');
ck(W.periods({ kind: 'week' }, '2026-10-03').compare.join('|') === '2026-09-21|2026-09-26', '自然周同天数对比，不拿整周比半周');
ck(W.periods({ kind: 'month' }, '2026-03-31').compare.join('|') === '2026-02-01|2026-02-28', '月末比较截到上月月末');
ck(W.periods({ kind: 'lastWeek' }, '2026-10-03').current.join('|') === '2026-09-21|2026-09-27', '上周完整周');
const bad = W.build(Object.assign({}, input, { sources: Object.assign({}, input.sources, { orders: { complete: false, stable: false, rows: docs } }) }));
ck(!bad.ready && bad.code === 'SOURCE_INCOMPLETE' && bad.summary === null, '读不完整不出半截盈亏');
const not = W.build(Object.assign({}, input, { fifoReady: false }));
ck(!not.ready && not.code === 'FIFO_NOT_READY', '引擎未就绪明确拒绝盈亏');
const corrections = docs.concat([{ _id: 'return1', code: 'COR-A', correctsCode: 'OUT-A', mode: 'out', orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', date: '2026-09-29', items: [{ spec: 'Φ16×9000', weight: -2, saleAmount: -6600 }] }]);
const ret = W.build(Object.assign({}, input, { period: { kind: 'custom', start: '2026-09-28', end: '2026-09-29' }, sources: Object.assign({}, input.sources, { orders: source(corrections) }) }));
ck(ret.ready && ret.summary.quantityMilli === 18000 && ret.summary.saleFen === 6140000 && ret.summary.cogsFen === 5500000 && ret.summary.fundingFen === 18090, '本期退2吨：冲回原出库收入6600元、成本6000元、资金17.1元，不回改原期间');
const pending = JSON.parse(JSON.stringify(input));
pending.sources.orders.rows.push({ _id: 'missing', code: 'OUT-C', mode: 'out', wxStatus: 'done', date: '2026-09-28', items: [{ spec: 'Φ25×9000', weight: 5, saleAmount: 18000 }] });
const p = W.build(pending);
ck(p.summary.pendingMilli === 5000 && p.summary.saleFen === 6800000 && p.summary.quantityMilli === 20000 && p.summary.cogsFen === 6100000, '缺批次5吨：四数同组移出，不假毛利');
const zero = W.build(Object.assign({}, input, { period: { kind: 'custom', start: '2026-09-29', end: '2026-09-29' } }));
ck(zero.summary.quantityMilli === 0 && zero.summary.grossRatePct === null && zero.summary.salePriceFenPerTon === null && zero.summary.pendingAlert === false, '零吨不算率，不触发5%');
const mismatch = W.build(Object.assign({}, input, { comparisonVersion: 'other-version' }));
ck(mismatch.factors === null && mismatch.comparison === null && mismatch.bottlenecks.some(x => x.code === 'VERSION_MISMATCH'), '版本不同不比较，不吞差异');
console.log('d600：通过 ' + count + '、失败 0');
module.exports = { input, docs };
