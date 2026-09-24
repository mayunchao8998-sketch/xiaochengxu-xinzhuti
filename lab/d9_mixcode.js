// 演练九：库里新旧两种号混着（001 是老 CK 号、002 已经是 SJTH 号），新代码接着发什么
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

(async()=>{
console.log('\n【演练九】新旧单号混存时的发号（真实现状：001 是 CK 号，002 已是 SJTH 号）');
Object.keys(S).forEach(k=>{ if(k!=='__openid') delete S[k]; });
S.orders=[
  // 8-26 那车：8-27 定规矩之前建的，还是老 CK 号
  {_id:'a',mode:'out',date:'2026-08-26',code:'CK20260827-001',ticketNo:'SJTH-202608-001'},
  // 第二批：新规矩之后，已经是 SJTH 号
  {_id:'b',mode:'out',date:'2026-08-27',code:'SJTH-202608-002',ticketNo:'SJTH-202608-002'},
  {_id:'c',mode:'in', date:'2026-08-28',code:'RK20260828-001'},
];
const nc=grabNextCode('cloudfunctions/api/index.js');
let c=await nc('out','2026-08-28');
console.log('  下一张出库单 →', c);
ok(c==='SJTH-202608-003', '接着已有的 002 发 003，不跟它撞：'+c);
ok(c!=='SJTH-202608-001' && c!=='SJTH-202608-002', '没有回头覆盖已有的号');

// 老 CK 号混在库里，不能把 SJTH 的序列带偏（前缀不同，本来就该各走各的）
S.orders.push({_id:'d',mode:'out',date:'2026-08-28',code:'CK20260828-009',ticketNo:''});
const c2=await nc('out','2026-08-28');
console.log('  库里再混进一张老 CK 号之后 →', c2);
ok(/^SJTH-202608-\d{3}$/.test(c2), '仍走 SJTH 序列、没被老 CK 号带成 CK20260828-010：'+c2);
ok(Number(c2.slice(-3)) > Number(c.slice(-3)), '号只往前走，不回头：'+c+' → '+c2);

// 连发三张：号一旦发出就占住（counters 原子计数器），哪怕那张单最后没建成也跳号——
// 宁可跳号也不撞号。所以这里只验「严格递增、不重号」，不写死具体数字。
const seq=[];
for(let i=0;i<3;i++){
  const x=await nc('out','2026-08-28');
  seq.push(x);
  S.orders.push({_id:'x'+i,mode:'out',date:'2026-08-28',code:x});
}
console.log('  连开三单 →', seq.join(' → '));
const nums=seq.map(x=>Number(x.slice(-3)));
ok(new Set(seq).size===3, '三个号互不相同');
ok(nums[1]===nums[0]+1 && nums[2]===nums[1]+1, '逐张 +1 递增：'+nums.join(','));
ok(nums[0] > Number(c2.slice(-3)), '接着上一次发的号往下走，没有回头覆盖');

// 跨到 9 月
c=await nc('out','2026-09-02');
console.log('  9 月第一单 →', c);
ok(c==='SJTH-202609-001', '新月从 001 起：'+c);

console.log('\n  ——— 演练九结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
