// 演练十二：对外展示单号一律用提货单号；提货申请单编号钉死不随集合变化
const path=require('path'), fs=require('fs'), vm=require('vm'), Module=require('module');
const stub=require('wx-server-sdk'); const S=stub.__STORE;
const STUBS={ xlsx:{}, 'adm-zip':function(){}, jszip:{}, exceljs:{}, 'iconv-lite':{decode:x=>String(x)} };
function grab(rel, names){
  const f=path.join(__dirname,'..',rel);
  const src=fs.readFileSync(f,'utf8')+'\n;'+names.map(n=>`module.exports.__${n} = typeof ${n}!=='undefined'?${n}:null;`).join('');
  const m=new Module(f,null); m.filename=f;
  m.paths=Module._nodeModulePaths(path.dirname(f)).concat([__dirname+'/node_modules']);
  const fn=vm.runInThisContext(Module.wrap(src),{filename:f});
  fn.call(m.exports,m.exports,(id)=>id==='wx-server-sdk'?stub:(STUBS[id]||m.require(id)),m,f,path.dirname(f));
  return m.exports;
}
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

console.log('\n【演练十二】展示单号归一 ＋ 提货申请单编号钉死');
const A = grab('cloudfunctions/api/index.js', ['showCode','withShowCode']);
const E = grab('cloudfunctions/export/index.js', ['showCode']);

// ① 换规则前建的老单：code 是 CK，ticketNo 已是 SJTH
const old1 = { mode:'out', code:'CK20260827-001', ticketNo:'SJTH-202608-001' };
console.log('  ① 老出库单 code='+old1.code+' ticketNo='+old1.ticketNo+' → 展示', A.__showCode(old1));
ok(A.__showCode(old1)==='SJTH-202608-001', '出库单展示提货单号，不再露 CK');
ok(E.__showCode(old1)===A.__showCode(old1), 'api 和 export 两处 showCode 结论一致');

// ② 归一只改展示，不动原始数据
const wrapped = A.__withShowCode(old1);
console.log('  ② 归一后对象 code='+wrapped.code+'，原对象 code 仍是 '+old1.code);
ok(wrapped.code==='SJTH-202608-001', '返回给前端的 code 已是提货单号');
ok(old1.code==='CK20260827-001', '原始对象没被改（数据库那份原样不动）');

// ③ 入库单没有提货单号，仍显示自己的 RK 号
const rk = { mode:'in', code:'RK20260828-001', ticketNo:'SFN260819129' };
console.log('  ③ 入库单 → 展示', A.__showCode(rk));
ok(A.__showCode(rk)==='RK20260828-001', '入库单不受影响，仍是 RK 号');

// ④ 新规则下建的单，code 本来就是 SJTH
const nw = { mode:'out', code:'SJTH-202608-003', ticketNo:'SJTH-202608-003' };
ok(A.__showCode(nw)==='SJTH-202608-003', '新单展示不变');

// ⑤ 提货单号那栏是空的（库管忘填）→ 回落 code，不能显示空
const noTicket = { mode:'out', code:'CK20260827-009', ticketNo:'' };
console.log('  ⑤ 提货单号没填 → 展示', A.__showCode(noTicket));
ok(A.__showCode(noTicket)==='CK20260827-009', '没填提货单号时回落 code，不留空');

// ⑥ 提货单号写成别的格式（手填错）→ 不认，回落 code
const badT = { mode:'out', code:'CK20260827-010', ticketNo:'随手写的' };
ok(A.__showCode(badT)==='CK20260827-010', '提货单号格式不对就不认，回落 code：'+A.__showCode(badT));

// ⑦ 直发单同样按提货单号
const zf = { mode:'direct', code:'ZF20260828-001', ticketNo:'SJTH-202608-004' };
ok(A.__showCode(zf)==='SJTH-202608-004', '直发单也用提货单号');

console.log('\n  ——— 演练十二结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
