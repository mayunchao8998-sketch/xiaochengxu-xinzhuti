// 问1116：出货单位／入库单位／出库单位 三处同源只认三家（本部、贸易＝自营、集采），海南与已撤单位不进名单；
// 提计划钉底条 ≤3 项分段、>3 项走货主半屏、不竖排；存草稿不再配放大镜；内容区底部随钉底条实高让位。反证 MUT=1..10 必红。
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'); const M=p=>path.join(ROOT,'miniprogram',p), C=p=>path.join(ROOT,'cloudfunctions',p);
const MUT=+process.env.MUT||0;
const rd=(p)=>fs.readFileSync(p,'utf8');
function rep(s,a,b){ if(!s.includes(a)){console.log('MUT 未命中',a.slice(0,50));process.exit(2);} return s.replace(a,b); }
let bad=0; const ok=(c,m)=>{ if(!c){bad++;console.log('❌',m);} else console.log('✓',m); };

// —— 1. 服务端名单 ——
let us=rd(C('api/unitstock.js')), idx=rd(C('api/index.js'));
if(MUT===1) us=rep(us,' && !Object.prototype.hasOwnProperty.call(ORG_ALIAS || {}, x)','');
if(MUT===11) us=rep(us,' && ORG_CANCELLED.indexOf(x) < 0','');
if(MUT===2) idx=rep(idx,".filter(function (u) { return OU.canonUnit(u) !== '贸易分公司'; })",'');
// 用改过的 unitstock 源码在沙箱里求 US_UNITS
const Module=require('module');
function load(src,file){ const m=new Module(file,null); m.filename=file; m.paths=Module._nodeModulePaths(path.dirname(file)); m._compile(src,file); return m.exports; }
const U=load(us,C('api/unitstock.js'));
const OU=require(C('api/orgunits.js'));
const want=['物资贸易总部','贸易分公司','集采分公司'];
ok(JSON.stringify(U.US_UNITS.slice().sort())===JSON.stringify(want.slice().sort()),'US_UNITS 恰为三家：'+U.US_UNITS.join('、'));
ok(U.US_UNITS.indexOf('山晋国际贸易（海南）有限公司')<0,'名单不含海南山晋');
ok(U.US_UNITS.every(u=>OU.ORG_CANCELLED.indexOf(u)<0),'名单不含已撤单位（含仓储物流分公司）');
// stockOwnerList：抽出函数体，用真 granted 跑
const m=idx.match(/async function stockOwnerList\(me\) \{[\s\S]*?\n\}\n/); ok(!!m,'找到 stockOwnerList');
const TB=require(C('api/twobooks.js'));
const RT=load(rd(C('api/unitstock_runtime.js')).replace("require('./unitstock')","require('"+C('api/unitstock.js').replace(/\\/g,'/')+"')"),C('api/unitstock_runtime.js'));
// 运行时 granted 用被改过的 U：重建
function grantedWith(me,p){ if(me&&me.role==='admin') return U.US_UNITS.slice(); const f=p==='submit'?'unitStockSubmitUnits':'unitStockReadUnits'; const extra=Array.isArray(me[f])?me[f]:[]; const two=TB.tradeTwo(me)&&me.role!=='sales'?[TB.HQ_UNIT]:[]; return [...new Set([me.orgUnit].concat(extra,two).filter(x=>U.US_UNITS.includes(x)))]; }
const fn=new Function('isInternal','extApi','extCtx','UNIT_RUNTIME','consignUnitOf','OU','return '+m[0].replace('async function stockOwnerList','async function'));
const sol=fn(()=>true,()=>({extGranted:async()=>[]}),()=>({}),{granted:grantedWith},()=>'',OU);
(async()=>{
  const admin=await sol({role:'admin',orgUnit:'贸易分公司'});
  const names=admin.map(x=>x.name||'自营').sort();
  ok(JSON.stringify(names)===JSON.stringify(['物资贸易总部','自营','集采分公司'].sort()),'运维出货单位＝自营＋本部＋集采：'+names.join('、'));
  const kinds=admin.filter(x=>x.kind==='internal').length; ok(kinds===2,'内部寄存项恰 2 个');
  const sales=await sol({role:'sales',orgUnit:'贸易分公司'});
  ok(sales.length===1&&sales[0].kind==='self','贸易业务经理只有自营一项（不再重复列贸易分公司）');
  const hn=await sol({role:'sales',orgUnit:'贸易分公司',unitStockSubmitUnits:['山晋国际贸易（海南）有限公司','仓储物流分公司']});
  ok(hn.every(x=>['','集采分公司','物资贸易总部'].includes(x.name)),'海南、仓储物流即使在授权里也不出现');
  // 客户端各处单位名单
  const alias=OU.ORG_ALIAS;
  for(const [p,needle] of [['pages/list/index.js','ORG_ALIAS'],['pages/list-tool/logic.js','ORG_ALIAS']]){   // 问1184-02：pages/unitstock、pages/ext/unit 已删，两项（及 MUT=3）随之退役
    let s=rd(M(p));
    ok(s.includes(needle),'客户端名单滤别名：'+p);
  }
  let st=rd(C('settle/index.js')), ex=rd(C('export/index.js'));
  if(MUT===4) st=rep(st,' && !(OU_.ORG_ALIAS && OU_.ORG_ALIAS[u])','');
  ok(st.includes('OU_.ORG_ALIAS[u]'),'settle 运维单位清单滤别名'); ok(ex.includes("require('./orgunits.js').ORG_ALIAS[x]"),'export 运维对账单位清单滤别名');
  const md5=p=>require('crypto').createHash('md5').update(fs.readFileSync(p)).digest('hex');
  const mir=['ai','api','dailyExportMail','export','settle'].map(d=>md5(C(d+'/orgunits.js'))); ok(new Set(mir).size===1&&md5(M('utils/orgunits.js'))===mir[0],'orgunits.js 各份镜像 md5 相同');
  // —— 2. 提计划页 ——
  for(const p of ['pages/plan/index.wxml','pages/add-tool/pg-plan/index.wxml']){
    let w=rd(M(p));
    if(MUT===7) w=rep(w,'存草稿','<text class="zs gi"></text>存草稿');
    if(MUT===8) w=rep(w,'style="{{padB}}"','');
    if(MUT===5) w+='<view class="dseg ownseg"></view>';
    if(MUT===6) w+='<sheet show="{{ownerSheet}}"></sheet>';
    ok(!/ownseg|ownbar/.test(w),p+' 无页内出货单位分段（问1300-12 只跟看板）');
    ok(!/ownerSheet|ownerOpen/.test(w),p+' 无货主半屏（问1300-12）');
    ok(!/class="zs gi"[^>]*><\/text>存草稿/.test(w),p+' 存草稿前没有放大镜图标');
    ok(/style="\{\{padB\}\}"/.test(w),p+' 内容区底部让位挂 padB');
  }
  let css=rd(M('pages/plan/index.wxss')); if(MUT===9) css=rep(css,'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;justify-content:center','justify-content:center');
  ok(/\.ownbar \.ownb\{[^}]*white-space:nowrap[^}]*text-overflow:ellipsis/.test(css),'分段项不换行（任何屏宽不竖排）');
  let js=rd(M('pages/plan/index.js')); if(MUT===10) js=rep(js,'}, () => this._fitBar());','});');
  ok(js.includes('}, () => this._fitBar());')&&js.includes("select('.planbar').boundingClientRect"),'钉底条实高回写 padB');
  console.log(bad?`❌ d7962 有 ${bad} 处不对`:'✅ d7962 全部通过'); process.exit(bad?1:0);
})();
