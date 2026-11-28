'use strict';
const assert = require('assert'), Q = require('../cloudfunctions/api/weekly_sources');
async function main() {
 let reads=0;
 const db={collection:()=>({where:()=>({count:async()=>({total:1})})})};
 const deps={db,stableJson:JSON.stringify,readAll:async()=>({data:[{_id:'fixture',value:++reads}]})};
 let r=await Q.load(deps);
 assert(Object.values(r).every(x=>!x.complete&&!x.stable&&!x.rows.length));
 deps.readAll=async()=>({data:[{_id:'fixture'}]}); r=await Q.load(deps);
 assert(Object.keys(r).every(k=>r[k].complete&&r[k].stable&&r[k].rows.length===(k==='millstock'?3:1)));   // 问1298-04：额度配置三本账各一份
 deps.readAll=async()=>({data:[]}); r=await Q.load(deps);
 assert(Object.values(r).every(x=>!x.complete&&!x.rows.length));
 deps.readAll=async()=>{throw Error('fixture IO');}; r=await Q.load(deps);
 assert(Object.values(r).every(x=>!x.complete&&!x.rows.length));
 // 问1298-04：millstock 三份配置都要读到，缺任一份即不完整（不静默只用自营那份）；api 与 ai 两份副本逐字相同
 const ids=[]; const db2={collection:()=>({where:w=>({count:async()=>({total:1})})})};
 const readAll2=async(name,w)=>{ if(name==='millstock') ids.push(w._id); return {data:name==='millstock'?(w._id==='CONFIG#物资贸易总部'?[]:[{_id:w._id}]):[{_id:'f'}]}; };
 Q.dropCache&&Q.dropCache(); r=await Q.load({db:db2,stableJson:JSON.stringify,readAll:readAll2});
 assert.deepStrictEqual(ids.slice(0,3),['CONFIG','CONFIG#集采分公司','CONFIG#物资贸易总部']); assert(!r.millstock.complete);
 assert.strictEqual(require('fs').readFileSync(__dirname+'/../cloudfunctions/api/weekly_sources.js','utf8'),require('fs').readFileSync(__dirname+'/../cloudfunctions/ai/weekly_sources.js','utf8'));
 console.log('d612：通过6、失败0');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
