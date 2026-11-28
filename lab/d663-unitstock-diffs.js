'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./d660-unitstock');
const {balId}=require('../cloudfunctions/api/unitstock');
const keeper={role:'keeper',_openid:'fixture-keeper',name:'人工库管'};
const boss={role:'boss',orgUnit:'公司领导',_openid:'fixture-boss',name:'人工领导'};
async function run(){
 const {svc,db}=setup();const id=balId('贸易分公司','Φ50×6');
 db.seed('unit_stock_bal',id,{_id:id,unit:'贸易分公司',specKey:'Φ50×6',spec:'Φ50×6',bookPieces:3,book:2,reservedPieces:4,reserved:1,inTransitPieces:0,inTransit:0,frozenPieces:0,frozen:0,ver:7,heldBy:['usd_A']});
 db.seed('unit_stock_diffs','usd_A',{_id:'usd_A',unit:'贸易分公司',specKey:'Φ50×6',kind:'账面低于占用',status:'open',holds:true,frozen:{pieces:0,weight:0},by:'fixture-old',at:'fixture-time'});
 let ds=await svc.execute('qUnitStockDiffs',keeper,{});await svc.execute('resolveUnitDiff',keeper,{diffId:'usd_A',rev:ds.rows[0].rev,result:'人工核清'});assert.equal(db.dump()['unit_stock_diffs/usd_A'].status,'review');ds=await svc.execute('qUnitStockDiffs',boss,{});const rev=ds.rows[0].rev;
 await assert.rejects(()=>svc.execute('reviewUnitDiff',{role:'admin',_openid:'fixture-new',retiredOpenids:['fixture-keeper']},{diffId:'usd_A',rev,approve:true}),/仍低于占用/);   // 问349：运维自审不再被拦，落到下一道账面闸
 // 问589：领导同人复核——提处理的库管后来转成领导（旧身份在 retiredOpenids），不许自己复核自己，单据原样不动
 await assert.rejects(()=>svc.execute('reviewUnitDiff',Object.assign({},boss,{_openid:'fixture-boss2',retiredOpenids:['fixture-keeper']}),{diffId:'usd_A',rev,approve:true}),/不能审批自己提的单/);assert.equal(db.dump()['unit_stock_diffs/usd_A'].status,'review');assert.equal(db.dump()['unit_stock_bal/'+id].heldBy.length,1);
 await assert.rejects(()=>svc.execute('reviewUnitDiff',boss,{diffId:'usd_A',rev,approve:true}),/仍低于占用/);assert.equal(db.dump()['unit_stock_bal/'+id].heldBy.length,1);
 const b=db.dump()['unit_stock_bal/'+id];b.bookPieces=4;db.seed('unit_stock_bal',id,b);await svc.execute('reviewUnitDiff',boss,{diffId:'usd_A',rev,approve:true});assert.equal(db.dump()['unit_stock_bal/'+id].heldBy.length,0);assert.equal(db.dump()['unit_stock_bal/'+id].ver,8);assert.equal(db.dump()['unit_stock_diffs/usd_A'].status,'closed');
 await assert.rejects(()=>svc.execute('reviewUnitDiff',boss,{diffId:'usd_A',rev,approve:true}));
 console.log('PASS d663 差异事务解决复核、领导同人复核拒、旧身份提批、账未补足拒、补足解除持有、重放不再减桶');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
