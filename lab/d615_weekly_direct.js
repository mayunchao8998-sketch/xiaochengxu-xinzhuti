'use strict';
const assert=require('assert'),W=require('../cloudfunctions/api/weeklyreport');
const src=rows=>({rows,complete:true,stable:true});
const r=W.build({today:'2026-10-04',asOfMs:Date.parse('2026-10-04T01:00:00Z'),sources:{orders:src([{code:'FAKE_DIRECT',mode:'direct',date:'2026-10-01',items:[{spec:'Φ16×9000',weight:5,costPrice:4000,costAmount:20000,settled:true,saleAmount:25000}]}]),prices:src([]),users:src([]),plans:src([]),millstock:src([{_id:'CONFIG',fundLimit:200000}])}});
assert(r.ready&&r.summary.saleFen===2500000&&r.summary.cogsFen===2000000&&r.summary.grossFen===500000,'不能丢旧报告已有的直发盈亏');
assert(r.summary.outQuantityMilli===0&&r.summary.directQuantityMilli===5000&&r.summary.quantityMilli===5000,'出库吨与直发吨分列，毛利分母为同组销售吨');
assert(r.inventory.quantityMilli===0&&r.summary.fundingFen===0,'直发不进库存、不凭空计库龄');
assert(r.specs[0].details[0].sourceType==='direct'&&r.specs[0].details[0].saleFen===2500000);
console.log('d615：通过4、失败0');
