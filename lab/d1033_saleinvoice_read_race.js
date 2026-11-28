const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function make(component){let p;const reads=[];vm.runInNewContext(fs.readFileSync(path.join(__dirname,component?'../miniprogram/pages/add-tool/sheets/saleinvoice-sheet/index.js':'../miniprogram/pages/saleinvoice/index.js'),'utf8'),{
 Page:x=>{p=x;},Component:x=>{p={data:x.data,...x.methods};},console:{error(){}},wx:{showLoading(){},hideLoading(){}},
 require:n=>n.endsWith('/api.js')?{call:()=>new Promise((resolve,reject)=>reads.push({resolve,reject})),alert(){}}
 :n.endsWith('/fmt.js')?{money:x=>Number(x).toFixed(2)}:{}
 });p.setData=(d,cb)=>{Object.assign(p.data,d);if(cb)cb.call(p);};return {p,reads};}
(async()=>{for(const component of [false,true]){
 const a=make(component);a.p.load({no:'synthetic',inc:100});a.reads[0].resolve(null);await tick();
 assert(a.p.data.error,'待开票回包缺失应报读取失败');assert.notStrictEqual(a.p.data.step,'match','不能冒充没有待开票单');assert.strictEqual(a.p.data.busy,false);
 const b=make(component);b.p.load({no:'old',inc:100});b.p.load({no:'new',inc:200});b.reads[1].resolve([]);await tick();b.reads[0].resolve([]);await tick();assert.strictEqual(b.p.data.cur.no,'new','旧读取不得重选旧票');
 b.p.load({no:'late',inc:300});b.p.again();b.reads[2].resolve([]);await tick();assert.strictEqual(b.p.data.step,'pick','重选后迟到读数不能把界面拉回匹配页');assert.strictEqual(b.p.data.cur,null);
 if(component){b.p.load({no:'before-reopen',inc:400});b.p.reset();b.reads[3].resolve([]);await tick();assert.strictEqual(b.p.data.step,'pick','半屏重新打开也取消旧读取');assert.strictEqual(b.p.data.busy,false);}
 }console.log('d1033：销项页面/半屏待开票回包完整性、乱序选票、重选及重开取消旧读取');})().catch(e=>{console.error(e);process.exitCode=1;});
