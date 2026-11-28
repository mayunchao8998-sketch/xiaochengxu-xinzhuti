// 渲染真页面现状（改前）：lab/mpload 取页面默认 data → lab/e5b_expand 展开真 wxml+wxss → lab/e5b_cdp 截图
const path=require('path'),fs=require('fs');
const LAB='/Users/machao/Desktop/小程序-新主体/lab';
const log0=console.log; console.log=()=>{};
const {pageHtml}=require(LAB+'/e5b_expand'); const {mkPage}=require(LAB+'/mpload');
console.log=log0;
const OUT='/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/real'; fs.mkdirSync(OUT,{recursive:true});
const which=process.argv[2];
const me={_openid:'o-k',name:'库管',role:'keeper',status:'active',orgUnit:'公司领导'};
(async()=>{
  let p, route;
  if(which==='add'){ p=mkPage('pages/add/index.js',{me,call:async()=>({}),modal(){},alert(){}}); route='pages/add/index';
    try{ p.onLoad&&p.onLoad({mode:'in'}); }catch(e){console.error('onLoad',e.message)} await new Promise(r=>setTimeout(r,50)); Object.assign(p.data,{showForm:true,modKey:'',mode:'in',isSalesView:false,fromSettle:false}); }
  if(which==='addf'){ p=mkPage('pages/add/index.js',{me,call:async()=>({}),modal(){},alert(){}}); route='pages/add/index';
    try{ p.onLoad&&p.onLoad({mode:'in'}); }catch(e){} await new Promise(r=>setTimeout(r,50));
    const v=process.argv[3]||'a'; // a=识别值未标记；b=人改后 12.840
    Object.assign(p.data,{showForm:true,modKey:'',mode:'in',truck:'晋MA8392',ticketNo:'SJRK-202610-017',party:'建龙钢铁',
      items:[{uid:'i1',specIndex:0,spec:'Φ25 × 12000',pieces:'208',weight:v==='b'?'12.840':'12.480',heat:'',salePrice:'',wman:false},
             {uid:'i2',specIndex:1,spec:'Φ20 × 9000',pieces:'160',weight:'7.890',heat:'',salePrice:'',wman:false}],
      totalWeight:v==='b'?'20.730':'20.370',totalPieces:368}); }
  if(which==='detail'||which==='detailtip'){ p=mkPage('pages/detail/index.js',{me,call:async()=>({}),modal(){},alert(){}}); route='pages/detail/index';
    Object.assign(p.data,{ready:true,aiPlates:[],showMore:true,dtAll:true,error:'',o:{isSale:true,wbDone:false,saleSettled:false,items:[],cars:[]},canUploadWb:true,wbOpen:true,wbCars:[{truck:'晋MA8392',files:[]}],wbNo:'SJTH-202610-031',wbFile:'',
      wbTip:which==='detailtip'?'没认出来，手工填也行':'',wbRows:[{spec:'Φ25 × 12000',disp:'Φ25 × 12000',planW:'12.500',wText:'12.480'}],wbW:'12.480'}); }
  if(which==='inv'){ route='components/invoice-sheet/index'; p={data:{show:true,canWrite:true,fileName:'',error:'',head:null,checks:null,invoices:[],rows:[],showRows:false,noSettleData:false,unsettled:0,verdict:'',applying:false,applied:null,lite:false}}; }
  if(which==='inv2'){ route='components/invoice-sheet/index'; p={data:{show:true,canWrite:true,fileName:'建龙进项发票-202610.zip',error:'',loading:false,
    head:{subject:'建龙钢铁进项发票',period:'2026-10-15',invCount:1,pdfCount:1,totalInc:'48,620.50'},
    checks:{internalOk:true,noMatch:false,batchOk:true,diffCount:0,invInc:'48,620.50',stInc:'48,620.50',dInc:0,dIncText:'0.00',lineVsMeta:'0.00'},
    invoices:[{no:'24142000000318',date:'2026-10-15',tax:'5,593.64',inc:'48,620.50',taxn:5593.64}],
    rows:[],showRows:false,noSettleData:false,unsettled:0,verdict:'ok',applying:false,applied:null,lite:false}}; }
  if(which==='cf'){ route='components/ai-confirm/index'; p={data:{show:true,title:'核对 AI 识别结果',fallback:false,checking:false,unseen:0,
    rows:[{key:'truck',label:'车牌',value:'晋MA8392',seen:true},{key:'no',label:'单据编号',value:'SJTH-202610-031',seen:true},{key:'w1',label:'Φ25 实发吨数',value:'12.480',seen:true}]}}; }
  fs.writeFileSync(OUT+'/'+which+'.json',JSON.stringify(Object.keys(p.data)));
  fs.writeFileSync(OUT+'/'+which+'.html',pageHtml(route,p.data,true));
  console.log('ok',which,p.data.mode);
})().catch(e=>{console.error(e);process.exit(1)});
