'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./d660-unitstock');
const core=require('../cloudfunctions/api/unitstock');
const me={role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales',name:'人工甲'};
const keeper={role:'keeper',_openid:'fixture-keeper',name:'人工乙'};
const boss={role:'boss',orgUnit:'公司领导',_openid:'fixture-boss',name:'人工丙'};
const entry=(reqId,rows)=>({reqId,unit:'贸易分公司',truck:'人工车牌',driver:'人工司机',driverPhone:'人工手机号',rows});
const r=(pieces,weight,spec='Φ50×6')=>({pieces,weight,spec,price:999,amount:123});
async function run(){
 const {svc,db,waits}=setup();
 for(const v of ['0x10','0b11','５','  ','+1','-1','1e400',{},undefined,NaN])await assert.rejects(()=>svc.execute('submitUnitOut',me,entry('fixture-invalid',[r(v,1)])));
 for(const [p,w]of [[0,0],[0,.0004],[5001,0],[1.5,1],[1,40.0006]])await assert.rejects(()=>svc.execute('submitUnitOut',me,entry('fixture-invalid',[r(p,w)])));
 await assert.rejects(()=>svc.execute('submitUnitOut',me,entry('fixture-51',Array(51).fill(r(1,.1)))));
 await assert.rejects(()=>svc.execute('submitUnitOut',me,entry('fixture-spec',[r(1,1,'x'.repeat(65))])));
 const j=await svc.execute('submitUnitIn',me,entry('fixture-in',[r(5,1),r(5,2,'φ50 x 6')]));await svc.execute('checkUnitIn',{role:'purchase',_openid:'fixture-purchase'},{id:j.id,rev:0});db.resetCounts();await svc.execute('confirmUnitIn',keeper,{id:j.id,rev:1,actualRows:[r(5,1),r(3,2)]});
 const id=core.balId('贸易分公司','Φ50×6'),counts=db.counts();assert.equal(counts.reads['unit_stock_bal/'+id],1);assert.equal(counts.writes['unit_stock_bal/'+id],1);
 const data=db.dump(),signed=Object.values(data).filter(x=>x.kind==='confirm');assert.equal(signed.length,2);assert.equal(signed[0].price,undefined);assert.equal(data['unit_stock_jobs/'+j.id].rows[0].amount,undefined);assert.equal(Object.values(data).find(x=>x.kind==='实点与申请不一致').holds,false);
 const d=await svc.execute('qUnitStockDoc',keeper,{id:j.id});assert.equal(d.acts.length,0);assert.equal(d.fixes.length,0);
 const f=await svc.execute('proposeUnitFix',keeper,{type:'fix',reqId:'fixture-opposing',refId:signed[0]._id,after:{pieces:7,weight:3.5},reason:'人工更正'});await svc.execute('reviewUnitFix',boss,{fixId:f.fixId,rev:0,approve:true});
 const totals=Object.values(db.dump()).filter(x=>x.balVer!==undefined);let p=0,m=0;for(const x of totals){const s=x.direction==='in'?1:-1;p+=s*x.pieces;m+=s*Math.round(x.weight*1000);}assert.equal(p,7);assert.equal(m,3500);assert.equal(db.dump()['unit_stock_bal/'+id].bookPieces,7);assert.equal(db.dump()['unit_stock_bal/'+id].book,3.5);
 const fixes=await svc.execute('qUnitStockDoc',keeper,{id:j.id});assert.equal(fixes.fixes.length,1);assert.equal(fixes.fixes[0].before.pieces,8);assert.equal(fixes.fixes[0].after.weight,3.5);
 const before=db.dump();const k=await svc.execute('submitUnitIn',me,entry('fixture-failure',[r(1,1)]));await svc.execute('checkUnitIn',{role:'purchase',_openid:'fixture-purchase'},{id:k.id,rev:0});const opaque=new Error('opaque SDK failure');db.inject(opaque);await assert.rejects(()=>svc.execute('confirmUnitIn',keeper,{id:k.id,rev:1,actualRows:[r(1,1)]}),err=>err===opaque&&!(err instanceof core.UnitStockError));
 const {svc:s2,db:db2,waits:w2}=setup();const k2=await s2.execute('submitUnitIn',me,entry('fixture-retries',[r(1,1)]));await s2.execute('checkUnitIn',{role:'purchase',_openid:'fixture-purchase'},{id:k2.id,rev:0});const real=db2.runTransaction;let attempts=0;db2.runTransaction=async fn=>{attempts++;throw {errCode:-502001};};await assert.rejects(()=>s2.execute('confirmUnitIn',keeper,{id:k2.id,rev:1,actualRows:[r(1,1)]}));assert.equal(attempts,4);assert.deepEqual(w2,[100,200,400]);
 console.log('PASS d664 数量类型/整车/行数/规格边界、一次读写bal、入库差异、修正流水守恒、详情更正DTO、未知无码失败、三次重试');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
