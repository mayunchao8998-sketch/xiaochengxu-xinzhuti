'use strict';
const assert = require('assert');
const W = require('../cloudfunctions/api/weeklyreport');
const source = rows => ({ complete: true, stable: true, rows });
const input = { today: '2026-10-08', asOfMs: Date.parse('2026-10-08T01:00:00Z'),
  period: { kind: 'custom', start: '2026-10-07', end: '2026-10-07' }, sources: {
    orders: source([{ _id: 'in', code: 'IN-test', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 2, settled: true, costAmount: 6000, costPrice: 3000 }] },
      { _id: 'out', code: 'OUT-test', mode: 'out', wxStatus: 'done', date: '2026-10-07', items: [{ spec: 'Φ16×9000', weight: 1, saleAmount: 3500 }] }]),
    prices: source([]), plans: source([]), users: source([]), millstock: source([])
  } };
function build(config) { return W.build(Object.assign({}, input, { sources: Object.assign({}, input.sources, { millstock: source([Object.assign({ _id: 'CONFIG' }, config)]) }) })); }
const valid = build({ fundBatches: [{ id: 'fund-a', date: '2026-10-01', amount: 200000 }] });
assert(valid.ready && valid.inventory.fundLimitFen === 20000000);
for (const config of [{ fundBatches: [{ amount: 200000 }] }, { fundBatches: 'bad' },
  { fundBatches: [{ id: 'a', date: '2026-10-01', amount: 200000, kind: 'unknown' }] }]) {
  const r = build(config);
  assert(r.ready && r.summary.grossFen === 50000, '额度坏行不污染已核盈亏');
  assert.strictEqual(r.inventory.fundLimitFen, null, '坏记录不能显示为零额度');
  assert(r.bottlenecks.some(x => x.code === 'FUND_LIMIT_UNKNOWN'));
  assert.strictEqual(r.inventory.fundOccupancyPct, null);
}
const zero = build({ fundLimit: 0, fundBatches: [] });
assert(zero.ready && zero.inventory.fundLimitFen === 0, '权威零值必须保留');
console.log('d994 周报额度坏行标未知，合法零及已核盈亏不变');
