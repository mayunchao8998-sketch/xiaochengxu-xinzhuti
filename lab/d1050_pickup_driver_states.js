const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{for(const mode of ['success','fail','unknown']){
 const writes=[],alerts=[],signs=[],toasts=[];const p=mkPage('pages/pickup-tool/index.js',{call:async(a,q)=>{writes.push([a,q]);if(a==='qReqResult')return {found:false};if(mode==='fail')throw new Error('合成司机保存拒绝');if(mode==='unknown')throw {unknown:true,reqId:'synthetic-request'};return {};},alert:(...a)=>alerts.push(a)});p.load=()=>{};p.okSign=x=>signs.push(x);wx.showToast=x=>toasts.push(x);
 Object.assign(p.data,{busyId:'',isSales:true,lockedList:[{_id:'synthetic-plan',missing:true,trucks:[{truckNo:' 合成车辆 ',driver:' 合成司机 ',driverPhone:' 合成电话 ',driverIdNo:' 合成证件 '}]}]});
 p.issuePickup({currentTarget:{dataset:{id:'synthetic-plan'}}});assert.strictEqual(writes.length,0);assert.strictEqual(toasts[0].title,'先在上面补齐司机车牌并保存');
 p.onLockInput({currentTarget:{dataset:{li:0,ti:0,f:'driver'}},detail:{value:'合成新司机'}});assert.strictEqual(p.data.lockedList[0].trucks[0].driver,'合成新司机');
 p.saveLockTrucks({currentTarget:{dataset:{li:0}}});p.saveLockTrucks({currentTarget:{dataset:{li:0}}});await tick();assert.strictEqual(writes.filter(x=>x[0]==='fillLockTrucks').length,1);assert.strictEqual(writes[0][1].trucks[0].truckNo,'合成车辆');assert.strictEqual(writes[0][1].trucks[0].driver,'合成新司机');assert.strictEqual(p.data.busyId,'');
 if(mode!=='success'){assert.strictEqual(p.data.lockedList[0].trucks[0].driver,'合成新司机');assert.strictEqual(alerts[0][0],mode==='unknown'?'还没确认是否提交上':'保存失败');}
 }console.log('d1050 提货补司机：缺项不出单、在输数据送达、保存防重/成功/拒绝/未明保留');
})().catch(e=>{console.error(e);process.exitCode=1;});
