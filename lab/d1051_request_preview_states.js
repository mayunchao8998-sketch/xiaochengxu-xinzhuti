const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
const doc={_id:'synthetic-order',code:'synthetic-code',mode:'out',rev:2,date:'2026-10-09',truck:'合成车辆',driver:'合成司机',driverPhone:'合成电话',driverIdNo:'合成证件',party:'合成单位',items:[{spec:'Φ25×9000',pieces:40,weight:0.98,salePrice:3000}],logs:[],salesFix:{fields:['driver']}};
(async()=>{
 const p=mkPage('pages/request/index.js',{call:async()=>({order:doc})});p.data.id=doc._id;p.load();await tick();assert.strictEqual(p.data.code,'synthetic-code');assert.strictEqual(p.data.totalWeight,'0.980');assert.strictEqual(p.data.totalPieces,40);assert.strictEqual(p.data.itemsLocked,false);assert.strictEqual(p.data.fixMiss.driver,true);
 p.onField({currentTarget:{dataset:{field:'driver'}},detail:{value:'合成新司机'}});await tick();assert.strictEqual(p.data.was.driver,'合成司机');assert(p.data.sumDiffs.some(x=>x.label==='司机'&&x.from==='合成司机'&&x.to==='合成新司机'));
 const sealed=mkPage('pages/request/index.js',{call:async()=>({order:{...doc,saleSettleStatus:'settled',logs:[]}})});sealed.load();await tick();assert.strictEqual(sealed.data.sealedOnly,true);assert.strictEqual(sealed.data.f.party,'合成单位');
 const settled=mkPage('pages/request/index.js',{call:async()=>({order:{...doc,items:[{...doc.items[0],settled:true}]}})});settled.load();await tick();assert.strictEqual(settled.data.itemsLocked,true);
 const dead=mkPage('pages/request/index.js',{call:async()=>({order:{...doc,voided:true}})});dead.load();await tick();assert.strictEqual(dead.data.error,'该单据已作废');
 const bad=mkPage('pages/request/index.js',{call:async()=>{throw new Error('合成读数失败');}});bad.load();await tick();assert.strictEqual(bad.data.error,'加载失败：合成读数失败');assert.strictEqual(bad.data.ready,true);
 p.draftClear();assert.strictEqual(p.data.undoBar,true);p.undoClear();assert.strictEqual(p.data.undoBar,false);assert.strictEqual(p.data.f.driver,'合成新司机');
 console.log('d1051 申请十二帧基础：真实读单/原值差异/封账/已结算/补资料字段/作废/读失败/草稿清除撤销');
})().catch(e=>{console.error(e);process.exitCode=1;});
