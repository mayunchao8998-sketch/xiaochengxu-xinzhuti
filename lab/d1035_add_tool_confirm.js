const assert=require('assert');const {mkPage}=require('./mpload');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const dialogs=[],alerts=[],writes=[];let mode='ok';
 const p=mkPage('pages/add-tool/index.js',{modal:o=>dialogs.push(o),alert:(...a)=>alerts.push(a),call:async(a,q)=>{writes.push([a,q]);if(mode==='unknown')throw {unknown:true,reqId:'synthetic'};if(mode==='fail')throw new Error('测试业务拒绝');return {code:'synthetic-code'};}});
 Object.assign(p.data,{mode:'in',truck:'测试车辆',party:'测试供货单位',photos:[],items:[{spec:'Φ25×9000',weight:'0.980',pieces:'40',heat:''}],fromSettle:false});p.uploadAll=()=>Promise.resolve([]);
 p.save();p.save();assert.strictEqual(dialogs.length,0,'入库不再弹系统框（问1015/1027 升半屏）');assert.strictEqual(p.data.cfOpen,true);assert.strictEqual(p.data.cfRows.length,1);assert.strictEqual(p.data.cfRows[0].spec,'Φ25×9000');assert.strictEqual(p.data.cfRows[0].tons,'0.980','半屏规格｜吨逐行，不用点号串');
 p.cfBack();assert.strictEqual(p.data.cfOpen,false);assert.strictEqual(p.data.saving,false);assert.strictEqual(p.data.items[0].weight,'0.980');assert.strictEqual(writes.length,0);
 p.data.fromSettle=true;p.save();assert.strictEqual(dialogs[0].title,'缺少凭证');assert.strictEqual(writes.length,0);p.data.fromSettle=false;
 p.save();assert.strictEqual(p.data.cfOpen,true);p.cfOk();await tick();assert.strictEqual(p.data.saving,false);assert.strictEqual(p.data.items[0].spec,'');assert.strictEqual(writes[0][0],'addOrder');assert.strictEqual(writes[0][1].order.items[0].weight,0.98);
 Object.assign(p.data,{truck:'测试车辆',items:[{spec:'Φ25×9000',weight:'0.980',pieces:'40'}]});mode='fail';p.save();p.cfOk();await tick();assert.strictEqual(dialogs[1].title,'提交失败');assert.strictEqual(dialogs[1].content,'测试业务拒绝');assert.strictEqual(p.data.truck,'测试车辆');
 mode='unknown';p.save();p.cfOk();await tick();assert.strictEqual(alerts[0][0],'还没确认是否提交上');assert.strictEqual(alerts[0][1],'填的内容都还在');assert.strictEqual(p.data.truck,'测试车辆');assert.strictEqual(p.data.saving,false);
 console.log('d1035：入库工具确认数量分行、防重/取消/凭证/成功/明确失败/结果未明保留输入');
})().catch(e=>{console.error(e);process.exitCode=1;});
