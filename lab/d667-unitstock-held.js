'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./d660-unitstock');
const {balId}=require('../cloudfunctions/api/unitstock');
async function run(){const {svc,db}=setup();const b={_id:balId('贸易分公司','Φ50×6'),unit:'贸易分公司',specKey:'Φ50×6',spec:'Φ50×6',bookPieces:20,book:10,reservedPieces:2,reserved:1,inTransitPieces:0,inTransit:0,frozenPieces:0,frozen:0,ver:2,heldBy:['usd_fixture']};db.seed('unit_stock_bal',b._id,b);const dto=await svc.execute('qUnitStockBal',{role:'keeper',_openid:'fixture-keeper'},{unit:'贸易分公司',spec:'Φ50×6'});assert.equal(dto.available,0);assert.equal(dto.availablePieces,0);assert.equal(dto.book,10);assert.equal(dto.checking,true);
await assert.rejects(()=>svc.execute('submitUnitIn',{role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales'},{reqId:'fixture-invalid-date',date:'2026-02-30',unit:'贸易分公司',truck:'人工车牌',driver:'人工司机',driverPhone:'人工手机号',rows:[{spec:'Φ50×6',pieces:1,weight:1}]}),/日期不对/);console.log('PASS d667 核对未结即便已补足也显示可用0、账面保持原值、非法自然日期拒绝');}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
