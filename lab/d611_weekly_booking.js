'use strict';
const assert = require('assert'), W = require('../cloudfunctions/api/weeklyreport');
const src = rows => ({rows, complete:true, stable:true});
const spec = 'Φ16×9000';
const orders = [
 {code:'FAKE_IN',mode:'in',date:'2026-09-01',items:[{spec,weight:10,costAmount:30000,costPrice:3000,settled:true}]},
 {code:'FAKE_OUT',mode:'out',wxStatus:'done',date:'2026-09-20',items:[{spec,weight:4,saleAmount:16000}]},
 {code:'FAKE_RETURN',correctsCode:'FAKE_OUT',mode:'out',date:'2026-09-28',items:[{spec,weight:-1,saleAmount:-4000}]}
];
function build(rows) { return W.build({sources:{orders:src(rows),prices:src([]),plans:src([]),users:src([]),millstock:src([{_id:'CONFIG',fundLimit:200000}])},today:'2026-10-03',asOfMs:Date.parse('2026-10-03T01:00:00Z')}); }
const r = build(orders);
assert(r.ready, '跨期退货必须按本期负事件结转');
assert.deepStrictEqual([r.summary.quantityMilli,r.summary.saleFen,r.summary.cogsFen,r.summary.grossFen,r.summary.fundingFen],[-1000,-400000,-300000,-100000,-855]);
assert(r.summary.grossRatePct === null && r.summary.pendingAlert === false);
assert.deepStrictEqual([r.specs[0].details[0].quantityMilli,r.specs[0].details[0].cogsFen],[-1000,-300000]);
assert(!build(orders.concat([{code:'FAKE_ORPHAN',correctsCode:'NOT_FOUND',mode:'out',date:'2026-09-29',items:[{spec,weight:-1,saleAmount:-4000}]}])).ready);
console.log('d611：通过 5、失败 0');
