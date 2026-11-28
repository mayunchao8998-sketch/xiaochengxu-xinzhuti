const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{for(const mode of ['success','fail','unknown']){
 const dialogs=[],alerts=[],writes=[];const p=mkPage('pages/request/index.js',{modal:x=>dialogs.push(x),alert:(...a)=>alerts.push(a),call:async(a,q)=>{writes.push([a,q]);if(a==='qReqResult')return {found:false};if(mode==='fail')throw new Error('合成申请拒绝');if(mode==='unknown')throw {unknown:true,reqId:'synthetic-request'};return {};}});
 Object.assign(p.data,{ready:true,id:'synthetic-order',type:'void',typeText:'申请作废',reason:'登记错误',code:'synthetic-code'});
 p.submit();p.submit();assert.strictEqual(dialogs.length,1);assert.strictEqual(dialogs[0].title,'提交作废申请');assert(dialogs[0].content.includes('作废后这张单不计入库存与资金'));dialogs[0].success({confirm:false});assert.strictEqual(p._busy,false);assert.strictEqual(p.data.reason,'登记错误');
 p.submit();dialogs[1].success({confirm:true});await tick();assert.strictEqual(writes[0][0],'applyRequest');assert.strictEqual(writes[0][1].type,'void');assert.strictEqual(writes[0][1].reason,'登记错误');assert.strictEqual(p.data.saving,false);
 if(mode==='success'){assert.strictEqual(p.data.okDone,true);assert.strictEqual(p.data.code,'synthetic-code');p.submit();assert.strictEqual(dialogs.length,2);}else{assert.strictEqual(p.data.okDone,false);assert.strictEqual(p.data.reason,'登记错误');assert.strictEqual(alerts[0][0],mode==='unknown'?'还没确认是否提交上':'提交失败');}
 }
 for(const type of ['void','unsettle','unseal']){const dialogs=[];const p=mkPage('pages/request/index.js',{modal:x=>dialogs.push(x)});Object.assign(p.data,{ready:true,id:'synthetic',type,typeText:{void:'申请作废',unsettle:'申请撤销结算',unseal:'申请解封'}[type],reason:'登记错误'});p.submit();assert.strictEqual(dialogs.length,1);assert(dialogs[0].title.includes({void:'作废',unsettle:'撤销结算',unseal:'解封'}[type]));}
 console.log('d1047 申请：后果确认、防重/取消/成功留页/已办关闭/拒绝/未明内容保留');
})().catch(e=>{console.error(e);process.exitCode=1;});
