const path=require('path');
process.env.NODE_PATH=[path.join(__dirname,'node_modules'),path.join(__dirname,'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const E='电商分公司';
const today=(()=>{const d=new Date(Date.now()+8*3600e3);return d.toISOString().slice(0,10);})();
const ago=n=>{const d=new Date(Date.now()+8*3600e3-n*864e5);return d.toISOString().slice(0,10);};
const U={bT:{_id:'bT',_openid:'o-b',name:'总经理',role:'boss',status:'active',phoneVerified:true,orgUnit:'公司领导',company:'演练公司'},
 sE:{_id:'sE',_openid:'o-s',name:'电商业务',role:'sales',status:'active',phoneVerified:true,orgUnit:E,company:'演练公司'},
 k:{_id:'k',_openid:'o-k',name:'库管',role:'keeper',status:'active',phoneVerified:true,company:'演练公司'},
 a:{_id:'a',_openid:'o-a',name:'运维',role:'admin',status:'active',phoneVerified:true,company:'演练公司'}};
function seed(gate){Object.keys(S).forEach(k=>{if(!/^__/.test(k))delete S[k];});S.__throwOn=null;S.__sent=[];
 S.users=Object.values(U).map(u=>Object.assign({},u));S.plans=[];S.orders=[];S.requests=[];S.oplogs=[];S.counters=[];S.prices=[];
 S.switches=gate?[{_id:'newGate',open:true}]:[];
 S.recon_exceptions=[{_id:'rx1',status:'open',dir:'out',kind:'diff',date:ago(9),ledgerW:10,systemW:9}];
 S.diff_cases=[{_id:'dc1',status:'open',bizType:'unitstock',createdAt:new Date(Date.now()-12*864e5),code:'X',spec:'Φ14'}];
 S.plans.push({_id:'pl1',schemeCode:'JH-1',status:'pending',_openid:'o-s',salesOpenid:'o-s',salesManager:'电商业务',orgUnit:E,customerName:'客户',projectName:'项目',planDate:ago(3),rows:[{spec:'Φ14×9000',weight:10,pieces:4}],totalWeight:10,createTime:new Date(Date.now()-3*864e5)});
 S.orders.push({_id:'o1',code:'CK-1',mode:'out',voided:false,date:ago(20),party:'客户',salesOpenid:'o-s',salesManager:'电商业务',orgUnit:E,items:[{spec:'Φ14×9000',weight:8,pieces:3,salePrice:3100}],totalWeight:8,settleStatus:'none',createTime:new Date(Date.now()-20*864e5)});
}
const sum=t=>t?{total:t.total,maxDays:t.maxDays,mine:(t.mine||[]).map(x=>x.go+':'+x.n+'('+x.maxDays+'d)'),others:(t.others||[]).map(x=>x.go+':'+x.n+'('+x.maxDays+'d)')}:t;
(async()=>{
 for(const gate of [false,true]) for(const [w,arg] of [['k',{}],['sE',{}],['bT',{}],['a',{}],['a',{as:'sales'}],['a',{as:'keeper'}]]){
  seed(gate);as(U[w]._openid);
  const b=await api.main({action:'qPageBoot',page:'mine',_fv:2});
  const q=await api.main(Object.assign({action:'qTodo',_fv:2},arg));
  const B=sum(b.data&&b.data.todo),Q=sum(q.data);
  const same=JSON.stringify(B)===JSON.stringify(Q);
  console.log(`newGate=${gate?'开':'关'} ${U[w].role}${arg.as?' 预览'+arg.as:''}: ${same?'一致':'不一致'}`);
  if(!same){console.log('  首屏 qPageBoot:',JSON.stringify(B));console.log('  30秒后 qTodo :',JSON.stringify(Q));}
  else console.log('  ',JSON.stringify(Q));
 }
})().catch(e=>{console.error(e);process.exit(1);});
