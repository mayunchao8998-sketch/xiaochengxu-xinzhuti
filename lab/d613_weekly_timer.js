'use strict';
const assert=require('assert'),{load,S,as}=require('./load');
const api=load('cloudfunctions/api/index.js');
async function main(){
 S.users=[{_id:'fixture-boss',_openid:'fixture-boss-token',role:'boss',orgUnit:'集采分公司',status:'active'}];
 S.orders=[];S.prices=[];S.plans=[];S.millstock=[{_id:'CONFIG',fundLimit:200000}];S.weekly_report_snap=[];
 as('');
 const event={Type:'Timer',TriggerName:'weeklySeal'};
 const r=await api.main(event);
 assert(r.ok&&r.data.sealed===3,JSON.stringify(r));
 const before=JSON.stringify(S.weekly_report_snap);
 const again=await api.main(event);
 assert(again.ok&&again.data.existed===3&&JSON.stringify(S.weekly_report_snap)===before,'同一周不可覆盖');
 as('fixture-boss-token');const fake=await api.main(event);assert(!fake.ok&&JSON.stringify(S.weekly_report_snap)===before,'用户自称定时任务不得封存');
 // 2026-10-12 晚新：线上真实形状（Type 小写 timer，ctx SOURCE=wx_trigger）也能按 TriggerName 分派到周报封存；SOURCE 为 wx_http 同形状拒
 S.weekly_report_snap=[];as('');
 const real={Message:'',Time:'2026-10-12T05:55:00Z',TriggerName:'weeklySeal',Type:'timer',tcbContext:{},userInfo:{}};
 const rr=await api.main(real);
 assert(rr.ok&&rr.data.sealed===3,'线上真实形状 weeklySeal 应封存：'+JSON.stringify(rr));
 S.weekly_report_snap=[];S.__source='wx_http';
 const rj=await api.main(real);S.__source=undefined;
 assert(!rj.ok&&S.weekly_report_snap.length===0,'SOURCE=wx_http 同形状应拒且不封存：'+JSON.stringify(rj));
 console.log('d613：通过5、失败0（仅本地桩，云触发器未验）');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
