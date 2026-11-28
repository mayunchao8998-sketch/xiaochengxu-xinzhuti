'use strict';
// 2026-10-26 问139：盘螺不设件数（出库以闻喜库填吨数为准，10-25 用户定）——盘螺只交吨不再算现场未核，缺件只对按件规格成立；
//   原 B 盘螺缺件改为 C 按件规格（Φ12×9000）只交吨缺件，补核行 L2 盘螺件数改 L3；盘螺 bookPieces 不扣。
// 0017：闻喜旧页直条只交件、盘螺只交吨 → 现场未核；库管/运维 confirmUnitQty 补核一次后才可结转。
const assert=require('assert'),{load,S,as}=require('./load');
const api=load('cloudfunctions/api/index.js');
let pass=0;const ok=(c,m)=>{assert(c,m);pass++;};
async function main(){
 S.users=[{_id:'u-wx',_openid:'fake-wx',role:'wenxi',status:'active',name:'fixture-wx'},
  {_id:'u-kp',_openid:'fake-kp',role:'keeper',status:'active',name:'fixture-kp',orgUnit:'贸易分公司'},
  {_id:'u-ad',_openid:'fake-ad',role:'admin',status:'active',name:'fixture-ad'},
  {_id:'u-bs',_openid:'fake-bs',role:'boss',status:'active',name:'fixture-bs',orgUnit:'贸易分公司'}];
 for(const c of ['orders','customer_stock_jobs','unit_stock_jobs','unit_stock_bal','unit_stock_ledger','unit_stock_fixes','unit_stock_diffs','requests','reqResults'])S[c]=[];
 const U=require('../cloudfunctions/api/unitstock.js');
 const id='usj_fixture_q',code='DW-CK-20261004-002',unit='贸易分公司';
 const A={spec:'Φ16×9000',pieces:10,weight:2,lineId:'L1'},B={spec:'Φ8盘螺',pieces:0,weight:6,lineId:'L2'},C={spec:'Φ12×9000',pieces:5,weight:1,lineId:'L3'};
 const {specKey}=require('../cloudfunctions/api/speckey');
 for(const r of [A,B,C])r.specKey=specKey(r.spec);
 S.unit_stock_jobs=[{_id:id,code,unit,orgUnit:unit,direction:'out',date:'2026-10-04',status:'wenxi_pending',rev:3,exported:true,exportTime:new Date(),truck:'FAKE_TRUCK',driver:'fixture',driverPhone:'',approvedRows:[A,B,C],residualRows:[A,B,C],logs:[],wenxiBills:[]}];
 const bal=r=>({_id:U.balId(unit,r.specKey),unit,specKey:r.specKey,spec:r.spec,bookPieces:100,book:50,reservedPieces:0,reserved:0,inTransitPieces:r.pieces,inTransit:r.weight,frozenPieces:0,frozen:0,ver:1,heldBy:[]});
 S.unit_stock_bal=[bal(A),bal(B),bal(C)];
 const books=()=>JSON.stringify(S.unit_stock_bal.map(b=>[b.bookPieces,b.book]));const before=books();
 const job=()=>S.unit_stock_jobs[0];

 as('fake-wx');
 const q=await api.main({action:'qWenxiTasks'});const t=q.ok&&q.data.find(x=>x._id==='us_'+id);
 ok(t&&t.taskLabel==='','单位寄存任务回闻喜的 taskLabel 必须为空');
 const photo=k=>['cloud://fixture/fixture/wenxi/'+code+'/'+k+'.jpg'];
 const up=await api.main({action:'uploadWenxiBill',_fv:2,id:'us_'+id,truck:'FAKE_TRUCK',reqId:'fixture-q-up-000000000000000000',bill:photo('bill'),stamp:photo('stamp'),head:photo('head'),tail:photo('tail'),
  pieces:[{spec:A.spec,pieces:10}],weights:[{spec:B.spec,weight:6},{spec:C.spec,weight:1}]});
 ok(up.ok,JSON.stringify(up));
 ok(job().qtyPending.status==='open'&&job().qtyPending.rows.map(x=>x.missing).join()==='weight,pieces'&&job().qtyPending.rows.map(x=>x.lineId).join()==='L1,L3','直条缺吨、按件规格缺件，标现场未核；盘螺只交吨不标（问139）');
 ok(job().wenxiRows.find(x=>x.lineId==='L2').pieces===0,'盘螺件数服务端归 0，不是缺项');
 ok(S.unit_stock_ledger.length===0&&books()===before,'现场未核时 book、ledger 都不动');

 as('fake-kp');
 const doc=await api.main({action:'qUnitStockDoc',id});
 ok(doc.ok&&doc.data.state.label==='现场资料已交、待库管补核'&&doc.data.acts.includes('confirmUnitQty')&&!doc.data.acts.includes('confirmUnitOut'),'库管看到待补核、只给补核动作');
 const early=await api.main({action:'confirmUnitOut',id,rev:job().rev,reqId:'fixture-q-co0-0000000000000000'});
 ok(!early.ok&&S.unit_stock_ledger.length===0&&books()===before,'补核前不能结转');

 as('fake-wx');
 const byWx=await api.main({action:'confirmUnitQty',id,rev:job().rev,billVer:1,reqId:'fixture-q-wx-0000000000000000',rows:[{lineId:'L1',weight:2},{lineId:'L3',pieces:5}]});
 ok(!byWx.ok&&job().qtyPending.status==='open','闻喜库账号调 confirmUnitQty 被拒');

 as('fake-kp');
 const body={action:'confirmUnitQty',id,billVer:1,reqId:'fixture-q-kp-0000000000000000',rows:[{lineId:'L1',weight:2},{lineId:'L3',pieces:5}]};
 const stale=await api.main({...body,reqId:'fixture-q-st-0000000000000000',rev:job().rev-1});
 ok(!stale.ok&&job().qtyPending.status==='open','rev 变了就拒');
 const badVer=await api.main({...body,reqId:'fixture-q-bv-0000000000000000',rev:job().rev,billVer:2});
 ok(!badVer.ok&&job().qtyPending.status==='open','资料版本不对就拒');
 const touch=await api.main({...body,reqId:'fixture-q-tc-0000000000000000',rev:job().rev,rows:[{lineId:'L1',weight:2,pieces:9},{lineId:'L3',pieces:5}]});
 ok(!touch.ok&&job().qtyPending.status==='open','补核不能改闻喜交来的那一项');
 const part=await api.main({...body,reqId:'fixture-q-pt-0000000000000000',rev:job().rev,rows:[{lineId:'L1',weight:2}]});
 ok(!part.ok&&job().qtyPending.status==='open','缺一项没补就拒');
 const rev0=job().rev;
 const good=await api.main({...body,rev:rev0});
 ok(good.ok&&job().qtyPending.status==='done'&&job().rev===rev0+1,JSON.stringify(good));
 ok(JSON.stringify(job().wenxiRows.map(r=>[r.pieces,r.weight]))==='[[10,null],[0,6],[null,1]]','交料数原样留存');
 ok(JSON.stringify(job().qtyPending.confirmed.map(r=>[r.lineId,r.missing,r.value]))==='[["L1","weight",2],["L3","pieces",5]]','补核数单独存');
 ok(S.unit_stock_ledger.length===0&&books()===before,'补核本身不入账');
 const replay=await api.main({...body,rev:rev0});
 ok(replay.ok&&(replay.again===true||replay.data.replay===true)&&job().rev===rev0+1,'同一请求重放不重复');
 const again=await api.main({...body,rev:job().rev,reqId:'fixture-q-kp2-000000000000000'});
 ok(!again.ok&&job().qtyPending.confirmed[0].value===2,'补核只能一次，再改走更正');

 const fin=await api.main({action:'confirmUnitOut',id,rev:job().rev,reqId:'fixture-q-co1-0000000000000000'});
 ok(fin.ok&&job().status==='completed',JSON.stringify(fin));
 ok(S.unit_stock_ledger.length===3,'结转一次，三行各一条流水');
 const ba=S.unit_stock_bal.find(b=>b.specKey===A.specKey),bb=S.unit_stock_bal.find(b=>b.specKey===B.specKey);
 ok(ba.bookPieces===90&&ba.book===48&&bb.bookPieces===100&&bb.book===44&&S.unit_stock_bal.find(b=>b.specKey===C.specKey).bookPieces===95&&S.unit_stock_bal.find(b=>b.specKey===C.specKey).book===49,'按补齐后的件吨同事务扣账（盘螺不扣件）');
 const finAgain=await api.main({action:'confirmUnitOut',id,rev:job().rev,reqId:'fixture-q-co2-0000000000000000'});
 ok(finAgain.ok&&(finAgain.again===true||finAgain.data.replay===true)&&S.unit_stock_ledger.length===3,'结转重放不重复');

 // 已批补拍后重传又缺项：旧补核记录进 qtyHistory，新一轮重新待补核
 const pr=await api.main({action:'proposeUnitRetake',id,rev:job().rev,reqId:'fixture-q-rt-0000000000000000',reason:'车尾不清'});
 ok(pr.ok,JSON.stringify(pr));
 as('fake-bs');
 const ra=await api.main({action:'reviewUnitRetake',id,rev:job().rev,approve:true,reqId:'fixture-q-ra-0000000000000000'});
 ok(ra.ok,JSON.stringify(ra));
 as('fake-wx');
 const up2=await api.main({action:'uploadWenxiBill',_fv:2,id:'us_'+id,truck:'FAKE_TRUCK',reqId:'fixture-q-up3-00000000000000000',bill:photo('bill2'),stamp:photo('stamp2'),head:photo('head2'),tail:photo('tail2'),
  pieces:[{spec:A.spec,pieces:10}],weights:[{spec:B.spec,weight:6},{spec:C.spec,weight:1}]});
 ok(up2.ok,JSON.stringify(up2));
 ok(job().qtyHistory&&job().qtyHistory.length===1&&job().qtyHistory[0].status==='done'&&job().qtyHistory[0].billVer===1&&job().qtyHistory[0].confirmed[0].value===2,'重传前的补核记录留痕');
 ok(job().qtyPending.status==='open'&&job().qtyPending.billVer===2&&S.unit_stock_ledger.length===3,'重传后重新待补核，账不动');

 // 运维可补核（admin 走同一入口）；件吨齐全的上传不产生待补核
 as('fake-wx');
 S.unit_stock_jobs.push({...JSON.parse(JSON.stringify({...job(),_id:'usj_fixture_q2',code:'DW-CK-20261004-003'})),status:'wenxi_pending',rev:1,wenxiBills:[],actualRows:undefined,qtyPending:undefined,wenxiRows:undefined,accountedRows:undefined,confirmedRows:undefined,confirmVer:undefined,residualRows:[A,B,C]});
 const p2=k=>['cloud://fixture/fixture/wenxi/DW-CK-20261004-003/'+k+'.jpg'];
 const full=await api.main({action:'uploadWenxiBill',_fv:2,id:'us_usj_fixture_q2',truck:'FAKE_TRUCK',reqId:'fixture-q-up2-00000000000000000',bill:p2('bill'),stamp:p2('stamp'),head:p2('head'),tail:p2('tail'),
  pieces:[{spec:A.spec,pieces:10},{spec:B.spec,pieces:0},{spec:C.spec,pieces:5}],weights:[{spec:A.spec,weight:2},{spec:B.spec,weight:6},{spec:C.spec,weight:1}]});
 ok(full.ok&&S.unit_stock_jobs[1].qtyPending==null,'件吨齐全不挂待补核');
 console.log('d682：通过'+pass+'、失败0（现场未核、补核一次、rev/版本/身份闸、结转不重复、taskLabel 空串）');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
