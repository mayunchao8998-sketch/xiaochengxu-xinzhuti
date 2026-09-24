// 演练十：拿线上真实现状喂进去 —— 部署后第一张新单绝不能跟已有的纸质单撞号
const path=require('path'), fs=require('fs'), vm=require('vm'), Module=require('module');
const stub=require('wx-server-sdk'); const S=stub.__STORE;
const STUBS={ xlsx:{}, 'adm-zip':function(){}, jszip:{}, exceljs:{}, 'iconv-lite':{decode:x=>String(x)} };
function grabNextCode(rel){
  const f=path.join(__dirname,'..',rel);
  const src=fs.readFileSync(f,'utf8')+'\n;module.exports.__nextCode = nextCode;';
  const m=new Module(f,null); m.filename=f; m.paths=Module._nodeModulePaths(path.dirname(f));
  const fn=vm.runInThisContext(Module.wrap(src),{filename:f});
  fn.call(m.exports,m.exports,(id)=>id==='wx-server-sdk'?stub:(STUBS[id]||m.require(id)),m,f,path.dirname(f));
  return m.exports.__nextCode;
}
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};
const reset=(orders)=>{ Object.keys(S).forEach(k=>{ if(k!=='__openid') delete S[k]; }); S.orders=orders; };

// 线上真实现状：code 全是老 CK 号；001 的提货单号填了 SJTH-202608-001，002 那栏还空着
const LIVE = [
  {_id:'a',mode:'out',date:'2026-08-26',code:'CK20260827-001',ticketNo:'SJTH-202608-001'},
  {_id:'b',mode:'out',date:'2026-08-27',code:'CK20260827-002',ticketNo:''},
  {_id:'c',mode:'in', date:'2026-08-28',code:'RK20260828-001'},
];
const USED = ['SJTH-202608-001','SJTH-202608-002'];   // 纸质单已经用掉的号

(async()=>{
console.log('\n【演练十】线上现状下发号，不许跟纸质单撞');
const api=grabNextCode('cloudfunctions/api/index.js');
const set=grabNextCode('cloudfunctions/settle/index.js');

reset(JSON.parse(JSON.stringify(LIVE)));
let c=await api('out','2026-08-28');
console.log('  库里：code 全是 CK；ticketNo 只有 001 填了；002 那栏空着');
console.log('  部署后第一张新单 →', c);
ok(!USED.includes(c), '没跟纸质单 001/002 撞号：'+c);
ok(c==='SJTH-202608-003', '正确接到 003（001、002 都被占着）：'+c);

// settle 那条路必须发一样的号
reset(JSON.parse(JSON.stringify(LIVE)));
let c2=await set('out','2026-08-28');
console.log('  从结算单补录那条路 →', c2);
ok(c2===c, 'settle 跟 api 发同一个号：'+c2+' / '+c);

// 002 的提货单号补上之后，仍然是 003，不能跳到 004 也不能退回
reset(JSON.parse(JSON.stringify(LIVE)).map(x=> x._id==='b' ? {...x, ticketNo:'SJTH-202608-002'} : x));
c=await api('out','2026-08-28');
console.log('  补上 002 的提货单号之后 →', c);
ok(c==='SJTH-202608-003', '还是 003，补单号不影响发号：'+c);

// 极端：全部单号都没填（最坏情况），靠"本月张数"兜底也不能撞
reset([
  {_id:'a',mode:'out',date:'2026-08-26',code:'CK20260827-001',ticketNo:''},
  {_id:'b',mode:'out',date:'2026-08-27',code:'CK20260827-002',ticketNo:''},
]);
c=await api('out','2026-08-28');
console.log('  最坏情况（两张单一个 SJTH 号都没填）→', c);
ok(!USED.includes(c), '靠本月张数兜底，仍不撞纸质单：'+c);
ok(c==='SJTH-202608-003', '本月已有 2 张 → 发 003：'+c);

// 作废单也占位子，不能因为作废就把号让出来
reset([
  {_id:'a',mode:'out',date:'2026-08-26',code:'SJTH-202608-001',ticketNo:'SJTH-202608-001'},
  {_id:'b',mode:'out',date:'2026-08-27',code:'SJTH-202608-002',ticketNo:'SJTH-202608-002',voided:true},
]);
c=await api('out','2026-08-28');
console.log('  002 作废之后 →', c);
ok(c==='SJTH-202608-003', '作废的号不回收，继续 003：'+c);

// 新的一个月，干净起步
reset(JSON.parse(JSON.stringify(LIVE)));
c=await api('out','2026-09-03');
console.log('  9 月第一单 →', c);
ok(c==='SJTH-202609-001', '新月从 001 起，不受 8 月影响：'+c);

console.log('\n  ——— 演练十结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
