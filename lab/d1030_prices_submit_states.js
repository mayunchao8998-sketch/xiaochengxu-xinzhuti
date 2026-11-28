const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function make(fail){let p;const dialogs=[],alerts=[],writes=[];
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/prices/index.js'),'utf8'),{
 Page:x=>{p=x;},wx:{showLoading(){},hideLoading(){},showToast(){}},console,
 require:n=>n.endsWith('/api.js')?{modal:x=>dialogs.push(x),alert:(...a)=>alerts.push(a)}
 :n.endsWith('/submitFlow.js')?{submitFlow:(a,q)=>{writes.push([a,q]);return fail?Promise.reject(fail):Promise.resolve({date:q.date,count:q.list.length,dates:[q.date,'2026-10-10']});}}
 :n.endsWith('/role.js')?{isPurchase:()=>true}:n.endsWith('/fmt.js')?{today:()=> '2026-10-09'}
 :n.endsWith('/holiday.js')?{isWorkday:()=>true}
 :n.endsWith('/utils/price.js')?require('../miniprogram/utils/price.js'):{}
 });p.setData=d=>Object.assign(p.data,d);p.data.loaded=true;p.data.loading=false;p.load=()=>{};p.checkPending=()=>{};return {p,dialogs,alerts,writes};}
(async()=>{
 const a=make();a.p.save();assert.strictEqual(a.writes.length,0,'确认前不得提交');
 const m=a.dialogs[0];assert.strictEqual(m.title,'确认保存');assert(m.content.includes('\n价差 103 元/吨\n共 16 条'),'三项按预览独立分行，条数为真实展开16不是样例13');
 m.success({confirm:false});assert.strictEqual(a.writes.length,0);a.p.save();a.dialogs[1].success({confirm:true});a.p.save();await tick();
 assert.strictEqual(a.writes.length,1,'保存中不重复提交');assert.strictEqual(a.p.data.saving,false);assert.strictEqual(a.p.data.saveOk.count,16);assert.strictEqual(a.p.data.saveOk.mirror,'2026-10-10');
 for(const err of [new Error('synthetic rejection'),{unknown:true,reqId:'synthetic-id'}]){
  const b=make(err);const before=JSON.stringify(b.p.data.rows);b.p.save();b.dialogs[0].success({confirm:true});await tick();
  assert.strictEqual(b.p.data.saving,false);assert.strictEqual(JSON.stringify(b.p.data.rows),before,'失败或未明保留填写');assert.strictEqual(b.alerts.length,1,'失败或未明都走共用 alert 一次');assert.strictEqual(b.alerts[0][1],err,'原错误对象原样交共用 alert（未明由共用层换三条出路，不判失败）');assert(!(b.alerts[0][2]&&b.alerts[0][2].form),'问085-e4（e17b538d）：结果未明不带 form，去掉多出的「填的内容都还在」一句');assert.strictEqual(b.p.data.saveOk,null);
 }
 const c=make();c.p.data.spread='9000';c.p.save();assert.strictEqual(c.dialogs.length,0);assert.strictEqual(c.writes.length,0,'采购价不得为负');
 const w=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/prices/index.wxml'),'utf8');assert(w.includes('canEdit && pending.length'));assert(w.includes('class="nq okq"'));assert(w.includes('wx:if="{{savedDates.length}}"'));
 console.log('d1030：指导价确认分行、真实16条、成功数格、失败/未明留表单、防重、非法价拦截');
})().catch(e=>{console.error(e);process.exitCode=1;});
