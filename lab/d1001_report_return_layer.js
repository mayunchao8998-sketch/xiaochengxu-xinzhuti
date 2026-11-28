// 退货明细沿用正负业务事件：负吨、负收入成本；每吨价格仍按有符号吨作分母。
const assert = require('assert');
const { mkPage } = require('./mpload');
const pg = mkPage('pages/report/index.js', { call: async () => ({}) });
pg._r = { specs: [{ specKey: 'Φ16×9000', quantityMilli: -2000, saleFen: -660000, cogsFen: -600000, grossFen: -60000,
  details: [{ inDate: '2026-09-01', outDate: '2026-10-08', inRef: 'IN-test', outRef: 'RETURN-test', inLine: 0, outLine: 0,
    quantityMilli: -2000, saleFen: -660000, cogsFen: -600000, grossFen: -60000 }] }] };
pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
const d = pg.data.dt.fold[0];
// 2026-10-09 用户：吨一律三位小数
assert.strictEqual(d[1], '−2.000', '退货不能画成正出库吨');
assert.strictEqual(d[2], '3,000.00', '负成本除负吨仍为原批进价');
assert.strictEqual(d[3], '3,300.00', '负收入除负吨仍为原单售价');
assert.strictEqual(d[4], '+300.00', '冲回总毛利为负，但原单每吨毛利仍正');
assert.strictEqual(pg.data.dt.seg1[2].v, '−600.00', '合计明确冲回毛利600元');
pg._r.specs[0].details[0].quantityMilli = 0;
pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
assert.strictEqual(pg.data.dt.fold[0][2], '—');
assert.strictEqual(pg.data.dt.fold[0][3], '—');
assert.strictEqual(pg.data.dt.fold[0][4], '—');
console.log('d1001 退货成本层有符号吨、原单位价格及零分母：通过');
