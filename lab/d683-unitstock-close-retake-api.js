'use strict';
// 0016 §5 清单补缺（真实 API 路由）：撤回/导出先后、关闭版本闸、关闭重放不重复释放、闭环 ledger＝book、关闭后补拍不重开通知单、请求回包带 rev。
const assert=require('assert'),{load,S,as}=require('./load');
const api=load('cloudfunctions/api/index.js');
let pass=0;const ok=(c,m)=>{assert(c,m);pass++;};
async function main(){
 const unit='贸易分公司';
 S.users=[{_id:'u-wx',_openid:'fake-wx',role:'wenxi',status:'active',name:'fixture-wx'},
  {_id:'u-kp',_openid:'fake-kp',role:'keeper',status:'active',name:'fixture-kp',orgUnit:unit},
  {_id:'u-bs',_openid:'fake-bs',role:'boss',status:'active',name:'fixture-bs',orgUnit:unit},
  {_id:'u-sl',_openid:'fake-sl',role:'sales',status:'active',name:'fixture-sl',orgUnit:unit}];
 for(const c of ['orders','customer_stock_jobs','unit_stock_jobs','unit_stock_bal','unit_stock_ledger','unit_stock_fixes','unit_stock_diffs','requests','reqResults'])S[c]=[];
 const U=require('../cloudfunctions/api/unitstock.js'),{specKey}=require('../cloudfunctions/api/speckey');
 const A={spec:'Φ16×9000',pieces:10,weight:2,lineId:'L1'};A.specKey=specKey(A.spec);
 const base=(id,code,status,rev,extra)=>({_id:id,code,unit,orgUnit:unit,direction:'out',date:'2026-10-04',status,rev,truck:'FAKE_TRUCK',driver:'fixture',driverPhone:'',rows:[A],approvedRows:[A],logs:[],createdBy:'fake-sl',createdIds:['fake-sl','u-sl'],...extra});
 const id='usj_fixture_c',code='DW-CK-20261004-011';
 S.unit_stock_jobs=[base(id,code,'wenxi_pending',3,{exported:true,exportTime:new Date(),noticeFileID:'cloud://fixture/notice-v2.xlsx',residualRows:[A],wenxiBills:[]}),
  base('usj_fixture_e','DW-CK-20261004-012','keeper_export',1,{}),
  base('usj_fixture_w','DW-CK-20261004-013','wenxi_pending',3,{exported:true,exportTime:new Date(),residualRows:[A],wenxiBills:[]})];
 // 本规格账：书面 100件/50吨，在途含 c、w 两单各 10件/2吨，keeper_export 单占用 10件/2吨
 S.unit_stock_bal=[{_id:U.balId(unit,A.specKey),unit,specKey:A.specKey,spec:A.spec,bookPieces:100,book:50,reservedPieces:10,reserved:2,inTransitPieces:20,inTransit:4,frozenPieces:0,frozen:0,ver:1,heldBy:[]}];
 const bal=()=>S.unit_stock_bal[0],job=k=>S.unit_stock_jobs.find(x=>x._id===k);
 let n=0;const rq=()=>'fixture-c-'+(++n)+'-000000000000000000';

 // 撤回与导出先后
 as('fake-sl');
 const outW=await api.main({action:'cancelUnitOut',id:'usj_fixture_w',rev:3,reqId:rq()});
 ok(!outW.ok&&job('usj_fixture_w').status==='wenxi_pending','先导出后撤回拒');
 const cancelE=await api.main({action:'cancelUnitOut',id:'usj_fixture_e',rev:1,reqId:rq()});
 ok(cancelE.ok&&job('usj_fixture_e').status==='canceled'&&bal().reservedPieces===0&&bal().reserved===0,'导出前撤回释放占用、不写流水');
 ok(S.unit_stock_ledger.length===0,'撤回不写出库流水');
 as('fake-kp');
 const expE=await api.main({action:'exportUnitOut',id:'usj_fixture_e',rev:job('usj_fixture_e').rev,reqId:rq()});
 ok(!expE.ok&&!job('usj_fixture_e').exported,'先撤回后导出拒');

 // 部分实发 4件/0.8吨 → 余 6件/1.2吨
 as('fake-wx');
 const ph=k=>['cloud://fixture/fixture/wenxi/'+code+'/'+k+'.jpg'];
 const up=await api.main({action:'uploadWenxiBill',_fv:2,id:'us_'+id,truck:'FAKE_TRUCK',reqId:rq(),bill:ph('bill'),stamp:ph('stamp'),head:ph('head'),tail:ph('tail'),pieces:[{spec:A.spec,pieces:4}],weights:[{spec:A.spec,weight:0.8}]});
 ok(up.ok,JSON.stringify(up));
 as('fake-kp');
 const cf=await api.main({action:'confirmUnitOut',id,rev:job(id).rev,reqId:rq()});
 ok(cf.ok&&job(id).status==='keeper_confirm'&&bal().bookPieces===96&&bal().book===49.2,JSON.stringify(cf));

 // 提议关闭，回包带 closeReq 与 rev
 let doc=await api.main({action:'qUnitStockDoc',id});
 ok(doc.ok&&doc.data.closeReq===null&&doc.data.retakeReq===null,'无请求时回 null');
 const ev=['cloud://fixture/fixture/unit_stock_close/'+code+'/stop.jpg'];
 const pc=await api.main({action:'proposeUnitClose',id,rev:doc.data.rev,reqId:rq(),reason:'现场停用',stopConfirmed:true,evidence:ev});
 ok(pc.ok,JSON.stringify(pc));
 doc=await api.main({action:'qUnitStockDoc',id});
 ok(doc.data.closeReq&&doc.data.closeReq.status==='proposed'&&doc.data.closeReq.rev===doc.data.rev&&doc.data.closeReq.rows[0].pieces===6,'closeReq 回包带 rev 与待关闭量');
 ok(!JSON.stringify(doc.data.closeReq).includes('fake-'),'closeReq 回包不出身份');

 // 资料版本变了，审批拒
 as('fake-bs');
 job(id).wenxiBills.push({...job(id).wenxiBills[0],ver:2});
 const stale=await api.main({action:'reviewUnitClose',id,rev:doc.data.closeReq.rev,approve:true,reqId:rq()});
 ok(!stale.ok&&job(id).closeReq.status==='proposed'&&bal().inTransitPieces===16,'确认资料版本变化，关闭拒');
 job(id).wenxiBills.pop();

 const inT=[bal().inTransitPieces,bal().inTransit],books=[bal().bookPieces,bal().book];
 const rc=await api.main({action:'reviewUnitClose',id,rev:doc.data.closeReq.rev,approve:true,reqId:rq()});
 ok(rc.ok&&job(id).status==='completed',JSON.stringify(rc));
 ok(bal().inTransitPieces===inT[0]-6&&Math.round(bal().inTransit*1000)===Math.round(inT[1]*1000)-1200,'只释放未履行在途');
 ok(bal().bookPieces===books[0]&&bal().book===books[1],'关闭前后 book 不变');
 const closeL=S.unit_stock_ledger.filter(l=>l.kind==='close');
 ok(closeL.length===1&&closeL[0].pieces===0&&closeL[0].weight===0,'close 只记零数量审计');
 const lc=S.unit_stock_ledger.length;
 const again=await api.main({action:'reviewUnitClose',id,rev:job(id).rev,approve:true,reqId:rq()});
 ok(again.ok&&bal().inTransitPieces===inT[0]-6&&S.unit_stock_ledger.length===lc,'关闭重放不重复释放');

 // 闭环：逐规格 期初 − Σ出库流水 ＝ book
 const outP=S.unit_stock_ledger.filter(l=>l.specKey===A.specKey&&l.kind==='confirm').reduce((s,l)=>s+(l.direction==='out'?l.pieces:-l.pieces),0);
 const outW2=S.unit_stock_ledger.filter(l=>l.specKey===A.specKey&&l.kind==='confirm').reduce((s,l)=>s+Math.round(l.weight*1000)*(l.direction==='out'?1:-1),0);
 ok(100-outP===bal().bookPieces&&50000-outW2===Math.round(bal().book*1000),'闭环后 ledger 逐规格等于 book');

 // 关闭后补拍：不重开通知单、不回到导出
 as('fake-kp');
 doc=await api.main({action:'qUnitStockDoc',id});
 const pr=await api.main({action:'proposeUnitRetake',id,rev:doc.data.rev,reqId:rq(),reason:'车尾不清'});
 ok(pr.ok,JSON.stringify(pr));
 doc=await api.main({action:'qUnitStockDoc',id});
 ok(doc.data.retakeReq&&doc.data.retakeReq.status==='proposed'&&doc.data.retakeReq.rev===doc.data.rev,'retakeReq 回包带 rev');
 as('fake-bs');
 const ra=await api.main({action:'reviewUnitRetake',id,rev:doc.data.retakeReq.rev,approve:true,reqId:rq()});
 ok(ra.ok,JSON.stringify(ra));
 ok(job(id).noticeFileID==='cloud://fixture/notice-v2.xlsx'&&job(id).status!=='keeper_export'&&job(id).exported===true,'补拍不重开通知单');
 ok(bal().inTransitPieces===inT[0]-6&&bal().bookPieces===books[0],'补拍批准不动账');
 console.log('d683：通过'+pass+'、失败0（撤回/导出先后、关闭版本闸与重放、闭环 ledger＝book、补拍不重开通知单、请求带 rev）');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
