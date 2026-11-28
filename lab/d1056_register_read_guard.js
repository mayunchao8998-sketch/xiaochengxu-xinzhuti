const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
(async()=>{
 const me={name:'合成新姓名',role:'sales',status:'active',phoneVerified:true,orgUnit:'贸易分公司'};
 const reads=[];const p=mkPage('pages/register/index.js',{fetchMe:()=>{const q=defer();reads.push(q);return q.promise;},call:async()=>({req:null})});
 p.onShow();p.onShow();reads[1].resolve(me);await tick();reads[0].resolve({name:'合成旧姓名',status:'pending'});await tick();assert.strictEqual(p.data.me.name,'合成新姓名','旧身份不得盖掉新身份');p.onHide();
 const q=mkPage('pages/register/index.js',{fetchMe:async()=>me,call:async()=>{throw new Error('合成申请读取失败');}});q.data.editMode=true;q.onShow();await tick();assert.strictEqual(q.data.netErr,true,'待审申请读失败不能伪装成没有申请');assert.strictEqual(q.data.loading,false);q.onHide();
 const pending=defer();let writes=0;const r=mkPage('pages/register/index.js',{fetchMe:async()=>me,call:async a=>{if(a==='myProfileReq')return pending.promise;writes++;return {};}});r.data.editMode=true;r.data.name='合成改名';r.data.orgMode=true;r.data.orgUnit='贸易分公司';r.onShow();r.saveProfile();await tick();assert.strictEqual(writes,0,'身份/申请未读完不得提交');pending.resolve({req:{_id:'synthetic-request',type:'org'}});await tick();assert.strictEqual(r.data.profReq._id,'synthetic-request');r.onHide();
 console.log('d1056 注册：旧身份不串回、待审申请读取失败关闭表单、未读完不写、待审申请保持');
})().catch(e=>{console.error(e);process.exitCode=1;});
