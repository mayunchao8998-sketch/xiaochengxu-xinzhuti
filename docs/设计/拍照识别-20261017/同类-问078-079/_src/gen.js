// 同类渲染：node gen.js <main|int> <case> → scratchpad/t78/<tag>_<case>.html。图片 gif 占位在此替换为纸面示意图
const fs=require('fs');
const tag=process.argv[2], which=process.argv[3];
const LAB=tag==='int'?'/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/wcs-int/lab':'/Users/machao/Desktop/小程序-新主体/lab';
const OUT='/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/t78'; fs.mkdirSync(OUT,{recursive:true});
const log0=console.log; console.log=()=>{};
const {pageHtml}=require(LAB+'/e5b_expand'); const {mkPage}=require(LAB+'/mpload');
console.log=log0;
const me={_openid:'o-k',name:'库管',role:'keeper',status:'active',orgUnit:'公司领导'};
(async()=>{
  let p,route;
  const mk=(r,extra)=>{route=r;p=mkPage(r+'.js',Object.assign({me,call:async()=>({}),modal(){},alert(){}},extra||{}));};
  if(which==='add'){ mk('pages/add/index'); try{p.onLoad&&p.onLoad({mode:'in'})}catch(e){} await new Promise(r=>setTimeout(r,50));
    Object.assign(p.data,{showForm:true,modKey:'',mode:'in',isSalesView:false,fromSettle:false,photos:['P1','P2']}); }
  if(which==='plan'){ mk('pages/plan/index'); try{p.onLoad&&p.onLoad({})}catch(e){} await new Promise(r=>setTimeout(r,50));
    Object.assign(p.data,{isSalesRole:true,isStaff:true,inbox:[{_id:'a1',customerName:'太原鑫源贸易',schemeCode:'A2',meta:'Φ25 × 12000　10-18',w:'24.360',payProof:['P1','P2','P3']}],imgErr:{'i0_2':true}}); }
  if(which==='pay'){ mk('pages/plan/index'); try{p.onLoad&&p.onLoad({})}catch(e){} await new Promise(r=>setTimeout(r,50));
    try{p.setMode({currentTarget:{dataset:{m:'single'}}})}catch(e){console.error('sm',e.message)} await new Promise(r=>setTimeout(r,80)); Object.assign(p.data,{isSalesRole:false,isStaff:false,inbox:[],payProofs:['P1','P2','P3'],payUploading:false,imgErr:{'p2':true}}); }
  if(which==='ihs'){ route='components/inbound-hold-sheet/index'; p={data:{show:true,lite:false,idx:0,left:2,sub:'第 1 张',rows:[{disp:'Φ25 × 12000',pieces:'208',wText:'12.480'},{disp:'Φ20 × 9000',pieces:'160',wText:'7.890'}],from:'建龙钢铁',ticketNo:'SJRK-202610-017',photos:['P1','P2','P3'],dropping:false,reason:'',busy:false,err:''}}; }
  if(which==='det'){ mk('pages/detail/index'); Object.assign(p.data,{ready:true,aiPlates:[],showMore:true,dtAll:true,error:'',o:{isSale:true,voided:false,ourLogi:true,isPickup:false,modeText:'我方物流',wbDone:false,saleSettled:false,items:[],cars:[]},
    carCars:[{truck:'晋MA8392',head:'P1',tail:'P2',unload:'',tracks:['P1','P2','P3']}],canCarMedia:true,hasTracks:true,badImg:{P3:true}}); }
  fs.writeFileSync(OUT+'/'+tag+'_'+which+'.keys.json',JSON.stringify(Object.keys(p.data)));
  fs.writeFileSync(OUT+'/'+tag+'_'+which+'.html',pageHtml(route,p.data,true));
  console.log('ok',tag,which);process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
