'use strict';
const assert=require('assert'),fs=require('fs');
if(process.env.D712_MUT==='1'){
 const original=fs.readFileSync;
 fs.readFileSync=function(file,encoding){
  const raw=original.apply(this,arguments);
  if(typeof file!=='string'||!file.endsWith('/cloudfunctions/api/unitstock.js'))return raw;
  const source=String(raw),anchor='if(pending.length){';
  assert(source.includes(anchor),'撤修复锚点必须存在');
  const changed=source.replace(anchor,'if(false){');
  return encoding?changed:Buffer.from(changed);
 };
}
const {load,S,as}=require('./load');
const api=load('cloudfunctions/api/index.js');
const unit='贸易分公司';
for(const k of ['orders','plans','requests','reqResults','reqVerify','customer_stock_jobs','cust_stock_applies','unit_stock_jobs','unit_stock_fixes','unit_stock_diffs','diff_cases','inbound_holds','pendingReassign'])S[k]=[];
S.users=[{_id:'FAKE_BOSS_ID',_openid:'FAKE_BOSS',role:'boss',orgUnit:unit,status:'active'},
 {_id:'FAKE_OTHER_ID',_openid:'FAKE_OTHER',role:'boss',orgUnit:'建材分公司',status:'active'}];
const request={status:'proposed',baseRev:2,baseConfirmVer:1,baseBillVer:1,proposedBy:'FAKE_KEEPER',expectedReviewers:['FAKE_BOSS'],needsReviewer:false};
const job={_id:'usj_FAKE_NESTED',direction:'out',status:'completed',unit,createdBy:'FAKE_SALES',rows:[],rev:2,confirmVer:1,wenxiBills:[{}],exported:true,retakeReq:request};
S.unit_stock_jobs=[job];
async function query(id){as(id);const r=await api.main({action:'qTaskIndex'});assert(r.ok,JSON.stringify(r));return r.data.groups;}
async function main(){
 let g=await query('FAKE_BOSS');
 assert(g.mine.rows.some(x=>x.objectId===job._id&&x.nextAction==='reviewUnitRetake'));
 assert(!g.completed.rows.some(x=>x.objectId===job._id),'主单完成不等于单内申请完成');
 g=await query('FAKE_OTHER');assert(!JSON.stringify(g).includes(job._id),'单位隔离');
 job.retakeReq.proposedBy='FAKE_BOSS';g=await query('FAKE_BOSS');assert(!g.mine.rows.some(x=>x.objectId===job._id),'不能审批自己的提议');
 job.retakeReq.proposedBy='FAKE_KEEPER';job.rev=3;g=await query('FAKE_BOSS');assert(!g.mine.rows.some(x=>x.objectId===job._id),'过期版本不能伪装可执行');
 job.rev=2;job.retakeReq.status='approved';g=await query('FAKE_BOSS');assert(g.completed.rows.some(x=>x.objectId===job._id));
 job.closeReq={...request,status:'proposed'};g=await query('FAKE_BOSS');assert(g.mine.rows.some(x=>x.nextAction==='reviewUnitClose'));
 console.log('d712 passed：完成单内补拍/关闭待批、跨单位、提议审批分离、版本闸、批准后完成');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
