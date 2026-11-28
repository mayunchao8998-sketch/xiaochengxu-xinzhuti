// 缺失购买方不能被空串包含关系当成同公司预勾；确认框也必须防双点。
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function make(component) { let p;const dialogs=[],writes=[];
vm.runInNewContext(fs.readFileSync(path.join(__dirname,component?'../miniprogram/pages/add-tool/sheets/saleinvoice-sheet/index.js':'../miniprogram/pages/saleinvoice/index.js'),'utf8'),{
 Page:x=>{p=x;},Component:x=>{p={data:x.data,...x.methods};},wx:{showLoading(){},hideLoading(){},showToast(){}},console,
 require:n=>n.endsWith('/api.js')?{call:()=>Promise.resolve([{id:'unknown-party',code:'synthetic',party:'',amount:100,weight:1,date:'2026-10-09'}]),modal:x=>dialogs.push(x),alert(){}}
 :n.endsWith('/submitFlow.js')?{submitFlow:(...a)=>{writes.push(a);return Promise.resolve({n:1});}}
 :n.endsWith('/fmt.js')?{money:x=>Number(x).toFixed(2)}:{}
});p.setData=(d,cb)=>{Object.assign(p.data,d);if(cb)cb.call(p);};p.triggerEvent=()=>{};return {p,dialogs,writes}; }
(async()=>{
 for(const component of [false,true]) { const {p,dialogs,writes}=make(component);
 p.data.canWrite=true;p.load({no:'synthetic-invoice',buyer:'测试单位名称',inc:100,incText:'100.00'});await tick();
 assert.strictEqual(p.data.narrowed,false,'购买方为空不能认作这张票的单位');assert.strictEqual(p.data.selN,0,'未知公司单据不自动预勾');
 p.toggle({currentTarget:{dataset:{i:0}}});p.confirm();p.confirm();assert.strictEqual(dialogs.length,1,'连点只出现一次回填确认');
 dialogs[0].success({confirm:false});assert.strictEqual(p.data.busy,false,'取消解锁');
 p.confirm();dialogs[1].success({confirm:true});await tick();assert.strictEqual(writes.length,1);assert.strictEqual(p.data.step,'done');
 }
 console.log('d1031：页面与半屏均验证缺购买方不误匹配、不预勾，确认框连点防重，取消和成功恢复');
})().catch(e=>{console.error(e);process.exitCode=1;});
