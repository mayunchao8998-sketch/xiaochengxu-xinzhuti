// 已批准24号图：识别多票、挑单、差额确认、空、成功、部分冲突、未明保留原票。
const assert=require('assert');const {mkPage}=require('./mpload');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const dialogs=[],alerts=[],writes=[];let mode='ok';
 const p=mkPage('pages/saleinvoice/index.js',{
 call:async(a,q)=>{if(a==='qSaleUninvoiced')return [{id:'synthetic-order',code:'synthetic',date:'2026-10-09',party:'测试单位',weight:2,amount:6000}];writes.push([a,q]);if(mode==='unknown')throw {unknown:true,reqId:'synthetic'};return {n:1,same:0,conflict:['synthetic-conflict']};},
 modal:o=>dialogs.push(o),alert:(...a)=>alerts.push(a)
 });p.data.canWrite=true;
 p.onParsed({ok:false});assert.strictEqual(p.data.error,'没能识别这份发票。');
 p.onParsed({ok:true,invoices:[{no:'synthetic-1',inc:6000,buyer:'测试单位'},{no:'synthetic-2',inc:7000,buyer:'测试单位'}]});
 assert.strictEqual(p.data.step,'list');assert.strictEqual(p.data.invoices.length,2);p.pick({currentTarget:{dataset:{i:1}}});await tick();
 assert.strictEqual(p.data.step,'match');assert.strictEqual(p.data.cur.no,'synthetic-2');assert.strictEqual(p.data.selN,1);assert.strictEqual(p.data.diffBad,true);assert.strictEqual(p.data.diff,'−1,000.00');
 p.confirm();assert(dialogs[0].content.includes('差 −1,000.00 元'),'差额不是一致，必须明确确认');dialogs[0].success({confirm:true});await tick();
 assert.strictEqual(p.data.step,'done');assert.strictEqual(p.data.doneN,1);assert.strictEqual(dialogs[1].title,'有 1 张没回填');assert(dialogs[1].content.includes('没有覆盖'));
 p.again();assert.strictEqual(p.data.step,'pick');assert.strictEqual(p.data.cur,null);assert.strictEqual(p.data.orders.length,0);
 p.data.cur={no:'unknown-invoice',date:'2026-10-09',inc:6000,incText:'6,000.00'};p.data.orders=[{id:'synthetic-order',on:true,amount:6000}];p.calc();mode='unknown';p.confirm();dialogs[2].success({confirm:true});await tick();
 assert.strictEqual(p.data.busy,false);assert.strictEqual(p.data.cur.no,'unknown-invoice');assert.strictEqual(p.data.orders[0].on,true);assert.strictEqual(p.data.error,'还没确认是否提交上');assert.strictEqual(alerts.length,1,'接共用三态出路');
 console.log('d1034：销项多票/差额/成功/部分冲突/继续/未明保留原票与共用出路通过');
})().catch(e=>{console.error(e);process.exitCode=1;});
