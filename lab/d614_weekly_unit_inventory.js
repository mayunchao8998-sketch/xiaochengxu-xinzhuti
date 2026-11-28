'use strict';
const assert=require('assert'),W=require('../cloudfunctions/api/weeklyreport');
const src=rows=>({rows,complete:true,stable:true});
const q={today:'2026-10-04',asOfMs:Date.parse('2026-10-04T01:00:00Z'),scopeKey:'unit:电商分公司',inScope:o=>o.orgUnit==='电商分公司',sources:{orders:src([{code:'FAKE_I',mode:'in',date:'2026-09-01',orgUnit:'天津分公司',items:[{spec:'Φ16×9000',weight:10,costAmount:30000,costPrice:3000,settled:true}]}]),prices:src([]),plans:src([]),users:src([]),millstock:src([{_id:'CONFIG',fundLimit:200000}])}};
const r=W.build(q);
// 2026-10-10 K-2（Codex 0003 §一 K-2）改：入库是全库实物／成本权威源，单位快照库存区＝全库在库（10 吨、30,000 元，stockScope 现按问1004-115 改标 book，下发时按单位快照千元裁剪）；
//   单位筛选只作用于销售、毛利、人员、额度已用——别单位的累计采购不进本单位额度已用（仍 0），本单位出库 0
assert(r.ready&&r.inventory.quantityMilli===10000&&r.inventory.bookValueFen===3000000&&r.inventory.stockScope==='book'&&r.inventory.unitOutMilli===0&&r.inventory.fundUsedFen===0,'单位快照库存区取全库实物，额度已用不夹带别单位采购');
assert(r.inventory.fundLimitFen===null&&r.inventory.fundOccupancyPct===null,'全公司额度不是本单位额度');
// 问1004-115：全库口径（stockScope all）只给非寄存账范围；集采、本部领导同一份数据按本账标 book，反证：电商仍 all、集采不得 all
const qb=Object.assign({},q,{scopeKey:'unit:集采分公司',inScope:o=>o.orgUnit==='集采分公司'}),rb=W.build(qb);
assert(rb.ready&&rb.inventory.stockScope==='book','集采分公司领导周报在库口径＝本账（book）');
assert(['unit:物资贸易总部'].every(k=>W.build(Object.assign({},q,{scopeKey:k,inScope:o=>o.orgUnit==='物资贸易总部'})).inventory.stockScope==='book'),'本部领导周报在库口径＝本账（book）');
assert(r.inventory.stockScope==='book'&&rb.inventory.stockScope==='book','电商（非寄存账单位）也只给本账 book，不再给全库 all（问1004-115 补）');
// 白名单：全库口径 all 只给公司领导、贸易分公司（FULL_UNITS）与非 unit: 范围（运维、role:boss）；其余任何单位一律不得 all
['公司领导','贸易分公司'].forEach(u=>assert(W.build(Object.assign({},q,{scopeKey:'unit:'+u,inScope:o=>o.orgUnit===u})).inventory.stockScope==='all','白名单单位 '+u+' 保持全库 all'));
assert(W.build(Object.assign({},q,{scopeKey:'role:boss',inScope:undefined})).inventory.stockScope==='all','公司级（role:boss，含运维）全库 all');
['电商分公司','租赁分公司','建材分公司','仓储物流分公司','国贸分公司','华东分公司','华南分公司','天津分公司','西北分公司','综合办公室','财务资产部','集采分公司','物资贸易总部'].forEach(u=>assert(W.build(Object.assign({},q,{scopeKey:'unit:'+u,inScope:o=>o.orgUnit===u})).inventory.stockScope==='book','反证：非白名单单位 '+u+' 不得 all'));
assert(r.missing.includes('UNIT_FUNDS_NOT_ATTRIBUTED'));
console.log('d614：通过3、失败0');
