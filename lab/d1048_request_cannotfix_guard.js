const assert=require('assert');const {mkPage}=require('./mpload');
const dialogs=[];const p=mkPage('pages/request/index.js',{modal:x=>dialogs.push(x)});p.data.id='synthetic-order';
p.cannotFix();p.cannotFix();assert.strictEqual(dialogs.length,1,'补不了确认期间必须防重');
dialogs[0].success({confirm:false});assert.strictEqual(p._cfBusy,false);
p.cannotFix();dialogs[1].success({confirm:true,content:' '});assert.strictEqual(p._cfBusy,false,'无原因不提交并释放');
p.cannotFix();dialogs[2].fail(new Error('合成弹层失败'));assert.strictEqual(p._cfBusy,false);
console.log('d1048 补不了弹层：同步防重、取消/空原因/弹层失败释放');
