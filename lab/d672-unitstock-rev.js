'use strict';
const assert=require('node:assert/strict');const {setup}=require('./d660-unitstock');
async function run(){
 const {svc}=setup();const sales={role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales'},purchase={role:'purchase',_openid:'fixture-purchase'},keeper={role:'keeper',_openid:'fixture-keeper'},boss={role:'boss',orgUnit:'公司领导',_openid:'fixture-boss'};
 const j=await svc.execute('submitUnitIn',sales,{reqId:'fixture-rev',unit:'贸易分公司',truck:'人工车牌',driver:'人工司机',driverPhone:'人工手机号',rows:[{spec:'Φ50×6',pieces:10,weight:5}]});
 let doc=await svc.execute('qUnitStockDoc',purchase,{id:j.id});assert.equal(doc.rev,0);await svc.execute('checkUnitIn',purchase,{id:j.id,rev:doc.rev});
 const old=doc.rev;doc=await svc.execute('qUnitStockDoc',keeper,{id:j.id});assert.equal(doc.rev,1);await assert.rejects(()=>svc.execute('confirmUnitIn',keeper,{id:j.id,rev:old,actualRows:[{spec:'Φ50×6',pieces:8,weight:5}]}));await svc.execute('confirmUnitIn',keeper,{id:j.id,rev:doc.rev,actualRows:[{spec:'Φ50×6',pieces:8,weight:5}]});
 const jobs=await svc.execute('qUnitStockJobs',keeper,{});assert.equal(jobs.rows[0].rev,2);
 const ledger=await svc.execute('qUnitStockLedger',keeper,{unit:'贸易分公司'});const p=await svc.execute('proposeUnitFix',keeper,{type:'fix',reqId:'fixture-revfix',refId:ledger.rows[0]._id,after:{pieces:9,weight:5},reason:'人工更正'});
 const fixes=await svc.execute('qUnitStockFixes',keeper,{});assert.equal(fixes.rows[0].rev,0);await svc.execute('reviewUnitFix',boss,{fixId:p.fixId,rev:fixes.rows[0].rev,approve:true});doc=await svc.execute('qUnitStockDoc',keeper,{id:j.id});assert.equal(doc.fixes[0].rev,1);
 let diffs=await svc.execute('qUnitStockDiffs',keeper,{});const diffId=diffs.rows[0]._id;assert.equal(diffs.rows[0].rev,0);await assert.rejects(()=>svc.execute('resolveUnitDiff',keeper,{diffId,rev:99,result:'人工核清'}));await svc.execute('resolveUnitDiff',keeper,{diffId,rev:diffs.rows[0].rev,result:'人工核清'});diffs=await svc.execute('qUnitStockDiffs',boss,{});assert.equal(diffs.rows[0].rev,1);await svc.execute('reviewUnitDiff',boss,{diffId,rev:diffs.rows[0].rev,approve:true});
 console.log('PASS d672 0012五处数字rev均由DTO获取、旧rev拒、fix/diff审批链路不用桩取版本');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
