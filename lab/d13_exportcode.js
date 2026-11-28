// 2026-08-31：导出销售单加了「必须先开单」的卡口，这里的样单要标成已开单——
// 否则演练验的是卡口而不是版式。作废单 X 故意不标，它本来就该被拒。
// 演练十三：拿线上真实老单跑导出，看单子上印的编号到底是什么
const path=require('path'), fs=require('fs'), vm=require('vm'), Module=require('module');
const stub=require('wx-server-sdk'); const S=stub.__STORE;
const XLSX=require('xlsx-js-style');
const realWrite=XLSX.write; let CAP=null, CAPNAME='';
XLSX.write=function(wb,o){ CAP=wb; return realWrite.call(XLSX,wb,o); };
const STUBS={ xlsx:{}, 'adm-zip':function(){}, jszip:{}, 'iconv-lite':{decode:x=>String(x)}, 'xlsx-js-style':XLSX };
function load(rel){
  const f=path.join(__dirname,'..',rel);
  const m=new Module(f,null); m.filename=f;
  m.paths=Module._nodeModulePaths(path.dirname(f)).concat([process.env.HOME+'/lab/node_modules']);
  const fn=vm.runInThisContext(Module.wrap(fs.readFileSync(f,'utf8')),{filename:f});
  fn.call(m.exports,m.exports,(id)=>id==='wx-server-sdk'?stub:(STUBS[id]||m.require(id)),m,f,path.dirname(f));
  return m.exports;
}
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};
const cell=(ws,a)=> ws[a] ? String(ws[a].v) : '';

// 线上真实现状：code 还是老 CK 号，ticketNo 已经是 SJTH
Object.keys(S).forEach(k=>{ if(k!=='__openid') delete S[k]; });
stub.__setOpenid('o-k');
S.users=[{_id:'u3',_openid:'o-k',name:'张库管',role:'keeper',status:'active',phoneVerified:true}];
S.orders=[
  { _id:'A', mode:'out', saleSettleStatus:'settled', date:'2026-08-26', code:'CK20260827-001', ticketNo:'SJTH-202608-001',
    party:'西安五创万鑫供应链管理有限公司', projectName:'安能抽水蓄能', address:'山西省运城市垣曲县',
    grade:'HRB400E', truck:'晋M05377D', driver:'张仁贵', driverPhone:'13850000005', driverIdNo:'142729199001013917',
    saleCode:'XS20260827-001', totalWeight:36.965,
    items:[{spec:'Φ28×12000',weight:19.472,pieces:8,salePrice:3100,saleAmount:60363.2,
            truck:'晋M05377D',driver:'张仁贵',driverPhone:'13850000005',driverIdNo:'142729199001013917'},
           {spec:'Φ32×12000',weight:17.493,pieces:7,salePrice:3100,saleAmount:54228.3,
            truck:'晋M05377D',driver:'张仁贵',driverPhone:'13850000005',driverIdNo:'142729199001013917'}] },
  { _id:'B', mode:'out', saleSettleStatus:'settled', date:'2026-08-27', code:'CK20260827-002', ticketNo:'SJTH-202608-002',
    party:'西安五创万鑫供应链管理有限公司', grade:'HRB400E', truck:'晋M05377D、晋M06865D',
    saleCode:'XS20260827-002', totalWeight:73.269,
    items:[{spec:'Φ32×9000',weight:35.784,pieces:14,salePrice:3100,saleAmount:110930.4,truck:'晋M05377D',driver:'张仁贵'},
           {spec:'Φ32×12000',weight:37.485,pieces:15,salePrice:3100,saleAmount:116203.5,truck:'晋M06865D',driver:'李平安'}] },
];
const ex = load('cloudfunctions/export/index.js');

