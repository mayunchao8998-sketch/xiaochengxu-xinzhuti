const assert=require('assert');const {mkPage}=require('./mpload');
const dialogs=[];const p=mkPage('pages/planexport/index.js',{modal:o=>dialogs.push(o),call:async()=>[]});
wx.getDeviceInfo=()=>({platform:'android',benchmarkLevel:50});p.onLoad({});assert.strictEqual(p.data.lite,true);
p.data.list=[{_id:'synthetic-plan',cars:[{truck:'synthetic-truck',driver:'synthetic-driver',driverPhone:'synthetic-phone',driverIdNo:'synthetic-id'}],rows:[{car:0}]}];
const e={currentTarget:{dataset:{i:0}}};p.confirmExport(e);p.confirmExport(e);
assert.strictEqual(dialogs.length,1,'证件确认弹层不能连开');assert.strictEqual(p.data.busyId,'synthetic-plan');
dialogs[0].success({confirm:false});assert.strictEqual(p.data.busyId,'');
p.confirmExport(e);dialogs[1].fail(new Error('synthetic-modal-fail'));assert.strictEqual(p.data.busyId,'');
console.log('d1078 库管提货安卓降级、确认层防重、取消/失败解锁');
