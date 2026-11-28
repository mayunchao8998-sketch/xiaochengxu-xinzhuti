const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{for(const mode of ['success','fail','unknown']){
 const dialogs=[],alerts=[],writes=[];const p=mkPage('pages/pickup-tool/index.js',{modal:x=>dialogs.push(x),alert:(...a)=>alerts.push(a),call:async(a,q)=>{writes.push([a,q]);if(a==='qReqResult')return {found:false};if(mode==='fail')throw new Error('合成开单拒绝');if(mode==='unknown')throw {unknown:true,reqId:'synthetic-request'};return {};} });
 p.load=()=>{};Object.assign(p.data,{saleOpen:'test-order',list:[{_id:'test-order',orderId:'test-id'}],doneList:[],saleRows:[{disp:'测试规格',spec:'test',wText:'1.000',pText:'3000',planW:1,planP:3000,wChg:false,pChg:false}],saleW:'1.000',saleAmt:'3,000.00'});
 p.doSale({currentTarget:{dataset:{f:'xlsx'}}});dialogs[0].success({confirm:true});await tick();
 assert.strictEqual(writes[0][0],'issueSaleBill');assert.strictEqual(writes[0][1].rows[0].weight,1);assert.strictEqual(writes[0][1].rows[0].price,3000);assert.strictEqual(p.data.salePdfBusy,false);
 if(mode==='success')assert.strictEqual(p.data.saleOpen,'');else{assert.strictEqual(p.data.saleOpen,'test-order');assert.strictEqual(p.data.saleRows[0].wText,'1.000');assert.strictEqual(alerts[0][0],mode==='unknown'?'还没确认是否提交上':'开单失败');}
}console.log('d1045 提货：共用提交链开单成功/业务拒绝/结果未明保留原数');})().catch(e=>{console.error(e);process.exitCode=1;});