(async()=>{
console.log('\n【演练十三】老单导出时，单子上印的编号');
console.log('  库里现状：code=CK20260827-001 / ticketNo=SJTH-202608-001（换规则前建的单）');

// ① 导第一张的提货申请单
CAP=null;
let r = await ex.main({ type:'outbill', orderId:'A' });
let ws = CAP && CAP.Sheets[CAP.SheetNames[0]];
let no = cell(ws,'A2');
console.log('\n  ① 提货申请单（第一张）→ 单子上 A2 印的是：', JSON.stringify(no));
ok(no==='编号：SJTH-202608-001', '印的是提货单号，不是 CK：'+no);
ok(no.indexOf('CK')<0, '单子上不出现 CK');
console.log('     文件名：', (r&&r.fileName)||'(未回名)');
ok(!!(r&&r.fileName), '导出有返回文件名');
ok(!!(r&&r.fileName&&r.fileName.indexOf('SJTH-202608-001')>=0), '文件名带提货单号：'+(r&&r.fileName));
ok(!!(r&&r.fileName&&r.fileName.indexOf('CK')<0), '文件名里不出现 CK');

// ② 导第二张
CAP=null;
r = await ex.main({ type:'outbill', orderId:'B' });
ws = CAP && CAP.Sheets[CAP.SheetNames[0]];
no = cell(ws,'A2');
console.log('\n  ② 提货申请单（第二张）→', JSON.stringify(no));
ok(no==='编号：SJTH-202608-002', '第二张印 002：'+no);

// ③ 关键：作废一张历史单之后，重导第二张，编号绝不能变
S.orders.push({ _id:'X', mode:'out', date:'2026-08-25', code:'CK20260825-001', ticketNo:'', voided:true,
  party:'某某', items:[{spec:'Φ20×12000',weight:10,pieces:4,salePrice:3000}] });
CAP=null;
r = await ex.main({ type:'outbill', orderId:'B' });
ws = CAP && CAP.Sheets[CAP.SheetNames[0]];
const no2 = cell(ws,'A2');
console.log('\n  ③ 库里多了一张作废的历史单之后，重导第二张 →', JSON.stringify(no2));
ok(no2===no, '编号钉死没变（老逻辑会随集合前移变号）：'+no+' → '+no2);

// ④ 补录一张更早的历史单，再重导 —— 同样不能变
S.orders.push({ _id:'Y', mode:'out', saleSettleStatus:'settled', date:'2026-08-20', code:'CK20260820-001', ticketNo:'',
  party:'某某', items:[{spec:'Φ20×12000',weight:10,pieces:4,salePrice:3000}] });
CAP=null;
await ex.main({ type:'outbill', orderId:'B' });
ws = CAP && CAP.Sheets[CAP.SheetNames[0]];
const no3 = cell(ws,'A2');
console.log('  ④ 又补录一张更早的历史单，再重导 →', JSON.stringify(no3));
ok(no3===no, '还是没变：'+no3);

// ⑤ 销售单的单据编号
// 10-10 随 M2（8fcb2bf2）：库管不看钱，salebill 只给业务经理／领导／运维，这一步换运维身份导（业务经理另有按 salesOpenid 的归属闸，与本演练验的编号无关）
S.users.push({_id:'u4',_openid:'o-s',name:'运维',role:'admin',status:'active',phoneVerified:true});
stub.__setOpenid('o-s');
CAP=null;
const rs = await ex.main({ type:'salebill', orderId:'A' });
console.log('  销售单文件名：', (rs&&rs.fileName)||'(未回名)');
ok(!!(rs&&rs.fileName&&rs.fileName.indexOf('CK')<0), '销售单文件名里不出现 CK：'+(rs&&rs.fileName));
ws = CAP && CAP.Sheets[CAP.SheetNames[0]];
// 2026-08-30 销售单改成《销售结算单》正式版式：编号和对应提货单都写在抬头那一整行里，
// 不再是各占一格。断言的意图没变——单号必须用存好的 saleCode，不许现算不许乱改。
let saleNo='', pick='';
for (const k of Object.keys(ws)) {
  if (k[0]==='!') continue;
  const v=String(ws[k].v||'');
  const m=v.match(/编号：(XS[\w-]+)/);
  if (m) saleNo=m[1];
  const m2=v.match(/系统编号：([\w-]+)/);
  if (m2) pick='系统编号：'+m2[1];
}
console.log('\n  ⑤ 销售单 → 单据编号', JSON.stringify(saleNo), ' / ', JSON.stringify(pick));
ok(saleNo==='XS20260827-001', '销售单号用存好的 saleCode（历史值原样，不乱改）：'+saleNo);
ok(pick.indexOf('SJTH-202608-001')>=0, '「对应提货单」写的是提货单号，不是 CK：'+pick);
ok(pick.indexOf('CK')<0, '销售单上也不出现 CK');

console.log('\n  ——— 演练十三结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
