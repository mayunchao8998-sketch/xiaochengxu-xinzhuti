// 演练八：settle 云函数发的号必须跟 api 一模一样（两边都会发号，格式一分岔就是两套单号）
const path=require('path'), fs=require('fs'), vm=require('vm'), Module=require('module');
const stub=require('wx-server-sdk');
const S=stub.__STORE;
// settle 引了几个只在导入/解析时才用得上的三方包，发号逻辑用不着，一律桩成空对象
const STUBS={ xlsx:{}, 'adm-zip':function(){}, jszip:{}, exceljs:{}, pdfjs:{}, 'iconv-lite':{decode:x=>String(x)} };
function load(rel){
  const f=path.join(__dirname,'..',rel);
  const m=new Module(f,null); m.filename=f; m.paths=Module._nodeModulePaths(path.dirname(f));
  const req=id=> id==='wx-server-sdk'?stub:(STUBS[id] || m.require(id));
  const fn=vm.runInThisContext(Module.wrap(fs.readFileSync(f,'utf8')),{filename:f});
  fn.call(m.exports,m.exports,req,m,f,path.dirname(f));
  return m;
}
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

// 用 vm 把两个云函数的 nextCode 都掏出来对比
function grab(rel){
  const f=path.join(__dirname,'..',rel);
  const src=fs.readFileSync(f,'utf8');
  const i=src.indexOf('async function nextCode');
  const j=src.indexOf('\n}\n', i);
  return src.slice(i, j+2);
}
console.log('\n【演练八】settle ↔ api 发号一致');
const a=grab('cloudfunctions/api/index.js').replace(/ORDERS/g,"'orders'");
const b=grab('cloudfunctions/settle/index.js');
// 变量名可以不同（原来就一个叫 cur 一个叫 curSeq），要比的是发号逻辑
const norm=t=>t.replace(/\/\/[^\n]*/g,'').replace(/\bcurSeq\b/g,'cur').replace(/\s+/g,' ').trim();
ok(norm(a)===norm(b), '两处 nextCode 的发号逻辑逐字相同（变量名差异已归一）');
if(norm(a)!==norm(b)){
  const A=norm(a).split(' '), B=norm(b).split(' ');
  for(let i=0;i<Math.max(A.length,B.length);i++) if(A[i]!==B[i]){
    console.log('    首处不同 @'+i, JSON.stringify(A.slice(i-4,i+8).join(' ')), '≠', JSON.stringify(B.slice(i-4,i+8).join(' '))); break;
  }
}

// 实跑 settle 的 nextCode：counters 不存在 → 走兜底 seqNow
(async()=>{
Object.keys(S).forEach(k=>{ if(k!=='__openid') delete S[k]; });
S.orders=[
  {_id:'a',mode:'out',date:'2026-08-26',code:'SJTH-202608-001'},
  {_id:'b',mode:'out',date:'2026-08-27',code:'SJTH-202608-002'},
  {_id:'c',mode:'out',date:'2026-07-30',code:'SJTH-202607-009'},
  {_id:'d',mode:'in', date:'2026-08-28',code:'RK20260828-001'},
];
const m=load('cloudfunctions/settle/index.js');
// 直接调内部 nextCode：用 vm 在模块作用域里取
const f=path.join(__dirname,'..','cloudfunctions','settle','index.js');
const src=fs.readFileSync(f,'utf8')+'\n;module.exports.__nextCode = nextCode;';
const mm=new Module(f,null); mm.filename=f; mm.paths=Module._nodeModulePaths(path.dirname(f));
const fn=vm.runInThisContext(Module.wrap(src),{filename:f});
fn.call(mm.exports,mm.exports,(id)=>id==='wx-server-sdk'?stub:(STUBS[id] || mm.require(id)),mm,f,path.dirname(f));
const nc=mm.exports.__nextCode;

let c=await nc('out','2026-08-28');
console.log('  兜底发号（本月已有 001、002）→', c);
ok(c==='SJTH-202608-003', '接着 002 往下发 003，实得 '+c);

c=await nc('out','2026-09-01');
console.log('  跨月发号（9 月还没单）→', c);
ok(c==='SJTH-202609-001', '新月从 001 重新起，实得 '+c);

c=await nc('in','2026-08-28');
console.log('  入库发号（当天已有 RK20260828-001）→', c);
ok(/^RK20260828-\d{3}$/.test(c), '入库仍按日 RK+YYYYMMDD，实得 '+c);

// 作废过的单不能让号退回去
S.orders.push({_id:'e',mode:'out',date:'2026-08-28',code:'SJTH-202608-003',voided:true});
c=await nc('out','2026-08-28');
console.log('  003 作废后再发 →', c);
ok(c==='SJTH-202608-004', '作废的号不回收，继续发 004（按 count 的老写法这里会退回 003 撞号），实得 '+c);

console.log('\n  ——— 演练八结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
