'use strict';
// 人工 fixture；云外仅在内存模拟确定文档与游标查询。
const assert=require('node:assert/strict');
const {setup}=require('./d660-unitstock');
function seedQueries(db) {
 const direct=db.collection;
 db.command={gt:value=>({_gt:value})};
 db.collection=col=>({...direct(col),where(filter){assert.deepEqual(Object.keys(filter),['_id']);let n=0;return {orderBy(k,dir){assert.equal(k,'_id');assert.equal(dir,'asc');return this;},limit(v){n=v;return this;},async get(){const data=Object.entries(db.dump()).filter(([k,v])=>k.startsWith(col+'/')&&v._id>filter._id._gt).map(([k,v])=>v).sort((a,b)=>a._id.localeCompare(b._id));return {data:data.slice(0,n)};}};}});
}
const keeper={role:'keeper',_openid:'fixture-keeper',name:'人工库管'};
const boss={role:'boss',orgUnit:'公司领导',_openid:'fixture-boss',name:'人工领导'};
async function run(){
 const {svc,db}=setup();seedQueries(db);
 for(let i=0;i<105;i++)db.seed('unit_stock_jobs','usj_'+String(i).padStart(3,'0'),{_id:'usj_'+String(i).padStart(3,'0'),code:'DW-RK-fixture',unit:i===100?'集采分公司':'贸易分公司',direction:'in',status:'purchase_check',createdBy:'fixture-sales',rows:[],logs:[]});
 const a=await svc.execute('qUnitStockJobs',keeper,{limit:100});assert.equal(a.rows.length,100);assert.equal(a.nextCursor,'usj_099');const b=await svc.execute('qUnitStockJobs',keeper,{cursor:a.nextCursor,limit:100});assert.equal(b.rows.length,5);assert.equal(b.nextCursor,'');assert.equal(b.rows[0]._id,'usj_100');
 const s=await svc.execute('qUnitStockJobs',{role:'sales',orgUnit:'贸易分公司',_openid:'fixture-sales'},{cursor:'usj_099'});assert.equal(s.rows.length,4);assert.equal(s.rows.some(x=>x.unit==='集采分公司'),false);
 await assert.rejects(()=>svc.execute('qUnitStockJobs',keeper,{limit:101}));
 db.seed('unit_stock_diffs','usd_A',{_id:'usd_A',kind:'账面低于占用',unit:'贸易分公司',specKey:'Φ50×6',srcId:'fixture-source',status:'open',holds:true,frozen:{pieces:0,weight:0},by:'fixture-old',byName:'人工库管',note:'金额 123 元',at:'fixture-time'});
 db.seed('unit_stock_diffs','usd_B',{_id:'usd_B',kind:'账面低于占用',unit:'集采分公司',specKey:'Φ50×6',srcId:'fixture-source',status:'open',holds:true,frozen:{pieces:0,weight:0},by:'fixture-old',note:'fixture',at:'fixture-time'});
 const diffs=await svc.execute('qUnitStockDiffs',{role:'boss',orgUnit:'贸易分公司',_openid:'fixture-branch'},{});assert.equal(diffs.rows.length,1);assert.equal(diffs.rows[0].by,undefined);assert.equal(diffs.rows[0].srcId,undefined);assert.equal(diffs.rows[0].note,'*');
 db.seed('unit_stock_fixes','usf_A',{_id:'usf_A',type:'fix',unit:'贸易分公司',spec:'Φ50×6',baseVer:1,refId:'fixture',status:'proposed',proposedBy:'fixture-keeper',before:{pieces:10,weight:3},after:{pieces:7,weight:2},reason:'人工更正'});
 const fixes=await svc.execute('qUnitStockFixes',keeper,{});assert.equal(fixes.rows.length,1);assert.equal(fixes.rows[0].baseVer,undefined);assert.equal(fixes.rows[0].refId,undefined);
 const doc=await svc.execute('qUnitStockDoc',keeper,{id:'usj_000'});assert.equal(doc.nodes[0].name,'业务经理');assert.equal(doc.state.code,'pending_approval');assert.equal(doc.state.role,'purchase');assert.equal(doc.tag,'待采购');assert.deepEqual(doc.acts,[]);assert.deepEqual(doc.fixes,[]);
 console.log('PASS d662 Jobs游标105条、下一页5条、销售范围、limit硬顶、Diffs漏unit仍过滤、Fixes DTO、Doc节点状态');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run,seedQueries};
