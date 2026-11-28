'use strict';
const assert=require('assert'),{load,S,as}=require('./load');
const api=load('cloudfunctions/api/index.js');
function seed(){
 for(const k of Object.keys(S))if(!/^__/.test(k))delete S[k];
 S.__throwOn=null;S.__throwNth=null;S.__missing=[];S.__newGate='on';
 S.users=[{_id:'FAKE_ADMIN_ID',_openid:'FAKE_ADMIN',role:'admin',status:'active'}];
 for(const k of ['orders','plans','requests','reqResults','reqVerify','oplogs','counters','millstock','customer_stock_jobs','customer_stock_ledger','diff_cases','pendingReassign','inbound_holds','recon_exceptions'])S[k]=[];
 as('FAKE_ADMIN');
}
async function main(){
 for(const field of ['unsealed','actualAlerts']){
  seed();S.__throwNth={col:'orders',when:w=>JSON.stringify(w).includes(field)};
  const r=await api.main({action:'qTodo'});assert(!r.ok&&r.msg==='暂时办不了，请稍后再试',field+': '+JSON.stringify(r));
 }
 seed();S.__throwOn={recon_exceptions:'FAKE_READ_DOWN'};
 const r=await api.main({action:'qReconExceptions'});assert(!r.ok&&r.msg==='暂时办不了，请稍后再试',JSON.stringify(r));
 seed();S.orders=Array.from({length:65},(_,i)=>({_id:'FAKE_ORDER_'+String(i).padStart(3,'0'),mode:'in',status:'pending',unsealed:true,actualAlerts:['FAKE_DIFF'],actualAlertAck:false,date:'2026-10-04'}));
 const all=await api.main({action:'qTodo'});assert(all.ok,JSON.stringify(all));
 for(const label of ['有单据解封后还没改','有实发和计划对不上的单']){
  const task=all.data.mine.find(x=>x.label===label);assert(task&&task.n===65,label+': '+JSON.stringify(task));
 }
 console.log('d713 passed：三条辅助源读失败关闭，两条旧50上限改读全65张');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
