const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
let p,clears=0,enters=0;
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/welcome/index.js'),'utf8'),{
 Page:x=>{p=x;},wx:{},console,require:n=>n.endsWith('/intent.js')?{clearAll(){clears++;},fromQuery:()=>null}:{}
});p.setData=d=>Object.assign(p.data,d);p.enter=()=>{enters++;};
assert.doesNotThrow(()=>p.onLoad({scene:'%E0%A4%A'}),'损坏二维码编码不能阻断身份登录');
assert.strictEqual(enters,1,'不采纳坏定位，但继续登录');assert.strictEqual(clears,1,'坏新定位清掉旧定位，不能误开上一次单据');
console.log('d1039：二维码编码损坏不崩溃、拒绝旧定位、继续登录');
