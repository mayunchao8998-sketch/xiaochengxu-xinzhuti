'use strict';
const assert=require('assert'),crypto=require('crypto'),{F,row,cost,build}=require('./d606_fifo_booking_returns');
const orders=[row('FAKE_I','in','2026-09-01',10,30000),row('FAKE_O','out','2026-09-20',4,16000),row('FAKE_R','out','2026-09-28',-1,-4000,{correctsCode:'FAKE_O'})];
const sample=()=>{const r=F.fifoBuild(orders,cost,{rateFen:45});return JSON.stringify({r,s:F.fifoSum(r),l:F.fifoLeft(r),q:F.fifoShadow(r,[{id:'FAKE_Q',rows:[{spec:'Φ16×9000',weight:2,saleAmount:8000}]}])});};
const json=sample(),hash=crypto.createHash('sha256').update(json).digest('hex');
console.log('DEFAULT_JSON_SHA256 '+hash);
if(process.env.DEFAULT_ONLY==='1')process.exit(0);
// 哈希变更依据（问1081-38-11）：问1081-05（904e4ebf0）起 d606 夹具给出库行补 wxStatus:'done'，fifoBuild 把该字段原样回显进 outs，
// 序列化多出一处 ,"wxStatus":"done"，哈希由 7ae38270… 变为 a6ffa108…。除此之外输出逐字节不变：下面第二条把这一处去掉后必须仍等于原哈希 7ae38270…。
// 已用 904e4ebf0^ 与 904e4ebf0 两个提交各自的 shared/fifo.js＋夹具实算核对：差异只有这一个字段。
assert.strictEqual(hash,process.env.DEFAULT_EXPECT||'a6ffa108ca56d7beeac5ff83dc3c2220bda7ccb94255c0c11fdc3927f3b4ce31');
if(!process.env.DEFAULT_EXPECT){
  assert.strictEqual((json.match(/"wxStatus":"done"/g)||[]).length,1,'wxStatus 回显应恰为一处');
  assert.strictEqual(crypto.createHash('sha256').update(json.replace(/,"wxStatus":"done"/g,'')).digest('hex'),'7ae38270708a77d33bd5cbd18d0bc21f960dd2a5ac2bb74b1f633d7aa0dc2f9a','去掉 wxStatus 回显后必须等于问1081-05 之前的原哈希（即 FIFO 数值零变化）');
}
assert.strictEqual(JSON.stringify(F.fifoBuild(orders,cost,{rateFen:45,attribution:'legacy'})),JSON.stringify(F.fifoBuild(orders,cost,{rateFen:45})));
const r=build(orders);assert.strictEqual(r.attribution,'booking');assert.strictEqual(r.ver,'fifo-c3-1-booking-1');
assert.throws(()=>F.fifoShadow(r,[]),/BOOKING_SHADOW_UNSUPPORTED/);
console.log('d610：通过 5、失败 0');
