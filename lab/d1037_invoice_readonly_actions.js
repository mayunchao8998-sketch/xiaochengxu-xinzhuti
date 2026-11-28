const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
for(const component of [false,true]){
 let p;const writes=[],dialogs=[];let choices=0;
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,component?'../miniprogram/pages/add-tool/sheets/invoice-sheet/index.js':'../miniprogram/pages/invoice/index.js'),'utf8'),{
 Page:x=>{p=x;},Component:x=>{p={data:x.data,...x.methods};},console,wx:{chooseMessageFile(){choices++;},showLoading(){},hideLoading(){}},
 require:n=>n.endsWith('/api.js')?{dropCache(){},modal:x=>dialogs.push(x)}:n.endsWith('/submitFlow.js')?{settleFlow:(...a)=>{writes.push(a);return Promise.resolve({result:{unknown:true}});}}:n.endsWith('/invoiceCheck.js')?require('../miniprogram/utils/invoiceCheck.js'):{}
 });p.setData=d=>Object.assign(p.data,d);p.data.canWrite=false;p.data.verdict='ok';p._fileID='synthetic-file';
 p.choose();p.apply();p.doApply();p.unapply();
 assert.strictEqual(choices,0,'只读不打开文件选择');assert.strictEqual(writes.length,0,'只读不触发核销');assert.strictEqual(dialogs.length,0,'只读不弹撤销确认');
}
console.log('d1037：发票页面及半屏只读上传/核销/撤销处理器全部关闭');
