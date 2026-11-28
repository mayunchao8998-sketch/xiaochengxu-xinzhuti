'use strict';
// 全部身份、司机资料均为显式人工 fixture，不对应真实人员或车辆。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const file = path.resolve(__dirname, '../cloudfunctions/api/unitstock.js');
function memory() {
  let data = {}; let fail = null; let reads = {}, writes = {}; let attempts = 0;
  const copy = x => structuredClone(x);
  function api(store) { return { collection(col) { assert.ok(/^unit_stock_/.test(col)); return { doc(id) { return {
    async get() { reads[col+'/'+id] = (reads[col+'/'+id]||0)+1; if(!store[col+'/'+id])throw {errMsg:'document does not exist'};return {data:copy(store[col+'/'+id])}; },
    async set({data: d}) { writes[col+'/'+id] = (writes[col+'/'+id]||0)+1; store[col+'/'+id] = {...copy(d),_id:id}; if(fail) {const e=fail; fail=null; throw e;} },
    async create({data:d}) { if(store[col+'/'+id]) throw {errCode:-502001}; store[col+'/'+id]=copy(d); },
  }; },async add({data:d}){assert.equal(typeof d._id,'string');if(store[col+'/'+d._id])throw {errCode:-502001};writes[col+'/'+d._id]=(writes[col+'/'+d._id]||0)+1;store[col+'/'+d._id]=copy(d);if(fail){const e=fail;fail=null;throw e;}return {_id:d._id};} }; } }; }
  function query(col,filter) {assert.deepEqual(Object.keys(filter),['_id']);let n=0;return {orderBy(k,dir){assert.equal(k,'_id');assert.equal(dir,'asc');return this;},limit(v){n=v;return this;},async get(){return {data:Object.entries(data).filter(([k,v])=>k.startsWith(col+'/')&&v._id>filter._id._gt).map(([k,v])=>copy(v)).sort((a,b)=>a._id.localeCompare(b._id)).slice(0,n)};}};}
  return { command:{gt:value=>({_gt:value})},collection: col=>({...api(data).collection(col),where:filter=>query(col,filter)}), async runTransaction(fn) {attempts++; const next=copy(data); const r=await fn(api(next)); data=next; return r;},
    dump:()=>copy(data), seed:(col,id,d)=>{data[col+'/'+id]=copy(d);}, inject:e=>{fail=e;}, resetCounts:()=>{reads={};writes={};}, counts:()=>({reads,writes,attempts}) };
}
let injectedModule;
function load(source) { if(!source) return injectedModule||(fs.existsSync(file)?require(file):{}); const m={exports:{}}; vm.runInNewContext(source,{module:m,exports:m.exports,require:require('node:module').createRequire(file),setTimeout,console,Object,Array,Map,Set,Error,Number}); return m.exports; }
const people = { sales:{role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales',name:'人工业务甲'}, purchase:{role:'purchase',_openid:'fixture-purchase',name:'人工采购乙'}, keeper:{role:'keeper',_openid:'fixture-keeper',name:'人工库管丙'}, boss:{role:'boss',orgUnit:'公司领导',_openid:'fixture-boss',name:'人工领导丁'}, branch:{role:'boss',orgUnit:'天津分公司',_openid:'fixture-branch'}, wx:{role:'wenxi',_openid:'fixture-wenxi',name:'人工现场戊'} };
function setup(mod=load()) {
 const db=memory(),waits=[];
 const svc=mod.createService({db,isActive:m=>m.active!==false,
  idsOf:m=>[m._openid,m.uid,...(m.retiredOpenids||[])].filter(Boolean),
  authorizedUnits:(m,p)=>m.orgUnit==='贸易分公司'?['贸易分公司']:[],
  reviewersForUnit:async()=>['fixture-boss'],
  canReviewUnit:(m,u)=>m.role==='boss'&&(m.orgUnit==='公司领导'||m.orgUnit===u),
  isTop:m=>m.role==='boss'&&m.orgUnit==='公司领导',normDrvPhone:x=>x,badDrvPhone:x=>x!=='人工手机号',
  wxFilesOk:(j,f)=>f.every(x=>x===`cloud://fixture/wenxi/${j.code}/photo`),
  now:()=> '2026-10-04T00:00:00Z',bjDay:()=> '2026-10-04',
  nextCode:async(tx,d,id)=>`DW-${d==='in'?'RK':'CK'}-20261004-${id.slice(-6)}`,
  createNotice:async(tx,j)=>({jobId:j._id,rev:j.rev,fileID:'cloud://fixture/notice',qrScene:'fixture-scene'}),
  maskText:x=>String(x).replace(/fixture-[\w-]+/g,'*'),maskPhone:()=>'*',
  canFullPii:(m,mine)=>m.role==='keeper'||mine,sleep:async ms=>waits.push(ms)});
 return {db,svc,waits};
}
const row=(pieces=10,weight=2,spec='Φ50×6')=>({spec,pieces,weight});
const entry=(reqId='fixture-request',rows=[row()])=>({reqId,unit:'贸易分公司',date:'2026-10-04',truck:'人工车牌',driver:'人工司机',driverPhone:'人工手机号',rows});
async function call(s,a,m,e) {return s.execute(a,people[m]||m,e);}
async function inJob(s,req='fixture-in',rows=[row()]) { const j=await call(s,'submitUnitIn','sales',entry(req,rows)); await call(s,'checkUnitIn','purchase',{id:j.id,rev:0}); await call(s,'confirmUnitIn','keeper',{id:j.id,rev:1,actualRows:rows}); return j.id; }
async function approved(s,req='fixture-out',rows=[row(4,1)]) { const j=await call(s,'submitUnitOut','sales',entry(req,rows)); await call(s,'reviewUnitOut','boss',{id:j.id,rev:0,approve:true}); return j.id; }
async function shipped(s,id,rows=[row(4,1)]) {await call(s,'exportUnitOut','keeper',{id,rev:1,noticeFileID:'cloud://fixture/notice',qrScene:'fixture-scene'}); const code=s.__testCode; const j=await call(s,'qUnitStockDoc','keeper',{id}); await call(s,'uploadWenxiBill','wx',{id:'us_'+id,rev:2,actualRows:rows,files:Array(4).fill(`cloud://fixture/wenxi/${j.code}/photo`)}); }
const tests=[]; function test(name,fn){tests.push({name,fn});}
test('T0 未接线核心须提供执行入口',async()=>{assert.equal(typeof load().createService,'function');});
test('R10 整车四舍五入吨合计40、类型正则与白名单',async()=>{const {svc,db}=setup(); await call(svc,'submitUnitIn','sales',entry('fixture-40',[row(1,20),row(1,20,'Φ60')])); for(const x of [null,'','1e2',true,[5],-1,Infinity]) await assert.rejects(()=>call(svc,'submitUnitIn','sales',entry('fixture-bad'+String(x),[row(x,1)]))); await assert.rejects(()=>call(svc,'submitUnitIn','sales',entry('fixture-over',[row(1,20),row(1,20.001,'Φ60')]))); assert.equal(Object.values(db.dump())[0].rows[0].specKey,'Φ50×6');});
test('R6 原型污染整次拒绝',async()=>{const {svc}=setup(); const e=entry(); e.rows[0]=JSON.parse('{"spec":"Φ50×6","pieces":1,"weight":1,"constructor":{}}'); await assert.rejects(()=>call(svc,'submitUnitIn','sales',e));});
test('T1 P1 P2 P15 同规格三行聚合一次写、重放不重复',async()=>{const {svc,db}=setup(); const rows=[row(3,1),row(4,2,'φ50 x 6'),row(5,3)]; const id=await inJob(svc,'fixture-three',rows); const b=Object.values(db.dump()).find(x=>x.book!==undefined); assert.equal(b.bookPieces,12);assert.equal(b.book,6); assert.equal(b.ver,1); assert.equal(Object.values(db.dump()).filter(x=>x.kind==='confirm').length,3); await call(svc,'confirmUnitIn','keeper',{id,rev:1,actualRows:[row()]}); assert.equal(Object.values(db.dump()).find(x=>x.book!==undefined).bookPieces,12); const replay=await call(svc,'submitUnitIn','sales',entry('fixture-three',rows)); assert.equal(replay.id,id); });
test('I19 旧身份提批与入库整链身份：非 admin 仍拒，admin 放行且留痕（问349／问492 两头都断言）',async()=>{
 // 非 admin 带旧身份（retiredOpenids）审自己提的单、非 admin 在整链里自检自确认：仍拒，单不动
 {const {svc,db}=setup(); const j=await call(svc,'submitUnitIn','sales',entry()); const st=()=>Object.values(db.dump()).find(x=>x&&x.direction==='in').status;
  await assert.rejects(()=>call(svc,'checkUnitIn',{role:'purchase',_openid:'fixture-new',retiredOpenids:['fixture-sales']},{id:j.id,rev:0})); assert.equal(st(),'purchase_check');
  await call(svc,'checkUnitIn','purchase',{id:j.id,rev:0}); assert.equal(st(),'keeper_confirm');
  await assert.rejects(()=>call(svc,'confirmUnitIn',{role:'keeper',_openid:'fixture-purchase'},{id:j.id,rev:1,actualRows:[row()]})); assert.equal(st(),'keeper_confirm');}
 // admin 带同样的旧身份：放行，留痕在 checkBy／日志 by（运维本人），不是提批人
 {const {svc,db}=setup(); const j=await call(svc,'submitUnitIn','sales',entry()); const jb=()=>Object.values(db.dump()).find(x=>x&&x.direction==='in');
  await call(svc,'checkUnitIn',{role:'admin',_openid:'fixture-new',retiredOpenids:['fixture-sales']},{id:j.id,rev:0});
  assert.equal(jb().status,'keeper_confirm'); assert.equal(jb().checkBy,'fixture-new'); assert.ok(jb().checkIds.includes('fixture-new')&&(jb().logs||[]).some(l=>l.from==='purchase_check'&&l.to==='keeper_confirm'),'留痕：checkIds 记运维本人、日志有 purchase_check→keeper_confirm');
  await call(svc,'confirmUnitIn',{role:'admin',_openid:'fixture-new',retiredOpenids:['fixture-sales']},{id:j.id,rev:1,actualRows:[row()]}); assert.notEqual(jb().status,'keeper_confirm');}
});
test('T2 P7 P12 负账事实、桶守恒和持有差异',async()=>{const {svc,db}=setup(); await inJob(svc); const id=await approved(svc); await shipped(svc,id,[row(12,3)]); await call(svc,'confirmUnitOut','keeper',{id,rev:3}); const b=Object.values(db.dump()).find(x=>x.book!==undefined); assert.equal(b.bookPieces,-2);assert.equal(b.book,-1);assert.equal(b.reserved,0);assert.equal(b.inTransit,0);assert.equal(b.heldBy.length,1); const balance=await call(svc,'qUnitStockBal','keeper',{unit:'贸易分公司',spec:'Φ50×6'}); assert.equal(balance.available,0);assert.equal(balance.bookPieces,-2); });
test('P10 同规格先聚合核可用',async()=>{const {svc}=setup();await inJob(svc);const j=await call(svc,'submitUnitOut','sales',entry('fixture-twelve',[row(6,1),row(6,1,'φ50 x 6')]));await assert.rejects(()=>call(svc,'reviewUnitOut','boss',{id:j.id,rev:0,approve:true}));});
test('P14 撤单按批准快照释放、在途禁止撤回',async()=>{const {svc,db}=setup();await inJob(svc);const id=await approved(svc);const key='unit_stock_jobs/'+id;const j=db.dump()[key];j.rows=[row(999,30)];db.seed('unit_stock_jobs',id,j);await call(svc,'cancelUnitOut','sales',{id,rev:1});assert.equal(Object.values(db.dump()).find(x=>x.book!==undefined).reservedPieces,0);const id2=await approved(svc,'fixture-out2');await shipped(svc,id2);await assert.rejects(()=>call(svc,'cancelUnitOut','sales',{id:id2,rev:3}));});
test('W3 W6a 照片归属、新规格、聚合硬顶与整数吨',async()=>{const {svc,db}=setup();await inJob(svc);const id=await approved(svc);await call(svc,'exportUnitOut','keeper',{id,rev:1,noticeFileID:'cloud://fixture/notice',qrScene:'fixture'});const j=await call(svc,'qUnitStockDoc','keeper',{id});const files=Array(4).fill(`cloud://fixture/wenxi/${j.code}/photo`);await assert.rejects(()=>call(svc,'uploadWenxiBill','wx',{id:'us_'+id,rev:2,actualRows:[row()],files:['bad','bad','bad','bad']}));await assert.rejects(()=>call(svc,'uploadWenxiBill','wx',{id:'us_'+id,rev:2,actualRows:[row(1,1,'Φ99')],files}));await assert.rejects(()=>call(svc,'uploadWenxiBill','wx',{id:'us_'+id,rev:2,actualRows:[row(100000,0),row(100000,0,'φ50 x 6')],files}));await call(svc,'uploadWenxiBill','wx',{id:'us_'+id,rev:2,actualRows:[row(0,1687.88),row(0,8274.129),row(0,37.991)],files});assert.equal(db.dump()['unit_stock_jobs/'+id].actualRows.length,3);assert.equal(Object.values(db.dump()).filter(x=>x.kind==='实发超单车量').length,1);});
test('C1 C4 C7 C8 期初、更正、冲回独立吨件追加流水',async()=>{const {svc,db}=setup();const p=await call(svc,'proposeUnitOpening','keeper',{reqId:'fixture-opening',unit:'贸易分公司',spec:'Φ50×6',after:{pieces:10,weight:2},reason:'人工期初'});await call(svc,'reviewUnitFix','boss',{fixId:p.fixId,rev:0,approve:true});const original=Object.values(db.dump()).find(x=>x.kind==='opening'&&x.pieces===10);const f=await call(svc,'proposeUnitFix','keeper',{type:'fix',reqId:'fixture-fix',refId:original._id,after:{pieces:7,weight:2.5},reason:'人工核对'});await call(svc,'reviewUnitFix','boss',{fixId:f.fixId,rev:0,approve:true});assert.equal(Object.values(db.dump()).find(x=>x.book!==undefined).book,2.5);const r=await call(svc,'proposeUnitFix','keeper',{type:'revoke',reqId:'fixture-revoke',refId:f.fixId,reason:'人工冲回'});await call(svc,'reviewUnitFix','boss',{fixId:r.fixId,rev:0,approve:true});const b=Object.values(db.dump()).find(x=>x.book!==undefined);assert.equal(b.book,2);assert.equal(b.bookPieces,10);assert.deepEqual(db.dump()['unit_stock_ledger/'+original._id],original);await assert.rejects(()=>call(svc,'proposeUnitFix','keeper',{type:'revoke',reqId:'fixture-revoke2',refId:f.fixId,reason:'人工冲回'}));});
test('C2 C10 P4 baseVer变化拒、降低总账不受占用拦',async()=>{const {svc,db}=setup();await inJob(svc);const original=Object.values(db.dump()).find(x=>x.kind==='confirm');const f=await call(svc,'proposeUnitFix','keeper',{type:'fix',reqId:'fixture-fix',refId:original._id,after:{pieces:1,weight:0},reason:'人工核对'});await approved(svc);await assert.rejects(()=>call(svc,'reviewUnitFix','boss',{fixId:f.fixId,rev:0,approve:true}));const f2=await call(svc,'proposeUnitFix','keeper',{type:'fix',reqId:'fixture-fix2',refId:original._id,after:{pieces:1,weight:0},reason:'人工核对'});await call(svc,'reviewUnitFix','boss',{fixId:f2.fixId,rev:0,approve:true});assert.equal(Object.values(db.dump()).find(x=>x.book!==undefined).bookPieces,1);assert.equal(Object.values(db.dump()).find(x=>x.book!==undefined).heldBy.length,1);});
test('I16 I17 I15 岗位范围编号先核、DTO不泄身份',async()=>{const {svc}=setup();await assert.rejects(()=>call(svc,'qUnitStockDoc',{active:false},{id:'missing'}),/账号未启用/);for(const unit of ['公司领导','不存在单位',['贸易分公司']])await assert.rejects(()=>call(svc,'submitUnitIn','sales',{...entry(),unit}));const id=await inJob(svc);await assert.rejects(()=>call(svc,'qUnitStockDoc','branch',{id}));await assert.rejects(()=>call(svc,'qUnitStockDoc','keeper',{id,jobId:'different'}));const dto=await call(svc,'qUnitStockDoc','keeper',{id});assert.equal(dto.createdBy,undefined);assert.equal(dto.rev,2);assert.equal(dto.rows[0].specKey,undefined);});
test('P9 P13 未知码回滚不重试、主键码最多三次重试',async()=>{const {svc,db,waits}=setup();const j=await call(svc,'submitUnitIn','sales',entry());await call(svc,'checkUnitIn','purchase',{id:j.id,rev:0});const before=db.dump();db.inject({errCode:-1});await assert.rejects(()=>call(svc,'confirmUnitIn','keeper',{id:j.id,rev:1,actualRows:[row()]}));assert.deepEqual(db.dump(),before);assert.deepEqual(waits,[]);db.inject({errCode:-502001});await call(svc,'confirmUnitIn','keeper',{id:j.id,rev:1,actualRows:[row()]});assert.deepEqual(waits,[100]);});
async function run(mod) {for(const t of tests){ try {await t.fn(mod);console.log('PASS',t.name);} catch(e){console.log('FAIL',t.name,e.message);throw e;}}}
if(require.main===module) run().catch(()=>{process.exitCode=1;});
module.exports={tests,setup,load,run,setModule:m=>{injectedModule=m;}};
