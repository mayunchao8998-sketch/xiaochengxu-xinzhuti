const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{for(const mode of ['success','fail','unknown']){
 const dialogs=[],writes=[],alerts=[],signs=[];const p=mkPage('pages/planexport/index.js',{modal:o=>dialogs.push(o),alert:(...x)=>alerts.push(x),call:async(a,q)=>{writes.push(a);if(a==='qReqResult')return {found:false};if(mode==='fail')throw new Error('synthetic-reject');if(mode==='unknown')throw {unknown:true,reqId:'synthetic-req'};return {};}});p.load=()=>{};p.okSign=x=>signs.push(x);p.data.list=[{_id:'synthetic-plan',code:'synthetic-code'}];
 const e={currentTarget:{dataset:{id:'synthetic-plan'}}};p.confirmBill(e);p.confirmBill(e);assert.strictEqual(dialogs.length,1);assert.strictEqual(p.data.busyId,'synthetic-plan');dialogs[0].success({confirm:false});assert.strictEqual(p.data.busyId,'');
 p.confirmBill(e);dialogs[1].fail(new Error('synthetic-modal'));assert.strictEqual(p.data.busyId,'');
 p.confirmBill(e);dialogs[2].success({confirm:true});await tick();assert.strictEqual(writes.filter(a=>a==='keeperConfirmBill').length,1);assert.strictEqual(p.data.busyId,'');if(mode==='success')assert.strictEqual(signs.length,1);else assert.strictEqual(alerts[0][0],mode==='unknown'?'还没确认是否提交上':'确认失败');
}console.log('d1080 库管确认实发：确认前防重/取消/弹窗失败/成功/拒绝/结果未明');})().catch(e=>{console.error(e);process.exitCode=1;});
