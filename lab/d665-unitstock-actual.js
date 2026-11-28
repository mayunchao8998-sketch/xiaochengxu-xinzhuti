'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./d660-unitstock');
const p={sales:{role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales'},purchase:{role:'purchase',_openid:'fixture-purchase'},keeper:{role:'keeper',_openid:'fixture-keeper'},boss:{role:'boss',orgUnit:'公司领导',_openid:'fixture-boss'},wx:{role:'wenxi',_openid:'fixture-wx'}};
const r=(pieces,weight,spec='Φ50×6')=>({spec,pieces,weight});
const e=reqId=>({reqId,unit:'贸易分公司',truck:'人工车牌',driver:'人工司机',driverPhone:'人工手机号',rows:[r(10,0)]});
async function run(){const {svc,db}=setup();const doIt=(a,role,e)=>svc.execute(a,p[role],e);
 const opening=await doIt('proposeUnitOpening','keeper',{reqId:'fixture-opening',unit:'贸易分公司',spec:'Φ50×6',after:{pieces:100000,weight:10000.0004},reason:'人工期初'});await doIt('reviewUnitFix','boss',{fixId:opening.fixId,rev:0,approve:true});await assert.rejects(()=>doIt('proposeUnitOpening','keeper',{reqId:'fixture-opening2',unit:'贸易分公司',spec:'φ50 x 6',after:{pieces:1,weight:1},reason:'人工期初'}));
 for(const a of [{pieces:100001,weight:0},{pieces:1,weight:10000.0006}])await assert.rejects(()=>doIt('proposeUnitOpening','keeper',{reqId:'fixture-badopening',unit:'集采分公司',spec:'Φ50×6',after:a,reason:'人工期初'}));
 for(const [label,actual]of [['zero',[r(0,0)]],['rounded',[r(1,10000.0004)]],['pieces',[r(5001,0)]]]){const j=await doIt('submitUnitOut','sales',e('fixture-'+label));await doIt('reviewUnitOut','boss',{id:j.id,rev:0,approve:true});await doIt('exportUnitOut','keeper',{id:j.id,rev:1,noticeFileID:'cloud://fixture/notice',qrScene:'fixture-scene'});const doc=await doIt('qUnitStockDoc','keeper',{id:j.id});const files=Array(4).fill(`cloud://fixture/wenxi/${doc.code}/photo`);await assert.rejects(()=>doIt('uploadWenxiBill','wx',{id:'us_'+j.id,rev:2,actualRows:[r(1,10000.0006)],files}));await doIt('uploadWenxiBill','wx',{id:'us_'+j.id,rev:2,actualRows:actual,files});await doIt('confirmUnitOut','keeper',{id:j.id,rev:3});const stored=db.dump()['unit_stock_jobs/'+j.id];assert.equal(stored.actualRows[0].weight,label==='rounded'?10000:0);assert.equal(stored.status,label==='pieces'?'completed':'keeper_confirm');}
 const bal=Object.values(db.dump()).find(x=>x.book!==undefined);assert.equal(bal.book,0);assert.equal(bal.bookPieces,94998);assert.equal(bal.inTransit,0);assert.equal(bal.inTransitPieces,19);assert.equal(Object.values(db.dump()).filter(x=>x.kind==='实发与批准不一致').length,3);assert.equal(Object.values(db.dump()).filter(x=>x.kind==='实发超单车量').length,2);
 const listed=await doIt('qUnitStockBal','keeper',{});assert.equal(listed.rows.length,1);assert.equal(listed.rows[0].bookPieces,94998);assert.equal(listed.rows[0].book,0);
 console.log('PASS d665 期初同规格重建拒、硬顶四舍五入、出库零数/5001件/10000吨照事实入账、合计手算94998件0吨、Bal列表');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
