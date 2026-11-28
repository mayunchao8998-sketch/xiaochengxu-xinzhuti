const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 let res={order:{code:'synthetic',mode:'out'}};const p=mkPage('pages/request/index.js',{call:async()=>res});p.load();await tick();assert(p.data.error,'缺货物明细不能变成可修改空单');
 res={order:{code:'synthetic',mode:'out',items:[],rev:0}};p.load();await tick();assert.strictEqual(p.data.error,'','重新读成功清掉旧错误');assert.strictEqual(p.data.ready,true);
 const dialogs=[];const q=mkPage('pages/request/index.js',{modal:x=>dialogs.push(x)});Object.assign(q.data,{id:'synthetic',type:'void',typeText:'申请作废',reason:'登记错误',ready:true,error:'读失败'});q.submit();assert.strictEqual(dialogs.length,0,'读失败不允许发申请');q.data.error='';q.data.okDone=true;q.submit();assert.strictEqual(dialogs.length,0,'已提交不可再交');
 console.log('d1046 申请页：残缺原单封闭、读取重试恢复、错误/已提交动作关闭');
})().catch(e=>{console.error(e);process.exitCode=1;});
