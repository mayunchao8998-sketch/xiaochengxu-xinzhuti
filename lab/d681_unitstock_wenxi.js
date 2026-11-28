'use strict';
const assert=require('assert'),{load,S,as}=require('./load');
const api=load('cloudfunctions/api/index.js');
async function main(){
 S.users=[{_id:'fake-wx',_openid:'fake-wx-token',role:'wenxi',status:'active',name:'fixture'}];
 for(const c of ['orders','customer_stock_jobs','unit_stock_jobs','unit_stock_bal','unit_stock_ledger','unit_stock_fixes','unit_stock_diffs','requests','reqResults'])S[c]=[];
 const id='usj_fixture',code='DW-CK-20261004-001';
 S.unit_stock_jobs=[{_id:id,code,unit:'贸易分公司',orgUnit:'贸易分公司',direction:'out',date:'2026-10-04',status:'wenxi_pending',rev:3,exported:true,exportTime:new Date(),truck:'FAKE_TRUCK',driver:'fixture',driverPhone:'',approvedRows:[{spec:'Φ16×9000',specKey:'Φ16×9000',pieces:10,weight:2,lineId:'L1'}],logs:[],wenxiBills:[]}];
 as('fake-wx-token');
 const q=await api.main({action:'qWenxiTasks'});
 assert(q.ok&&q.data.some(x=>x._id==='us_'+id),'旧闻喜任务接口必须列出寄存任务');
 const photo=k=>['cloud://fixture/fixture/wenxi/'+code+'/'+k+'.jpg'];
 const body={action:'uploadWenxiBill',_fv:2,id:'us_'+id,truck:'FAKE_TRUCK',bill:photo('bill'),stamp:photo('stamp'),head:photo('head'),tail:photo('tail'),pieces:[{spec:'Φ16×9000',pieces:5}],weights:[]};
 const empty=await api.main({...body,reqId:'fixture-wx-empty-00000000000000000',pieces:[],weights:[]});
 assert(!empty.ok&&S.unit_stock_jobs[0].rev===3,'件吨都没填的规格仍拒');
 // 0017：直条只交件，缺吨标现场未核；不换算、不入账，等库管补核。
 const missing=await api.main({...body,reqId:'fixture-wx-missing-0000000000000000'});
 assert(missing.ok,JSON.stringify(missing));
 const j0=S.unit_stock_jobs[0];
 assert(j0.actualRows[0].pieces===5&&j0.actualRows[0].weight===null,'缺吨存空，不换算');
 assert(j0.qtyPending&&j0.qtyPending.status==='open'&&j0.qtyPending.rows[0].missing==='weight','标现场未核');
 assert(S.unit_stock_ledger.length===0,'缺项不入账');
 j0.status='wenxi_pending';j0.rev=3;j0.wenxiBills=[];delete j0.actualRows;delete j0.qtyPending;delete j0.wenxiRows;
 const r=await api.main({...body,reqId:'fixture-wx-complete-0000000000000000',weights:[{spec:'Φ16×9000',weight:1.137}]});
 assert(r.ok,JSON.stringify(r));
 assert.deepStrictEqual([S.unit_stock_jobs[0].actualRows[0].pieces,S.unit_stock_jobs[0].actualRows[0].weight],[5,1.137]);
 assert(S.unit_stock_ledger.length===0&&S.orders.length===0,'现场上传不入账、不写贸易单');
 console.log('d681：通过7、失败0（旧页缺吨标现场未核、不入账；件吨全空仍拒）');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
