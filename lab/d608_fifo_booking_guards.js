'use strict';
const assert=require('assert'),{row,build}=require('./d606_fifo_booking_returns');
const i=row('FAKE_I','in','2026-09-01',10,30000),o=row('FAKE_O','out','2026-09-20',4,16000);
const cases=[
 ['CORR_ORPHAN',[i,row('FAKE_R','out','2026-09-28',-1,-4000,{correctsCode:'MISSING'})]],
 ['CORR_EXCESS',[i,o,row('FAKE_R','out','2026-09-28',-5,-20000,{correctsCode:'FAKE_O'})]],
 ['DUPLICATE_EVENT',[i,o,o]],
 ['CORR_MODE',[i,row('FAKE_R','out','2026-09-28',-1,-4000,{correctsCode:'FAKE_I'})]],
 ['CORR_ORDER',[row('FAKE_R','out','2026-09-01',-1,-4000,{correctsCode:'FAKE_O'}),i,o]],
 ['NEG_QTY',[i,row('FAKE_R','out','2026-09-28',-1,-4000)]],
 ['CORR_CHAIN',[i,o,row('FAKE_R','out','2026-09-28',-1,-4000,{correctsCode:'FAKE_O'}),row('FAKE_R2','out','2026-09-29',-1,-4000,{correctsCode:'FAKE_R'})]]
];
for(const [code,os]of cases){const r=build(os);assert.strictEqual(r.ready,false,code);assert(r.issues.some(x=>x.code===code),JSON.stringify(r.issues));assert.strictEqual(r.layers.length+r.outs.length+r.direct.length,0);}
const voided=build([i,Object.assign({},o,{voided:true}),row('FAKE_R','out','2026-09-28',-1,-4000,{correctsCode:'FAKE_O'})]);
assert.strictEqual(voided.ready,true);assert.strictEqual(voided.outs.length,0,'作废原单及其冲销排除一次');
const data=[i,o];const before=JSON.stringify(data);build(data);assert.strictEqual(JSON.stringify(data),before);
console.log('d608：通过 24、失败 0');
