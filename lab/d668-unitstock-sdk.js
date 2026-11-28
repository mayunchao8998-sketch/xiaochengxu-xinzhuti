'use strict';
const assert=require('node:assert/strict');
const core=require('../cloudfunctions/api/unitstock');
const {setup}=require('./d660-unitstock');
const me={role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales'};
const e={reqId:'fixture-sdk',unit:'贸易分公司',truck:'人工车牌',driver:'人工司机',driverPhone:'人工手机号',rows:[{spec:'Φ50×6',pieces:1,weight:1}]};
async function run(){const {svc,db}=setup();const j=await svc.execute('submitUnitIn',me,e);await assert.rejects(()=>svc.execute('submitUnitOut',me,e),/请求编号已用于别的内容/);await assert.rejects(()=>svc.execute('submitUnitIn',me,{...e,truck:'另一人工车牌'}),/请求编号已用于别的内容/);const replay=await svc.execute('submitUnitIn',me,e);assert.equal(replay.id,j.id);
 const doc=db.dump()['unit_stock_jobs/'+j.id];await svc.execute('checkUnitIn',{role:'purchase',_openid:'fixture-purchase'},{id:j.id,rev:0});await svc.execute('confirmUnitIn',{role:'keeper',_openid:'fixture-keeper'},{id:j.id,rev:1,actualRows:e.rows});const original=Object.values(db.dump()).find(x=>x.kind==='confirm');assert.equal(original.pieces,1);
 const collection=db.collection;db.collection=col=>({...collection(col),doc:id=>({...collection(col).doc(id),get:async()=>{throw {errCode:-999};}})});await assert.rejects(()=>svc.execute('qUnitStockDoc',me,{id:j.id}),err=>err.errCode===-999);
 const bad=setup({createService:dep=>core.createService({...dep,isActive:()=>Promise.resolve(false)})});await assert.rejects(()=>bad.svc.execute('submitUnitIn',me,e));console.log('PASS d668 SDK missing码识别、固定ID add、请求负载串号拒、读未知错误不吞、异步权限依赖拒绝');}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
