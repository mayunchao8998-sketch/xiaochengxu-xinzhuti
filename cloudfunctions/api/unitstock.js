'use strict';
// 独立数量账。只能由 api 云端注入已鉴权身份与数据库；不自行初始化 SDK。
const crypto = require('crypto');
const { specKey, isCoil } = require('./speckey');
const { ymdOk } = require('./bjday');
const { ORG_UNITS, ORG_CANCELLED, ORG_RENAMED, ORG_ALIAS, isFullUnit } = require('./orgunits');
const createContracts = require('./unitstock-contract');
const US_UNITS = ORG_UNITS.filter(x => x !== '公司领导' && x !== '建投物贸用户' && ORG_CANCELLED.indexOf(x) < 0 && !Object.prototype.hasOwnProperty.call(ORG_ALIAS || {}, x));   // 问1116-06：海南山晋是贸易分公司的别名，不单列成一家（固定 ID 表仍留着，老账按 canonUnit 归到贸易分公司）   // 问1029-01（问624）：寄存单位只认现存单位，已取消的科室（含运维代建）不再能建寄存单   // 2026-10-23 问091-1：物贸用户是客户身份，不是寄存货的内部单位
// 固定业务 ID：显示名称以后可改，ID 不重排、不由运行时数组下标生成。
const US_UNIT_BASE = {
 '物资贸易总部':'unit_001','电商分公司':'unit_002','租赁分公司':'unit_003','贸易分公司':'unit_004',
 '集采分公司':'unit_005','建材分公司':'unit_006','仓储物流分公司':'unit_007','国贸分公司':'unit_008',
 '华东分公司':'unit_009','华南分公司':'unit_010','天津分公司':'unit_011','西北分公司':'unit_012',
 '山西建投智慧物联科技有限公司':'unit_013','山晋国际贸易（海南）有限公司':'unit_014',
 '综合办公室':'unit_015','财务资产部':'unit_016','法务合规部':'unit_017','商务经营部':'unit_018',
 '资源供应部':'unit_019','资金管理部':'unit_020','审计风控部':'unit_021','技术研发中心':'unit_022',
 '集采中心合规管理科':'unit_023','集采中心招标服务科':'unit_024','集采中心综合业务科':'unit_025','集采中心资源管理科':'unit_026'
};
// 2026-10-16 Z03 方案甲：单位改名后新名沿用旧名的固定 ID（bal 的 _id、流水 id 都由 ID 算出，名字换了 ID 不能变，否则账全找不到）。ORG_RENAMED 为空时与原表逐项相同
const US_UNIT_DICT = (function () {
  const d = Object.assign({}, US_UNIT_BASE), r = ORG_RENAMED || {};
  for (let i = 0; i < 20; i++) { let moved = false; for (const k of Object.keys(r)) if (d[k] && !d[r[k]]) { d[r[k]] = d[k]; moved = true; } if (!moved) break; }
  return Object.freeze(d);
})();
function unitToken(unit) { return US_UNIT_DICT[unit] || unit; }
const COL = Object.freeze({jobs:'unit_stock_jobs', ledger:'unit_stock_ledger', bal:'unit_stock_bal', fixes:'unit_stock_fixes', diffs:'unit_stock_diffs'});
const US_TRUCK_MAX_T = 40, US_TRUCK_MAX_P = 5000, US_BOOK_MAX_T = 10000, US_BOOK_MAX_P = 100000, US_MAX_ROWS = 50;
const CONFLICT = '这笔业务刚被处理过，请刷新', NOPE = '无权限或不存在';
// 0017：闻喜旧页直条只交件、盘螺只交吨；缺的一项为现场未核，库管/运维补核一次后才可结转。
const QTY_KEYS = ['status','billVer','rows','reqId','confirmed','by','byIds','byName','at'];
const ROW = ['spec','specKey','pieces','weight','lineId'];
const FIELDS = {
 jobs:['_id','code','unit','orgUnit','direction','date','status','rev','reqId','truck','driver','driverPhone','billNo','rows','approvedRows','actualRows','exported','exportTime','qrScene','wenxiBills','createdBy','createdName','createdAt','checkBy','checkName','checkAt','reviewBy','reviewName','reviewAt','reviewNote','exportBy','exportName','noticeFileID','confirmBy','confirmName','confirmAt','confirmVer','logs'],
 bal:['_id','unit','specKey','spec','bookPieces','book','reservedPieces','reserved','inTransitPieces','inTransit','frozenPieces','frozen','ver','heldBy'],
 ledger:['_id','kind','unit','specKey','spec','direction','pieces','weight','jobId','lineId','code','truck','fixId','refId','balVer','reason','by','byName','at'],
 fixes:['_id','type','refId','unit','specKey','spec','baseVer','before','after','status','reason','proposedBy','proposedName','proposedAt','reviewBy','reviewName','reviewAt','reviewNote','rev','revokedBy'],
 diffs:['_id','kind','unit','specKey','srcId','status','holds','frozen','note','by','byName','at','resolveBy','resolveName','resolveAt','result']
};
FIELDS.jobs.push('unitId','createdIds','checkIds','confirmIds','residualRows','accountedRows','confirmedRows','closedRows','closeReq','retakeReq','pendingRefix','byIds','needsReviewer','actingFor','qtyPending','wenxiRows','qtyHistory');
FIELDS.fixes.push('unitId','proposedIds','jobId','billVer','baseJobRev','beforeRows','afterRows','confirmIds','expectedReviewers','needsReviewer','actingFor');
FIELDS.ledger.push('unitId','proof','actingFor');
FIELDS.bal.push('unitId');
FIELDS.diffs.push('unitId','logs','proposedIds','rev','resolveRole');
for (const keys of Object.values(FIELDS)) keys.push('reqId','lastReqId','reqTrail','doneReqs','doneReqId');
class UnitStockError extends Error {}
function fail(s) { throw new UnitStockError(s); }
function hash(s) {const p=s.indexOf('|'),name=s.slice(0,p);if(p>=0&&US_UNIT_DICT[name])s=US_UNIT_DICT[name]+s.slice(p);return crypto.createHash('sha1').update(s).digest('hex').slice(0,24); }
function balId(unit,key) { return 'usb_'+hash(unitToken(unit)+'|'+key); }
function pick(o,keys) { const result=Object.create(null); for(const k of keys) if(Object.prototype.hasOwnProperty.call(o,k)) result[k]=o[k]; return {...result}; }
function clean(o,seen=new Set()) {
 if(!o||typeof o!=='object') return;
 if(seen.has(o)) fail('参数不对'); seen.add(o);
 if(!Array.isArray(o)&&Object.getPrototypeOf(o)!==Object.prototype&&Object.getPrototypeOf(o)!==null) fail('参数不对');
 for(const k of Object.keys(o)){if(['__proto__','constructor','prototype'].includes(k)) fail('参数不对'); clean(o[k],seen);} seen.delete(o);
}
// 10-10 U路：车号必填并归一（去空白、转大写），提交与重提共用
function truckOf(x) {const t=text(x,16).replace(/\s+/g,'').toUpperCase();if(!t)fail('请填车号');return t;}
function text(x,max=200,min=0) {if(x===undefined) x='';if(typeof x!=='string') fail('参数不对');if(x.length>max) fail('内容太长');if(x.trim().length<min) fail('原因至少两个字');return x;}
function num(x,max,integer) {
 if(typeof x!=='number'&&(typeof x!=='string'||!/^\d+(\.\d+)?$/.test(x.trim()))) fail('数量不对，请检查');
 const n=Number(x);if(!Number.isFinite(n)||n<0||(integer&&!Number.isInteger(n))) fail('数量不对，请检查');
 const r=integer?n:Math.round(n*1000)/1000;if(r>max) fail('数量不对，请检查');return r;
}
function amount(o) {if(!o||typeof o!=='object') fail('数量不对，请检查');return {pieces:num(o.pieces,US_BOOK_MAX_P,true),weight:num(o.weight,US_BOOK_MAX_T,false)};}
function aggregate(rows) {const m=new Map();for(const r of rows){let a=m.get(r.specKey);if(!a){a={spec:r.spec,specKey:r.specKey,pieces:0,milli:0};m.set(r.specKey,a);}a.pieces+=r.pieces;a.milli+=Math.round(r.weight*1000);}return m;}
function rowsOf(input,actual=false,allowNull=false) {
 if(!Array.isArray(input)||!input.length) fail('数量不对，请检查');if(input.length>US_MAX_ROWS) fail('行数太多');
 const rows=input.map((r,i)=>{if(!r||typeof r!=='object') fail('数量不对，请检查');const spec=text(r.spec,64);const key=specKey(spec);if(!key) fail('规格不对');const pieces=isCoil(spec)?0:(allowNull&&r.pieces===null?null:num(r.pieces,actual?US_BOOK_MAX_P:US_TRUCK_MAX_P,true)),weight=allowNull&&r.weight===null?null:num(r.weight,US_BOOK_MAX_T,false);if(pieces===null&&weight===null) fail('数量不对，请检查');if(!actual&&!pieces&&!weight) fail('数量不对，请检查');return {spec,specKey:key,pieces,weight,lineId:'L'+(i+1)};});
 const groups=aggregate(rows);if(actual){for(const a of groups.values())if(a.pieces>US_BOOK_MAX_P||a.milli>US_BOOK_MAX_T*1000)fail('数量不对，请检查');}
 else if([...groups.values()].reduce((s,a)=>s+a.milli,0)>US_TRUCK_MAX_T*1000) fail('数量不对，请检查');return rows;
}
const rowsOfActual=(x)=>rowsOf(x,true);   // 10-10 U路：确认入库实点口径
function newBal(unit,a) {const b={_id:balId(unit,a.specKey),unit,specKey:a.specKey,spec:a.spec,bookPieces:0,book:0,reservedPieces:0,reserved:0,inTransitPieces:0,inTransit:0,frozenPieces:0,frozen:0,ver:0,heldBy:[]};Object.defineProperty(b,'__new',{value:true});return b;}
function available(b) {if(b.heldBy.length)return {availablePieces:0,available:0};return {availablePieces:Math.max(0,b.bookPieces-b.reservedPieces-b.inTransitPieces-b.frozenPieces),available:Math.max(0,(Math.round(b.book*1000)-Math.round(b.reserved*1000)-Math.round(b.inTransit*1000)-Math.round(b.frozen*1000))/1000)};}
function move(b,bucket,p,milli) {b[bucket+'Pieces']+=p;b[bucket]=(Math.round(b[bucket]*1000)+milli)/1000;}
// 纯DTO整形；调用者必须先按账号过滤任务。键与旧custWxTaskOf一致，仅加已批准的两个标识键。
function unitWxTaskOf(j) {
 if(!j||j.direction!=='out'||j.exported!==true||!US_UNITS.includes(j.unit))return null;
 const b=(j.wenxiBills||[]).slice(-1)[0];
 const r=j.retakeReq;
 const window=!!r&&r.status==='approved'&&!r.uploadedVersion&&r.expectedVersion===(j.wenxiBills||[]).length+1;
 const stopped=!!j.closeReq&&j.closeReq.status==='approved'&&!window;
 const photos=k=>window?[]:!b?[]:Array.isArray(b[k])?b[k].filter(x=>typeof x==='string'):typeof b[k]==='string'?[b[k]]:[];
 return {_id:'us_'+j._id,sourceType:'unit_stock',code:j.code,party:j.unit,taskLabel:'',
  tagText:'单位寄存货',tagSub:j.unit,shipUnit:j.unit,date:j.date,exportTime:j.exportTime,
  wxStatus:window?'pending':j.status==='completed'?'done':j.status==='keeper_confirm'?'kconfirm':'pending',
  locked:j.status==='completed'&&!window,stopped,lockText:stopped?'本车已停用，等库管新通知单':'',
  trucks:[{truck:j.truck,driver:j.driver||'',driverPhone:j.driverPhone||'',
   rows:(j.approvedRows||j.rows||[]).map(x=>({...pick(x,['spec','pieces','weight','lineId']),driver:j.driver||'',driverPhone:j.driverPhone||''})),
   done:!!b&&!window,mismatch:false,bill:photos('bill'),stamp:photos('stamp'),head:photos('head'),tail:photos('tail'),
   by:b?(b.byRole==='wenxi'?b.by||'':'运维'):'',at:b?b.at:null,
   retake:window?{status:'agreed',reason:'',note:'',at:r.reviewAt}:null}]};
}
function createService(d) {
 const required=['isActive','idsOf','authorizedUnits','canReviewUnit','isTop','normDrvPhone','badDrvPhone','wxFilesOk','now','bjDay','nextCode','maskText','maskPhone','canFullPii'];
 if(!d||!d.db||typeof d.db.runTransaction!=='function') fail('UNITSTOCK_DEPENDENCY: db');
 for(const k of required)if(typeof d[k]!=='function')fail('UNITSTOCK_DEPENDENCY: '+k);
 const sleep=d.sleep||(ms=>new Promise(r=>setTimeout(r,ms)));
 const validUnit=u=>typeof u==='string'&&US_UNITS.includes(u);
 // 2026-10-31 问348 审核裁：集采、本部库管只读写本单位寄存；运维全单位（问353）
 function unitOk(me,u,purpose='read') {if(!validUnit(u))return false;if(me.role==='admin')return true;if(me.role==='keeper'){const cu=(me.orgUnit==='集采分公司'||me.orgUnit==='物资贸易总部')?me.orgUnit:'';if(me.orgUnit==='贸易分公司'&&u==='集采分公司'&&!((me.unitStockSubmitUnits||[]).indexOf(u)>=0||(purpose!=='submit'&&(me.unitStockReadUnits||[]).indexOf(u)>=0)))return false;/* 问1004-55：贸易库管不读集采账，同 keeperBookDenied */return !cu||cu===u;}if(me.role==='boss')return me.orgUnit==='公司领导'||me.bookAll===true||me.orgUnit===u||require('./twobooks.js').hqOk(me,u);/* 问1025：贸易领导对本部放回（贸易两账：自营＋本部），集采仍拒 *//* 2026-11-12 问1004 W2-D3：跨单位只给公司领导单位和 bookAll 名单，贸易分公司领导、空单位老领导只看本单位那本（isFullUnit 不再放行） */if(me.role==='sales')return validUnit(me.orgUnit)&&d.authorizedUnits(me,purpose).includes(u);return false;}
 const own=(me,id)=>d.idsOf(me).includes(id);
 async function getReviewers(unit,topOnly=false) {if(typeof d.reviewersForUnit!=='function')return [];const ids=await d.reviewersForUnit(unit,{topOnly});if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'||!x))fail('UNITSTOCK_DEPENDENCY_RESULT: reviewersForUnit');return [...new Set(ids)];}
 function distinct(me,id) {if(me.role==='admin')return;if((Array.isArray(id)?id:[id]).some(x=>own(me,x)))fail('不能审批自己提的单');}   // 问349：运维全功能，不挡自审（留痕在 reviewRole／actingFor）
 function role(me,roles) {if(!roles.includes(me.role))fail(NOPE);}
 function idCheck(e,key) {for(const k of ['id','jobId','fixId','refId','diffId'])if(e[k]!==undefined&&k!==key&&e[k]!==e[key])fail('编号不对');if(typeof e[key]!=='string'||!e[key])fail('编号不对');return e[key];}
 async function read(tx,col,id) {try{const r=await tx.collection(COL[col]).doc(id).get();return Array.isArray(r.data)?r.data[0]||null:r.data||null;}catch(err){const absent=d.docAbsentErr||((e)=>/document.*(not exist|does not exist)|文档不存在/i.test(String((e&&(e.errMsg||e.message))||e||'')));if(absent(err)===true)return null;throw err;}}
 async function write(tx,col,obj,append=false) {
  const o=pick(obj,FIELDS[col]);o.unitId=US_UNIT_DICT[o.unit];if(col==='jobs'){for(const key of ['rows','approvedRows','actualRows','residualRows','accountedRows','confirmedRows','closedRows','wenxiRows'])if(o[key])o[key]=o[key].map(x=>pick(x,ROW));if(o.logs)o.logs=o.logs.map(x=>pick(x,['at','by','byName','from','to','note']));if(o.wenxiBills)o.wenxiBills=o.wenxiBills.map(x=>pick(x,['bill','stamp','head','tail','at','ver','by','byOpenid','byRole']));}
  if(col==='fixes'){o.before=pick(o.before,['pieces','weight']);o.after=pick(o.after,['pieces','weight']);for(const key of ['beforeRows','afterRows'])if(o[key])o[key]=o[key].map(x=>pick(x,ROW));}
  if(col==='jobs'&&o.qtyPending){o.qtyPending=pick(o.qtyPending,QTY_KEYS);o.qtyPending.rows=(o.qtyPending.rows||[]).map(x=>pick(x,['lineId','spec','specKey','missing','pieces','weight']));o.qtyPending.confirmed=(o.qtyPending.confirmed||[]).map(x=>pick(x,['lineId','missing','value']));}
  if(col==='jobs'&&o.qtyHistory)o.qtyHistory=o.qtyHistory.slice(-10).map(h=>({...pick(h,QTY_KEYS),rows:(h.rows||[]).map(x=>pick(x,['lineId','spec','specKey','missing','pieces','weight'])),confirmed:(h.confirmed||[]).map(x=>pick(x,['lineId','missing','value']))}));
  if(col==='jobs')for(const key of ['closeReq','retakeReq'])if(o[key]){o[key]=pick(o[key],contract.requestKeys);if(o[key].rows)o[key].rows=o[key].rows.map(x=>pick(x,ROW));}
  if(append||col==='bal'&&obj.__new){await tx.collection(COL[col]).add({data:o});}else await tx.collection(COL[col]).doc(o._id).set({data:pick(o,FIELDS[col].filter(k=>k!=='_id').concat('unitId'))});
 }
 async function transaction(fn) {for(let i=0;;i++){try{return await d.db.runTransaction(fn);}catch(e){if(e instanceof UnitStockError)throw e;if(!e||Number(e.errCode!==undefined?e.errCode:e.code)!==-502001)throw e;if(i>=3)fail(CONFLICT);await sleep([100,200,400][i]);}}}
 // 2026-11-02 问452：物采按本单位收窄——集采、本部物采只看本单位；其他物采不见集采、本部的单（授权读的除外），其余单位照旧（同 api purchaseOwnerOk 只拦集采、本部货主的口径）；库管、运维照旧
 function scopeJob(me,j,purpose) {if(!j)fail(NOPE);if(me.role==='purchase'){if(j.direction!=='in'||!validUnit(j.unit))fail(NOPE);const pu=(me.orgUnit==='集采分公司'||me.orgUnit==='物资贸易总部')?me.orgUnit:'';if(pu?pu!==j.unit:(j.unit==='集采分公司'||j.unit==='物资贸易总部')&&!d.authorizedUnits(me,'read').includes(j.unit))fail(NOPE);}else if(!unitOk(me,j.unit,purpose)||me.role==='sales'&&!own(me,j.createdBy))fail(NOPE);}
 function revision(j,e,states) {if(!states.includes(j.status)||e.rev!==j.rev)fail(CONFLICT);}
 function transition(j,me,status,note='') {const from=j.status;j.status=status;j.rev++;j.logs.push({at:d.now(),by:'*',byName:me.name||'',from,to:status,note});}
 async function balances(tx,unit,groups) {const result=new Map();for(const [key,a]of groups){const b=await read(tx,'bal',balId(unit,key));result.set(key,b||newBal(unit,a));}return result;}
 async function diff(tx,b,src,kind,holds,me) {
  const id='usd_'+hash(src+'|'+kind+'|'+b.specKey);if(!await read(tx,'diffs',id))await write(tx,'diffs',{_id:id,kind,unit:b.unit,specKey:b.specKey,srcId:src,status:'open',rev:0,holds,frozen:{pieces:0,weight:0},note:'',by:me._openid,byName:me.name||'',at:d.now()},true);
  if(holds&&!b.heldBy.includes(id))b.heldBy.push(id);
 }
 async function saveBalance(tx,b,src,me) {b.ver++;const a=available(b);if(b.bookPieces-b.reservedPieces-b.inTransitPieces-b.frozenPieces<0||Math.round(b.book*1000)-Math.round(b.reserved*1000)-Math.round(b.inTransit*1000)-Math.round(b.frozen*1000)<0)await diff(tx,b,src,'账面低于占用',true,me);await write(tx,'bal',b);}
 async function ledger(tx,base,p,milli,ver) {if(!p&&!milli&&base.kind!=='confirm')return;await write(tx,'ledger',{...base,pieces:Math.abs(p),weight:Math.abs(milli)/1000,balVer:ver},true);}
 function scrub(s) {return d.maskText(String(s||'').replace(/(?:单价|金额|¥)\s*\d+(?:\.\d+)?(?:\s*[元万])?|\d+(?:\.\d+)?\s*[元万]/g,'*'));}
 function fixDto(f) {const o=pick(f,['_id','type','unit','spec','status','proposedName','proposedAt','reviewName','reviewAt']);o.rev=Number.isInteger(f.rev)?f.rev:0;o.before=pick(f.before||{},['pieces','weight']);o.after=pick(f.after||{},['pieces','weight']);o.reason=scrub(f.reason);o.reviewNote=scrub(f.reviewNote);return o;}
 // 10-10 U路：更正逐条动作只认服务端——审批（公司领导在应审名单内、运维，均不得审自己提的）、撤销（库管／运维对已生效且未撤的更正）
 function fixActsOf(me,f) {const out=[];if(!unitOk(me,f.unit))return out;const mine=(f.proposedIds||[f.proposedBy]).some(x=>own(me,x));if(f.status==='proposed'&&!mine&&(me.role==='admin'||me.role==='boss'&&d.isTop(me)===true&&(f.expectedReviewers||[]).some(x=>own(me,x))))out.push('reviewUnitFix');if(f.status==='approved'&&f.type==='fix'&&!f.revokedBy&&['keeper','admin'].includes(me.role))out.push('revokeUnitFix');return out;}
 const FIX_ST={proposed:'待审批',rejected:'已拒绝',approved:''};
 function fixView(me,f) {const eff=f.status==='approved',ba={before:pick(f.before||{},['pieces','weight']),after:pick(f.after||{},['pieces','weight'])};return {_id:f._id,kind:f.type,spec:f.spec||'',byName:f.proposedName||'',at:f.proposedAt,reason:scrub(f.reason),status:f.status,stText:FIX_ST[f.status]===undefined?'状态未知':FIX_ST[f.status],effective:eff,before:eff?ba.before:null,after:eff?ba.after:null,proposal:eff?null:ba,revokedBy:f.revokedBy?'1':'',refId:f.type==='revoke'?f.refId:'',reviewName:f.reviewName||'',reviewAt:f.reviewAt||null,reviewNote:scrub(f.reviewNote),rev:Number.isInteger(f.rev)?f.rev:0,acts:fixActsOf(me,f),unit:f.unit||'',needsReviewer:f.needsReviewer===true};}
 function stateOf(j) {const states={purchase_check:['pending_approval','待采购核对','purchase','库管确认入库'],returned:['rejected','已退回','sales','改了重提'],pending_approval:['pending_approval','待审批','boss','库管导出通知单'],rejected:['rejected','已驳回','sales','改了重提后重新审批'],keeper_export:['keeper_export','待库管导出','keeper','闻喜库现场核实'],wenxi_pending:['wenxi_pending','待现场核实','wenxi','库管确认'],keeper_confirm:['keeper_confirm','待库管确认','keeper','入账即完成'],completed:['completed','已完成','',''],canceled:['canceled','已取消','','']};const s=states[j.status]||['unknown','状态未知','admin','找运维'];return {code:s[0],label:s[1],role:s[2],next:s[3],done:['completed','canceled'].includes(j.status)};}
 function actsOf(me,j) {const out=[],admin=me.role==='admin',mine=own(me,j.createdBy);if(j.direction==='in'){if(j.status==='purchase_check'&&(admin||me.role==='purchase')&&!mine)out.push('checkUnitIn','returnUnitIn');if(j.status==='keeper_confirm'&&(admin||me.role==='keeper')){out.push('returnUnitIn');if(!mine&&!own(me,j.checkBy))out.push('confirmUnitIn');}if(['purchase_check','returned'].includes(j.status)&&(admin||me.role==='sales'&&mine))out.push('cancelUnitIn');if(j.status==='returned'&&(admin||me.role==='sales'&&mine))out.push('resubmitUnitIn');}else{if(j.status==='pending_approval'&&(admin||me.role==='boss'&&d.canReviewUnit(me,j.unit))&&!mine)out.push('reviewUnitOut');if(['pending_approval','keeper_export'].includes(j.status)&&(admin||me.role==='sales'&&mine))out.push('cancelUnitOut');if(j.status==='rejected'&&(admin||me.role==='sales'&&mine))out.push('resubmitUnitOut');if(j.status==='keeper_export'&&(admin||me.role==='keeper'))out.push('exportUnitOut');if(j.status==='keeper_confirm'&&(admin||me.role==='keeper'))out.push('confirmUnitOut');}return out;}
 // 差异处理的门：处理函数与 qUnitStockDiffs 逐条 acts 共用（rev 由处理函数另比；抛 UnitStockError＝被拒）
 function diffGate(action,me,f) {
  role(me,action==='resolveUnitDiff'?['keeper','admin']:['boss','admin']);
  if(!f||!unitOk(me,f.unit)||me.role==='boss'&&d.isTop(me)!==true)fail(NOPE);
  if(!['实发与批准不一致','实点与申请不一致','实发超单车量','账面低于占用','现场异常'].includes(f.kind)||!f.frozen||f.frozen.pieces!==0||f.frozen.weight!==0)fail('UNITSTOCK_DIFF_CONTRACT_REQUIRED');
  if(action==='resolveUnitDiff'){if(f.status!=='open')fail(CONFLICT);}
  else{if(f.status!=='review')fail(CONFLICT);distinct(me,f.proposedIds||f.resolveBy);distinct(me,f.by);}
 }
 function diffActs(me,f) {return ['resolveUnitDiff','reviewUnitDiff'].filter(a=>{try{diffGate(a,me,f);return true;}catch(err){return false;}});}
 // 游标只取「已放行的最后一行」的 _id，不取过滤前整批的最后一条（那会把别单位的 _id 带给调用人）；整批都被滤掉时继续往后读，直到凑够一页或读完
 async function page(col,e,predicate,dto) {
  if(!d.db.command||typeof d.db.command.gt!=='function')fail('UNITSTOCK_DEPENDENCY: db.command.gt');const limit=e.limit===undefined?100:e.limit;if(!Number.isInteger(limit)||limit<1||limit>100)fail('分页上限100');let from=e.cursor===undefined?'':text(e.cursor,128);const rows=[];
  for(let n=0;n<100;n++){
   const res=await d.db.collection(COL[col]).where({_id:d.db.command.gt(from)}).orderBy('_id','asc').limit(limit+1).get();if(!res||!Array.isArray(res.data))fail('列表读取失败');if(res.data.length>limit+1)fail('列表上限失效');let last=from;for(const x of res.data){if(typeof x._id!=='string'||x._id<=last)fail('游标顺序不对');last=x._id;}
   const more=res.data.length>limit,batch=res.data.slice(0,limit);
   for(let i=0;i<batch.length;i++){if(!predicate(batch[i]))continue;rows.push(await dto(batch[i]));if(rows.length===limit)return {rows,nextCursor:(i<batch.length-1||more)?batch[i]._id:''};}
   if(!more)return {rows,nextCursor:''};from=batch[batch.length-1]._id;
  }
  fail('记录超过读取上限，请缩小范围');
 }
 async function full(col,predicate,dto) {let cursor='',result=[];for(let n=0;n<100;n++){const p=await page(col,{cursor,limit:100},predicate,dto);result.push(...p.rows);if(!p.nextCursor)return result;cursor=p.nextCursor;}fail('记录超过读取上限，请缩小范围');}
 // 卡片与详情共用：状态、待谁 tag、节点进度（纯函数，不读库、不带 acts／fixes）
 // 日期 待办编号：2026-10-04 起，每次改动在此行后追加「日期 待办编号」，便于对账
 // 2026-10-04 20号-②acts
 function progressOf(j) {
  const state=stateOf(j);
  const tag={purchase_check:'待采购',returned:'待业务经理',pending_approval:'待领导',rejected:'待业务经理',keeper_export:'待库管',wenxi_pending:'待闻喜库',keeper_confirm:'待库管'}[j.status]||'';
  const names=j.direction==='in'?['业务经理','采购','库管']:['业务经理','领导','库管','闻喜库'];
  const index=j.direction==='in'?{purchase_check:1,keeper_confirm:2,completed:3}[j.status]:{pending_approval:1,keeper_export:2,wenxi_pending:3,keeper_confirm:3,completed:4}[j.status];
  const nodes=names.map((name,i)=>({name,done:index===undefined?false:i<index,cur:i===index}));
  return {state:qtyOpen(j)?{...state,code:'qty_pending',label:'现场资料已交、待库管补核',next:'库管补核数量'}:state,tag,nodes};
 }
 // 10-10 U路：运维代审候选（只回 id＋姓名）；更正逐条按 reviewUnitFix 重验用的 getReviewers(unit,true)
 async function namesFor(ids) {let names={};try{names=typeof d.reviewerNames==='function'?(await d.reviewerNames(ids))||{}:{};}catch(err){names={};}return ids.map(id=>({id,name:names[id]||''}));}
 async function fixFor(me,views,raw) {for(let i=0;i<views.length;i++)if(raw[i].status==='proposed'){views[i].waitFor=(await namesFor(Array.isArray(raw[i].expectedReviewers)?raw[i].expectedReviewers:[])).map(x=>x.name).filter(Boolean);}if(me.role!=='admin')return views;for(let i=0;i<views.length;i++)if(views[i].acts.includes('reviewUnitFix')){let cur=[];try{cur=await getReviewers(raw[i].unit,true);}catch(err){cur=[];}if(cur.length)views[i].actFor=await namesFor(cur);}return views;}
 async function enrich(me,j) {
  const o=jobDto(me,j);
  Object.assign(o,progressOf(j));
  o.acts=actsOf(me,j);
  let current=[];if(['boss','admin'].includes(me.role)&&['closeReq','retakeReq'].some(k=>j[k]&&j[k].status==='proposed')){try{current=await contract.reviewers(j.unit);}catch(err){current=[];}}
  o.acts.push(...contract.reqActs(me,j,current));
  // 2026-10-09 20号 actingFor：只给运维、只在能审时下发候选原应审批人（与 reviewerGate 同一份 current），提交时服务端仍按 current 重验
  if(me.role==='admin'&&current.length&&o.acts.some(a=>a==='reviewUnitClose'||a==='reviewUnitRetake')){let names={};try{names=typeof d.reviewerNames==='function'?(await d.reviewerNames(current))||{}:{};}catch(err){names={};}o.actFor=current.map(id=>({id,name:names[id]||''}));}
  // 10-10 U路：运维代审出库同上，候选＝reviewUnitOut 服务端重验用的同一份 getReviewers(j.unit)
  if(me.role==='admin'&&!o.actFor&&o.acts.includes('reviewUnitOut')){let cur=[];try{cur=await getReviewers(j.unit);}catch(err){cur=[];}if(cur.length)o.actFor=await namesFor(cur);}
  if(qtyOpen(j)){o.acts=o.acts.filter(x=>x!=='confirmUnitOut');if(j.status==='keeper_confirm'&&['admin','keeper'].includes(me.role))o.acts.push('confirmUnitQty');}
  const refs=new Set((j.confirmedRows||j.actualRows||[]).map(r=>'uc_'+j._id+'_'+r.lineId));
  // 10-10 U路：更正流水只把 approved 计入生效前后数（effective）；提议中／已拒绝单列状态、前后数放 proposal，不混进生效数。撤销更正（revoke）随被撤那条一起带上
  const all=refs.size?await full('fixes',f=>unitOk(me,f.unit),f=>f):[];const hit=all.filter(f=>refs.has(f.refId)),ids=new Set(hit.map(f=>f._id));
  const fx=hit.concat(all.filter(f=>f.type==='revoke'&&ids.has(f.refId)));o.fixes=await fixFor(me,fx.map(f=>fixView(me,f)),fx);
  o.fixRefs=['keeper','admin'].includes(me.role)&&j.confirmAt?(j.confirmedRows||j.actualRows||[]).map(r=>({refId:'uc_'+j._id+'_'+r.lineId,spec:r.spec,lineId:r.lineId})):[];
  o.fixActs=o.fixRefs.length?['proposeUnitFix']:[];
  return o;
 }
 function qtyOpen(j) {return !!j.qtyPending&&j.qtyPending.status==='open';}
 const contract=createContracts({d,fail,text,read,write,pick,scopeJob,role,idCheck,revision,transition,distinct,own,aggregate,balances,move,saveBalance,hash,ROW,rowsOf,ledger,CONFLICT});
 // 10-04 20号差异处理「差 0.360 吨」：账面＝确认时比对用的申请／批准量（入：rows；出：approvedRows），实发＝确认入账的实际量（accountedRows||actualRows），差＝账面−实发；只读，与 confirmUnit 生成差异同源，不改口径
function diffNums(j,key){const act=j&&(j.accountedRows||j.actualRows);if(!j||!act||!act.length)return {book:null,actual:null,delta:null};const y=aggregate((j.direction==='in'?j.rows:j.approvedRows)||[]).get(key)||{pieces:0,milli:0},x=aggregate(act).get(key)||{pieces:0,milli:0};const w=(n)=>n/1000;return {book:{pieces:y.pieces,weight:w(y.milli)},actual:{pieces:x.pieces,weight:w(x.milli)},delta:{pieces:y.pieces-x.pieces,weight:w(y.milli-x.milli)}};}
// 10-04 20号进度行「已复核／已退回」写复核人：取最近一条从 review 出来的日志，只给岗位、人名、时间、去向，不给 by
function lastReview(f){const l=(f.logs||[]).filter(x=>x&&x.from==='review').pop();return l?{to:l.to,byName:l.byName||'',byRole:l.byRole||'',at:l.at||'',note:scrub(l.note)}:null;}
function jobDto(me,j) {const o=pick(j,['_id','code','direction','unit','date','status','truck','driver','createdName','createdAt','checkName','checkAt','reviewName','reviewAt','exportName','exportTime','confirmName','confirmAt']);o.typeText=j.direction==='in'?'寄存入库单':'寄存出库单';o.driverPhone=d.canFullPii(me,own(me,j.createdBy))?j.driverPhone:d.maskPhone(j.driverPhone);for(const k of ['billNo','reviewNote'])o[k]=scrub(j[k]);for(const k of ['rows','actualRows'])o[k]=(j[k]||[]).map(x=>pick(x,['spec','pieces','weight','lineId']));o.logs=(j.logs||[]).map(x=>({...pick(x,['at','byName','from','to']),note:scrub(x.note)}));const last=(j.wenxiBills||[]).slice(-1)[0];o.hasBills=!!last;if(last&&['keeper','boss','admin'].includes(me.role))o.bills=pick(last,['bill','stamp','head','tail','at','ver']);const q=j.qtyPending;o.qtyPending=q?{status:q.status,billVer:q.billVer,rows:(q.rows||[]).map(x=>pick(x,['lineId','spec','missing','pieces','weight'])),confirmed:(q.confirmed||[]).map(x=>pick(x,['lineId','missing','value'])),byName:q.byName||'',at:q.at||null}:null;
  // 0016：关闭/补拍请求随单回包，rev 取单据当前 rev，审批时照此提交（同 0012）。
  for(const k of ['closeReq','retakeReq']){const r=j[k];o[k]=r?{...pick(r,['status','proposedName','proposedRole','proposedAt','reviewName','reviewRole','reviewAt','needsReviewer','expectedVersion','uploadedVersion','stopConfirmed']),reason:scrub(r.reason),reviewNote:scrub(r.reviewNote),rows:(r.rows||[]).map(x=>pick(x,['spec','pieces','weight','lineId'])),rev:Number.isInteger(j.rev)?j.rev:0}:null;}
  // 2026-10-04 20号-③操作行：提议关闭半屏要出余量（吨、件分开），与 contract.remaining 同源（residualRows||approvedRows），只给已导出的出库单
  o.leftRows=j.direction==='out'&&j.exported===true?(j.residualRows||j.approvedRows||[]).map(x=>pick(x,['spec','pieces','weight'])):null;
  return o;}
 async function execute(action,me,e={}) {
  if(d.isActive(me)!==true)fail('账号未启用');clean(e);
  if(action==='qUnitStockBal'){role(me,['sales','boss','keeper','admin']);if(e.unit!==undefined&&!unitOk(me,e.unit)||me.role==='sales'&&!validUnit(me.orgUnit))fail(NOPE);const dto=b=>({...pick(b,['unit','spec','bookPieces','book','reservedPieces','reserved','inTransitPieces','inTransit','frozenPieces','frozen']),...available(b),checking:!!b.heldBy.length});if(e.spec===undefined){const wmaps={};if(typeof d.worthBySpec==='function'&&['boss','admin','sales'].indexOf(me.role)>=0)for(const u of ['物资贸易总部','集采分公司'])if(unitOk(me,u)&&(e.unit===undefined||e.unit===u))wmaps[u]=await d.worthBySpec(u,me);const dtoW=x=>{const o=dto(x);const wmap=wmaps[x.unit];const w=wmap?wmap[x.specKey]:undefined;if(typeof w==='number'&&Number.isFinite(w))o.worth=w;return o;};/* 问385 G3/问386①＋问1296＋问1305-01：每行只取自己账的货值（本部行用本部账、集采行用集采账，FIFO 剩余层，未计价不发），不传单位与单传某家口径一致，集采行绝不用本部账的数 */const result=await page('bal',e,b=>unitOk(me,b.unit)&&(e.unit===undefined||b.unit===e.unit),dtoW);return {...result,units:US_UNITS.filter(u=>unitOk(me,u)),caps:{submit:process.env.UNITSTOCK_LEGACY_NEW==='1'&&['sales','admin'].includes(me.role)&&(e.unit!==undefined?unitOk(me,e.unit,'submit'):US_UNITS.some(u=>unitOk(me,u,'submit'))),opening:process.env.UNITSTOCK_LEGACY_NEW==='1'&&['keeper','admin'].includes(me.role)&&(e.unit!==undefined?unitOk(me,e.unit):US_UNITS.some(u=>unitOk(me,u)))}};}if(!unitOk(me,e.unit))fail(NOPE);const key=specKey(e.spec);if(!key)fail('规格不对');const b=await read(d.db,'bal',balId(e.unit,key));return b?dto(b):null;}
  if(action==='qUnitStockDoc'){role(me,['sales','boss','keeper','purchase','admin']);const id=idCheck(e,'id');const j=await read(d.db,'jobs',id);scopeJob(me,j);const dto=await enrich(me,j);dto.rev=Number.isInteger(j.rev)?j.rev:0;dto.unitId=US_UNIT_DICT[j.unit];return dto;}
  if(action==='qUnitStockJobs'){role(me,['sales','boss','keeper','purchase','admin']);if(e.unit!==undefined&&!(me.role==='purchase'?validUnit(e.unit):unitOk(me,e.unit)))fail(NOPE);if(me.role==='sales'&&!validUnit(me.orgUnit))fail(NOPE);if(e.direction!==undefined&&!['in','out'].includes(e.direction))fail('方向不对');if(e.seg!==undefined&&!['doing','done'].includes(e.seg))fail('分段不对');return page('jobs',e,j=>{try{scopeJob(me,j);}catch(err){return false;}return (e.unit===undefined||j.unit===e.unit)&&(e.direction===undefined||j.direction===e.direction)&&(e.seg===undefined||(e.seg==='done')===['completed','canceled'].includes(j.status));},j=>({...jobDto(me,j),...progressOf(j),rev:Number.isInteger(j.rev)?j.rev:0,unitId:US_UNIT_DICT[j.unit]}));}
  if(action==='qUnitStockLedger'){role(me,['sales','boss','keeper','admin']);if(!unitOk(me,e.unit))fail(NOPE);const key=e.spec===undefined&&e.specKey===undefined?'':specKey(e.spec===undefined?e.specKey:e.spec);return page('ledger',e,l=>l.unit===e.unit&&(!key||l.specKey===key),l=>({...pick(l,['_id','kind','unit','spec','direction','pieces','weight','jobId','lineId','code','truck','byName','at']),reason:scrub(l.reason)}));}
  if(action==='qUnitStockFixes'){role(me,['boss','keeper','admin']);if(me.role==='boss'&&!d.isTop(me))fail(NOPE);if(e.unit!==undefined&&!unitOk(me,e.unit))fail(NOPE);const vis=f=>unitOk(me,f.unit)&&(e.unit===undefined||f.unit===e.unit)&&(me.role!=='keeper'||own(me,f.proposedBy));if(e.fixId!==undefined){const f=await read(d.db,'fixes',idCheck(e,'fixId'));if(!f||!vis(f))fail(NOPE);return {rows:await fixFor(me,[fixView(me,f)],[f]),nextCursor:''};}return page('fixes',e,f=>vis(f)&&(e.status===undefined||f.status===e.status),f=>({...fixDto(f),acts:fixActsOf(me,f)}));}
  if(action==='qUnitStockDiffs'){role(me,['boss','keeper','admin']);if(e.unit!==undefined&&!unitOk(me,e.unit))fail(NOPE);return page('diffs',e,f=>unitOk(me,f.unit)&&(e.unit===undefined||f.unit===e.unit)&&(e.srcId===undefined||f.srcId===e.srcId)&&(e.status===undefined||f.status===e.status),async f=>{const b=await read(d.db,'bal',balId(f.unit,f.specKey));const j=await read(d.db,'jobs',f.srcId);return {...pick(f,['_id','kind','unit','status','holds','byName','at','resolveName','resolveAt']),acts:diffActs(me,f),rev:Number.isInteger(f.rev)?f.rev:0,spec:b?b.spec:'',srcCode:j?j.code:'更正',frozen:pick(f.frozen||{},['pieces','weight']),note:scrub(f.note),result:scrub(f.result),resolveRole:f.resolveRole||'',...diffNums(j,f.specKey),review:lastReview(f)};});}
  return transaction(async tx=>{
   const extension=await contract.handle(action,tx,me,e);if(extension!==undefined)return extension;
   if(action==='reviewUnitFix'){idCheck(e,'fixId');const result=await contract.reviewRefix(tx,me,e);if(result!==undefined)return result;}
   if(action==='reportUnitDiff') {
    role(me,['keeper','admin']);const id=idCheck(e,'id'),j=await read(tx,'jobs',id);scopeJob(me,j,'submit');text(e.reqId,200,1);const key=specKey(e.spec);const rows=aggregate((j.rows||[]).concat(j.approvedRows||[],j.actualRows||[]));if(!rows.has(key))fail('规格不在本单里');const b=(await read(tx,'bal',balId(j.unit,key)))||newBal(j.unit,rows.get(key));const diffId='usd_'+hash(id+'|现场异常|'+key),old=await read(tx,'diffs',diffId);const note=text(e.reason,200,2);if(old){if(old.note!==note)fail('已有现场异常，请在原差异处理');return {diffId,replay:true};}await write(tx,'diffs',{_id:diffId,kind:'现场异常',unit:j.unit,specKey:key,srcId:id,status:'open',rev:0,holds:false,frozen:{pieces:0,weight:0},note,by:me._openid,byName:me.name||'',at:d.now(),reqId:e.reqId,logs:[]},true);return {diffId};
   }
   if(action==='resolveUnitDiff'||action==='reviewUnitDiff') {
    role(me,action==='resolveUnitDiff'?['keeper','admin']:['boss','admin']);const id=idCheck(e,'diffId'),f=await read(tx,'diffs',id);if(!f||!unitOk(me,f.unit,action==='resolveUnitDiff'?'submit':'read')||me.role==='boss'&&d.isTop(me)!==true)fail(NOPE);if(e.rev!==(Number.isInteger(f.rev)?f.rev:0))fail(CONFLICT);
    // 只收已有系统差异；手工开单及非零冻结待补充契约，不猜业务语义。门与 qUnitStockDiffs 的逐条 acts 共用 diffGate。
    diffGate(action,me,f);
    const from=f.status;
    if(action==='resolveUnitDiff'){f.result=text(e.result,200,2);f.resolveBy=me._openid;f.proposedIds=d.idsOf(me);f.resolveName=me.name||'';f.resolveRole=me.role;f.resolveAt=d.now();f.status='review';}
    else {if(typeof e.approve!=='boolean')fail('参数不对');if(!e.approve){f.status='open';text(e.reviewNote,200,2);}else{if(f.holds){const b=await read(tx,'bal',balId(f.unit,f.specKey));if(!b||!b.heldBy.includes(id))fail(CONFLICT);if(b.bookPieces-b.reservedPieces-b.inTransitPieces-b.frozenPieces<0||Math.round(b.book*1000)-Math.round(b.reserved*1000)-Math.round(b.inTransit*1000)-Math.round(b.frozen*1000)<0)fail('账面仍低于占用，先核清');b.heldBy=b.heldBy.filter(x=>x!==id);b.ver++;await write(tx,'bal',b);}f.status='closed';}}
    f.rev=(Number.isInteger(f.rev)?f.rev:0)+1;f.logs=(f.logs||[]).concat({at:d.now(),by:'*',byName:me.name||'',byRole:me.role,from,to:f.status,note:text(e.reviewNote||e.result,200)});
    await write(tx,'diffs',f);return {diffId:id};
   }
   if(['submitUnitIn','submitUnitOut'].includes(action)) {
    role(me,['sales','admin']);if(!unitOk(me,e.unit,'submit'))fail(NOPE);const req=text(e.reqId,200,1);const id='usj_'+hash(me._openid+'|'+req);const direction=action==='submitUnitIn'?'in':'out';const rows=rowsOf(e.rows);const phone=text(e.driverPhone,32);if(d.badDrvPhone(phone))fail('司机手机号不对');const date=e.date===undefined?d.bjDay():text(e.date,10);if(!ymdOk(date))fail('日期不对');const truck=truckOf(e.truck),driver=text(e.driver,20),driverPhone=d.normDrvPhone(phone),billNo=text(e.billNo,64);
    const old=await read(tx,'jobs',id);if(old){scopeJob(me,old);if(old.direction!==direction||old.unit!==e.unit||old.date!==date||old.truck!==truck||old.driver!==driver||old.driverPhone!==driverPhone||old.billNo!==billNo||JSON.stringify(old.rows)!==JSON.stringify(rows))fail('请求编号已用于别的内容');return {id,replay:true};}
    const code=await d.nextCode(tx,direction,id,date);if(typeof code!=='string'||!code.startsWith(direction==='in'?'DW-RK-':'DW-CK-'))fail('UNITSTOCK_CODE');
    const byIds=direction==='out'?await getReviewers(e.unit):[];const needsReviewer=direction==='out'&&!byIds.length;await write(tx,'jobs',{_id:id,code,unit:e.unit,orgUnit:e.unit,direction,date,status:direction==='in'?'purchase_check':'pending_approval',rev:0,reqId:req,truck,driver,driverPhone,billNo,rows,createdBy:me._openid,createdIds:d.idsOf(me),createdName:me.name||'',createdAt:d.now(),logs:[],byIds,needsReviewer},true);return {id,needsReviewer};
   }
   if(action==='proposeUnitOpening'||action==='proposeUnitFix') {
    role(me,['keeper','admin']);const type=action==='proposeUnitOpening'?'opening':e.type;if(!['opening','fix','revoke'].includes(type))fail('类型不对');const req=text(e.reqId,200,1),id='usf_'+hash(me._openid+'|'+req);const old=await read(tx,'fixes',id);if(old){if(!unitOk(me,old.unit,'submit'))fail(NOPE);const same=old.type===type&&old.reason===text(e.reason,200,2)&&(type==='opening'?old.unit===e.unit&&old.specKey===specKey(e.spec):old.refId===idCheck(e,'refId'))&&(type==='revoke'||JSON.stringify(old.after)===JSON.stringify(Object.assign(amount(e.after),isCoil(old.spec)?{pieces:0}:{})));if(!same)fail('请求编号已用于别的内容');return {fixId:id,replay:true};}
    let unit=e.unit,spec=e.spec,key=specKey(spec),ref=null; if(type!=='opening'){const refId=idCheck(e,'refId');ref=await read(tx,type==='fix'?'ledger':'fixes',refId);if(!ref||type==='fix'&&!['confirm','opening'].includes(ref.kind)||type==='revoke'&&(ref.type!=='fix'||ref.status!=='approved'||ref.revokedBy))fail(NOPE);unit=ref.unit;spec=ref.spec;key=ref.specKey;}
    if(!unitOk(me,unit,'submit'))fail(NOPE);spec=text(spec,64);if(!key)fail('规格不对');const b=await read(tx,'bal',balId(unit,key));if(type==='opening'&&(b||await read(tx,'ledger','uo_'+hash(unit+'|'+key)+'_p')||await read(tx,'ledger','uo_'+hash(unit+'|'+key)+'_w')))fail('已有账，请走更正');if(type!=='opening'&&!b)fail(NOPE);
    const before={pieces:b?b.bookPieces:0,weight:b?b.book:0};const after=type==='revoke'?{pieces:before.pieces+ref.before.pieces-ref.after.pieces,weight:(Math.round(before.weight*1000)+Math.round(ref.before.weight*1000)-Math.round(ref.after.weight*1000))/1000}:amount(e.after);if(type!=='revoke'&&isCoil(spec))after.pieces=0;   // 问139：盘螺不设件数，服务端强制归 0
    const expectedReviewers=await getReviewers(unit,true);const needsReviewer=!expectedReviewers.length;await write(tx,'fixes',{_id:id,type,refId:type==='opening'?'':e.refId,unit,specKey:key,spec,baseVer:b?b.ver:0,before,after,status:'proposed',rev:0,reason:text(e.reason,200,2),proposedBy:me._openid,proposedIds:d.idsOf(me),proposedName:me.name||'',proposedAt:d.now(),expectedReviewers,needsReviewer},true);return {fixId:id,needsReviewer};
   }
   if(action==='reviewUnitFix') {
    role(me,['boss','admin']);const id=idCheck(e,'fixId');const f=await read(tx,'fixes',id);if(!f||!unitOk(me,f.unit)||(me.role==='boss'&&d.isTop(me)!==true))fail(NOPE);distinct(me,f.proposedIds||f.proposedBy);if(f.status!=='proposed'||e.rev!==f.rev)fail(CONFLICT);const reviewers=await getReviewers(f.unit,true);if(!reviewers.length&&me.role!=='admin')fail('无授权审批人，挂待办');if(me.role==='boss'&&!reviewers.some(id=>own(me,id)))fail(NOPE);if(me.role==='admin'){f.actingFor=typeof e.actingFor==='string'&&reviewers.includes(e.actingFor)?e.actingFor:'';}f.expectedReviewers=reviewers;f.needsReviewer=false;text(e.reviewNote,200);if(typeof e.approve!=='boolean')fail('参数不对');
    if(e.approve){let ref=null;if(f.type!=='opening'){ref=await read(tx,f.type==='fix'?'ledger':'fixes',f.refId);if(!ref||ref.unit!==f.unit||ref.specKey!==f.specKey||f.type==='fix'&&!['confirm','opening'].includes(ref.kind)||f.type==='revoke'&&(ref.type!=='fix'||ref.status!=='approved'||ref.revokedBy))fail(NOPE);}
     let b=await read(tx,'bal',balId(f.unit,f.specKey));if((b?b.ver:0)!==f.baseVer)fail('账已变，请刷新');if(f.type==='opening'&&b)fail('已有账，请走更正');if(!b)b=newBal(f.unit,f);
     const p=f.after.pieces-b.bookPieces,w=Math.round(f.after.weight*1000)-Math.round(b.book*1000);const prefix=f.type==='opening'?'uo_'+hash(f.unit+'|'+f.specKey):f.type==='revoke'?'uxr_'+f.refId:'ux_'+f._id;
     const base={kind:f.type==='opening'?'opening':f.type==='revoke'?'fixRev':'fix',unit:f.unit,specKey:f.specKey,spec:f.spec,fixId:id,refId:f.refId,reason:f.reason,by:me._openid,byName:me.name||'',at:d.now()};
     await ledger(tx,{...base,_id:prefix+'_p',direction:p>=0?'in':'out'},p,0,b.ver+1);await ledger(tx,{...base,_id:prefix+'_w',direction:w>=0?'in':'out'},0,w,b.ver+1);move(b,'book',p,w);await saveBalance(tx,b,id,me);if(f.type==='revoke'){ref.revokedBy=id;await write(tx,'fixes',ref);}
    }else text(e.reviewNote,200,2);
    f.status=e.approve?'approved':'rejected';f.rev++;f.reviewBy=me._openid;f.reviewName=me.name||'';f.reviewAt=d.now();f.reviewNote=e.reviewNote||'';await write(tx,'fixes',f);return {fixId:id};
   }
   if(action==='confirmUnitQty') {
    role(me,['keeper','admin']);const id=idCheck(e,'id');if(!id.startsWith('usj_'))fail(NOPE);const j=await read(tx,'jobs',id);scopeJob(me,j,'submit');if(j.direction!=='out')fail(NOPE);const req=text(e.reqId,200,1),q=j.qtyPending;
    if(q&&q.status==='done'&&q.reqId===req&&q.billVer===e.billVer)return {id,replay:true};
    revision(j,e,['keeper_confirm']);if(!q)fail('本单没有待补核的数量');if(q.status!=='open')fail('已补核过，要改请走更正');if(e.billVer!==q.billVer||q.billVer!==(j.wenxiBills||[]).length)fail(CONFLICT);
    if(!Array.isArray(e.rows)||e.rows.length!==q.rows.length)fail('数量不对，请检查');const filled=new Map();
    for(const r of e.rows){if(!r||typeof r!=='object')fail('数量不对，请检查');const p=q.rows.find(x=>x.lineId===r.lineId);if(!p||filled.has(p.lineId))fail('数量不对，请检查');const given=p.missing==='weight'?'pieces':'weight';if(r[given]!==undefined&&r[given]!==p[given])fail('交料数不能在补核里改，请走更正');filled.set(p.lineId,p.missing==='weight'?num(r.weight,US_BOOK_MAX_T,false):num(r.pieces,US_BOOK_MAX_P,true));}
    j.wenxiRows=j.wenxiRows||j.actualRows.map(x=>pick(x,ROW));j.actualRows=j.actualRows.map(x=>{const p=q.rows.find(y=>y.lineId===x.lineId);return p?{...x,[p.missing]:filled.get(p.lineId)}:x;});if(j.actualRows.some(x=>x.pieces===null||x.weight===null))fail('数量不对，请检查');
    const gs=aggregate(j.actualRows),total=[...gs.values()].reduce((s,a)=>s+a.milli,0);for(const [k,a]of gs)if(total>US_TRUCK_MAX_T*1000||a.pieces>US_TRUCK_MAX_P){const b=(await read(tx,'bal',balId(j.unit,k)))||newBal(j.unit,a);await diff(tx,b,id,'实发超单车量',false,me);}
    q.status='done';q.reqId=req;q.confirmed=q.rows.map(p=>({lineId:p.lineId,missing:p.missing,value:filled.get(p.lineId)}));q.by=me._openid;q.byIds=d.idsOf(me);q.byName=me.name||'';q.at=d.now();transition(j,me,'keeper_confirm','现场数量补核');await write(tx,'jobs',j);return {id};
   }
   const roles={checkUnitIn:['purchase','admin'],returnUnitIn:['purchase','keeper','admin'],confirmUnitIn:['keeper','admin'],cancelUnitIn:['sales','admin'],resubmitUnitIn:['sales','admin'],resubmitUnitOut:['sales','admin'],reviewUnitOut:['boss','admin'],cancelUnitOut:['sales','admin'],exportUnitOut:['keeper','admin'],uploadWenxiBill:['wenxi','admin'],confirmUnitOut:['keeper','admin']};
   if(!roles[action])fail('UNITSTOCK_ACTION_NOT_IMPLEMENTED');role(me,roles[action]);let id=idCheck(e,'id');if(action==='uploadWenxiBill'){if(!id.startsWith('us_usj_'))fail(NOPE);id=id.slice(3);}if(!id.startsWith('usj_'))fail(NOPE);const j=await read(tx,'jobs',id);if(action==='uploadWenxiBill'){if(!j||!validUnit(j.unit)||!j.exported)fail(NOPE);}else scopeJob(me,j);
   if(me.role==='keeper'&&!unitOk(me,j.unit,'submit'))fail(NOPE);   // 问1004-97：库管动作（确认入库、导出、确认出库、退回）只认「提」授权，只读授权不放写
   if(action==='checkUnitIn'){revision(j,e,['purchase_check']);if(j.direction!=='in')fail(NOPE);distinct(me,j.createdIds||j.createdBy);j.checkBy=me._openid;j.checkIds=d.idsOf(me);j.checkName=me.name||'';j.checkAt=d.now();transition(j,me,'keeper_confirm');}
   else if(action==='returnUnitIn'){revision(j,e,['purchase_check','keeper_confirm']);if(j.direction!=='in'||me.role==='purchase'&&j.status!=='purchase_check'||me.role==='keeper'&&j.status!=='keeper_confirm')fail(NOPE);transition(j,me,'returned',text(e.reason,200,2));}
   else if(action==='resubmitUnitIn'||action==='resubmitUnitOut'){revision(j,e,[action==='resubmitUnitIn'?'returned':'rejected']);if(j.direction!==(action==='resubmitUnitIn'?'in':'out'))fail(NOPE);if(me.role!=='admin'&&!own(me,j.createdBy))fail(NOPE);j.rows=rowsOf(e.rows);j.truck=truckOf(e.truck);j.driver=text(e.driver,20);if(d.badDrvPhone(e.driverPhone))fail('司机手机号不对');j.driverPhone=d.normDrvPhone(e.driverPhone);j.billNo=text(e.billNo,64);transition(j,me,j.direction==='in'?'purchase_check':'pending_approval');}
   else if(action==='reviewUnitOut') {
    revision(j,e,['pending_approval']);if(j.direction!=='out')fail(NOPE);distinct(me,j.createdIds||j.createdBy);const reviewers=await getReviewers(j.unit);if(!reviewers.length&&me.role!=='admin')fail('无授权审批人，挂待办');if(me.role==='boss'&&(d.canReviewUnit(me,j.unit)!==true||!reviewers.some(id=>own(me,id))))fail(NOPE);if(me.role==='admin'){j.actingFor=typeof e.actingFor==='string'&&reviewers.includes(e.actingFor)?e.actingFor:'';}j.byIds=reviewers;j.needsReviewer=false;if(typeof e.approve!=='boolean')fail('参数不对');j.reviewNote=text(e.reviewNote,200,e.approve?0:2);
    if(e.approve){const groups=aggregate(j.rows),bs=await balances(tx,j.unit,groups);for(const [key,a]of groups){const b=bs.get(key);if(b.heldBy.length)fail('该规格核对中，暂不能批');const av=available(b);if(av.availablePieces<a.pieces||Math.round(av.available*1000)<a.milli)fail('可用不足');move(b,'reserved',a.pieces,a.milli);await saveBalance(tx,b,id,me);}j.approvedRows=j.rows.map(r=>pick(r,ROW));}
    j.reviewBy=me._openid;j.reviewName=me.name||'';j.reviewAt=d.now();transition(j,me,e.approve?'keeper_export':'rejected');
   } else if(action==='cancelUnitIn'||action==='cancelUnitOut') {
    revision(j,e,action==='cancelUnitIn'?['purchase_check','returned']:['pending_approval','keeper_export']);if(j.direction!==(action==='cancelUnitIn'?'in':'out'))fail(NOPE);if(me.role!=='admin'&&!own(me,j.createdBy))fail(NOPE);if(j.status==='keeper_export'){const gs=aggregate(j.approvedRows),bs=await balances(tx,j.unit,gs);for(const [k,a]of gs){const b=bs.get(k);move(b,'reserved',-a.pieces,-a.milli);await saveBalance(tx,b,id,me);}}transition(j,me,'canceled');
   } else if(action==='exportUnitOut') {
    revision(j,e,['keeper_export']);if(j.direction!=='out')fail(NOPE);if(typeof d.createNotice!=='function')fail('UNITSTOCK_DEPENDENCY: createNotice');const gs=aggregate(j.approvedRows),bs=await balances(tx,j.unit,gs);for(const [k,a]of gs){const b=bs.get(k);if(b.heldBy.length)fail('该规格核对中，先核清再导出');move(b,'reserved',-a.pieces,-a.milli);move(b,'inTransit',a.pieces,a.milli);await saveBalance(tx,b,id,me);}const notice=await d.createNotice(tx,pick(j,FIELDS.jobs),me);if(!notice||notice.jobId!==j._id||notice.rev!==j.rev||typeof notice.fileID!=='string'||!notice.fileID.startsWith('cloud://'))fail('通知单未生成或版本不对');j.residualRows=j.approvedRows.map(r=>pick(r,ROW));j.exported=true;j.noticeFileID=notice.fileID;j.qrScene=text(notice.qrScene,200,1);j.exportTime=d.now();j.exportBy=me._openid;j.exportName=me.name||'';transition(j,me,'wenxi_pending');
   } else if(action==='uploadWenxiBill') {
    const reupload=contract.uploadAllowed(j);revision(j,e,reupload?['wenxi_pending','keeper_confirm','completed']:['wenxi_pending']);if(j.direction!=='out')fail(NOPE);const rows=rowsOf(e.actualRows,true,true),approved=aggregate(j.approvedRows);for(const r of rows)if(!approved.has(r.specKey))fail('规格不在本单里');if(!Array.isArray(e.files)||e.files.length!==4)fail('凭证路径不对');const groups=e.files.map(x=>typeof x==='string'?[x]:x);if(groups.some(g=>!Array.isArray(g)||!g.length||g.some(x=>typeof x!=='string'))||await d.wxFilesOk(j,groups.flat())!==true)fail('凭证路径不对');if(reupload)contract.consumeUpload(j);j.actualRows=rows;j.wenxiRows=rows.map(x=>pick(x,ROW));j.wenxiBills=j.wenxiBills||[];const ver=j.wenxiBills.length+1;const missing=rows.filter(r=>r.pieces===null||r.weight===null);if(j.qtyPending&&j.qtyPending.status==='done')j.qtyHistory=[...(j.qtyHistory||[]),j.qtyPending].slice(-10);j.qtyPending=missing.length?{status:'open',billVer:ver,rows:missing.map(r=>({lineId:r.lineId,spec:r.spec,specKey:r.specKey,missing:r.weight===null?'weight':'pieces',pieces:r.pieces,weight:r.weight})),confirmed:[]}:null;const [bill,stamp,head,tail]=e.files.map(g=>Array.isArray(g)?g.slice():g);j.wenxiBills.push({bill,stamp,head,tail,at:d.now(),ver,by:me.role==='admin'?'运维':me.name||'',byOpenid:me._openid});const gs=aggregate(rows),total=[...gs.values()].reduce((s,a)=>s+a.milli,0);for(const [k,a]of gs)if(total>40000||a.pieces>5000){const b=(await read(tx,'bal',balId(j.unit,k)))||newBal(j.unit,a);await diff(tx,b,id,'实发超单车量',false,me);}transition(j,me,'keeper_confirm');
   } else if(action==='confirmUnitIn'||action==='confirmUnitOut') {
    // 10-10 U路：库管确认入库按实点（actual 模式）——件、吨各自可为 0、不按单车量拦；本块内 rowsOf 一律走实点口径（下一行原样不动）
    const rowsOf=(x)=>rowsOfActual(x);
    const incoming=action==='confirmUnitIn';if(j.direction!==(incoming?'in':'out'))fail(NOPE);if(incoming&&j.status==='completed'||!incoming&&j.confirmVer!==undefined&&j.confirmVer===(j.wenxiBills||[]).length)return {id,replay:true};revision(j,e,['keeper_confirm']);if(!incoming&&qtyOpen(j))fail('现场未核，先补核数量');if(!incoming&&j.accountedRows!==undefined)return contract.proposeRefix(tx,me,j,e);if(incoming){distinct(me,j.createdIds||j.createdBy);distinct(me,j.checkIds||j.checkBy);j.actualRows=rowsOf(e.actualRows);}const actual=aggregate(j.actualRows),expected=aggregate(incoming?j.rows:j.approvedRows);const all=new Map([...expected,...actual]);const bs=await balances(tx,j.unit,all),left=incoming?new Map():contract.remaining(j);const confirmedRows=[];
    if(incoming){const ot=[...actual.values()].reduce((s,a)=>s+a.milli,0);for(const [k,a]of actual)if(ot>US_TRUCK_MAX_T*1000||a.pieces>US_TRUCK_MAX_P)await diff(tx,bs.get(k),id,'实发超单车量',false,me);}   // 超单车量照收，记一条差异
    for(const [k,a]of all){const b=bs.get(k),x=actual.get(k)||{pieces:0,milli:0},y=expected.get(k)||{pieces:0,milli:0};if(!incoming){const rem=left.get(k),p=Math.min(rem.pieces,x.pieces),w=Math.min(rem.milli,x.milli);if(b.inTransitPieces<p||Math.round(b.inTransit*1000)<w)fail(CONFLICT);move(b,'inTransit',-p,-w);rem.pieces-=p;rem.milli-=w;}move(b,'book',incoming?x.pieces:-x.pieces,incoming?x.milli:-x.milli);if(x.pieces!==y.pieces||x.milli!==y.milli)await diff(tx,b,id,incoming?'实点与申请不一致':'实发与批准不一致',false,me);const sourceRows=j.actualRows.filter(r=>r.specKey===k);if(!incoming&&!sourceRows.length)sourceRows.push({spec:a.spec,specKey:k,pieces:0,weight:0,lineId:'Z'+hash(k)});confirmedRows.push(...sourceRows);for(const r of sourceRows)await ledger(tx,{_id:'uc_'+id+'_'+r.lineId,kind:'confirm',unit:j.unit,specKey:k,spec:r.spec,direction:j.direction,jobId:id,lineId:r.lineId,code:j.code,truck:j.truck,by:me._openid,byName:me.name||'',at:d.now()},r.pieces,Math.round(r.weight*1000),b.ver+1);await saveBalance(tx,b,id,me);}
    if(!incoming){j.accountedRows=j.actualRows.map(r=>pick(r,ROW));j.confirmedRows=confirmedRows.map(r=>pick(r,ROW));j.residualRows=contract.rowsFrom(left);}j.confirmBy=me._openid;j.confirmIds=d.idsOf(me);j.confirmName=me.name||'';j.confirmAt=d.now();j.confirmVer=incoming?0:j.wenxiBills.length;transition(j,me,incoming||!contract.hasResidual(j)?'completed':'keeper_confirm');
   }
   if(action==='uploadWenxiBill')j.wenxiBills[j.wenxiBills.length-1].byRole=me.role;
   await write(tx,'jobs',j);return {id};
  });
 }
 // 任务索引仅在服务端调用；沿用本模块读闸，不向外复制单位授权逻辑，不写数量账。
 function taskProjection(me,kind,obj) {
  if(d.isActive(me)!==true||!obj)return null;
  let state,actions=[],mine=false;
  if(kind==='jobs'){
   if(!['sales','boss','keeper','purchase','admin'].includes(me.role))return null;
   try{scopeJob(me,obj);}catch(e){if(e instanceof UnitStockError)return null;throw e;}
   state=progressOf(obj).state;actions=actsOf(me,obj);mine=own(me,obj.createdBy);
   state.currentAction={purchase_check:'checkUnitIn',returned:'resubmitUnitIn',pending_approval:'reviewUnitOut',rejected:'resubmitUnitOut',keeper_export:'exportUnitOut',wenxi_pending:'uploadWenxiBill',keeper_confirm:obj.direction==='in'?'confirmUnitIn':'confirmUnitOut'}[obj.status]||'';
   if(qtyOpen(obj))state.currentAction='confirmUnitQty';
   if(qtyOpen(obj)){actions=actions.filter(x=>x!=='confirmUnitOut');if(obj.status==='keeper_confirm'&&['admin','keeper'].includes(me.role))actions.push('confirmUnitQty');}
   // 单内关闭/补拍申请已有独立责任人，不能因主单 completed 而漏掉。
   const pending=[['closeReq','reviewUnitClose'],['retakeReq','reviewUnitRetake']].filter(([key])=>obj[key]&&obj[key].status==='proposed');
   if(pending.length){
    state={...state,done:false,role:'boss',label:state.label+' · 申请待审批',currentAction:pending[0][1]};
    actions=[];
    for(const [key,action]of pending){
     const req=obj[key],proposer=req.proposedIds||[req.proposedBy];
     const self=proposer.some(id=>own(me,id));
     const stable=obj.rev===req.baseRev&&(obj.confirmVer||0)===req.baseConfirmVer&&(obj.wenxiBills||[]).length===req.baseBillVer;
     const authorized=me.role==='admin'||me.role==='boss'&&d.canReviewUnit(me,obj.unit)===true&&(req.expectedReviewers||[]).some(id=>own(me,id));
     if(stable&&!self&&!req.needsReviewer&&authorized)actions.push(action);
    }
    if(actions.length)state.currentAction=actions[0];
   }
  }else if(kind==='fixes'){
   if(!['boss','keeper','admin'].includes(me.role)||me.role==='boss'&&!d.isTop(me)||!unitOk(me,obj.unit)||me.role==='keeper'&&!own(me,obj.proposedBy))return null;
   mine=own(me,obj.proposedBy);
   if(!['proposed','approved','rejected'].includes(obj.status))return {noSource:true};
   state={code:obj.status,label:obj.status,role:obj.status==='proposed'?'boss':'',done:obj.status!=='proposed',currentAction:obj.status==='proposed'?'reviewUnitFix':''};
   if(obj.status==='proposed'&&!mine&&(me.role==='admin'||me.role==='boss'&&d.isTop(me)))actions=['reviewUnitFix'];
  }else if(kind==='diffs'){
   if(!['boss','keeper','admin'].includes(me.role)||!unitOk(me,obj.unit))return null;
   if(!['open','review','closed'].includes(obj.status))return {noSource:true};
   state={code:obj.status,label:obj.status,role:obj.status==='open'?'keeper':obj.status==='review'?'boss':'',done:obj.status==='closed',currentAction:obj.status==='open'?'resolveUnitDiff':obj.status==='review'?'reviewUnitDiff':''};
   mine=own(me,obj.by);
   const ready=['实发与批准不一致','实点与申请不一致','实发超单车量','账面低于占用','现场异常'].includes(obj.kind)&&obj.frozen&&obj.frozen.pieces===0&&obj.frozen.weight===0;
   if(ready&&obj.status==='open'&&['admin','keeper'].includes(me.role))actions=['resolveUnitDiff'];
   const proposer=Array.isArray(obj.proposedIds)?obj.proposedIds:[obj.resolveBy];
   if(ready&&obj.status==='review'&&(me.role==='admin'||me.role==='boss'&&d.isTop(me))&&!mine&&!proposer.some(id=>own(me,id)))actions=['reviewUnitDiff'];
  }else return null;
  return {state,actions,own:mine,exception:kind==='diffs'&&!state.done};
 }
 // 10-10 U路：直达／通知读闸——单据同 qUnitStockDoc、更正同 qUnitStockFixes、差异同 qUnitStockDiffs；无权与不存在同为 false，读库失败照抛
 async function readable(me,kind,id) {
  if(d.isActive(me)!==true||typeof id!=='string'||!id)return false;
  const col=kind==='us'?'jobs':kind==='usf'?'fixes':kind==='usd'?'diffs':'';if(!col)return false;
  const x=await read(d.db,col,id);if(!x)return false;
  if(col==='jobs'){if(!['sales','boss','keeper','purchase','admin'].includes(me.role))return false;try{scopeJob(me,x);return true;}catch(e){if(e instanceof UnitStockError)return false;throw e;}}
  if(col==='fixes')return ['boss','keeper','admin'].includes(me.role)&&!(me.role==='boss'&&!d.isTop(me))&&unitOk(me,x.unit)&&(me.role!=='keeper'||own(me,x.proposedBy));
  return ['boss','keeper','admin'].includes(me.role)&&unitOk(me,x.unit);
 }
 // 10-10 U路（U-E10-1：只汇总不展开）：等我办的件数——逐条过 taskProjection（同读闸），当前一步正是本人能办的动作才算
 async function todoCount(me) {
  if(d.isActive(me)!==true||!['sales','boss','keeper','purchase','admin'].includes(me.role))return 0;
  let n=0;const kinds={jobs:'jobs',fixes:'fixes',diffs:'diffs'};
  for(const col of Object.keys(kinds)){if(col!=='jobs'&&!['boss','keeper','admin'].includes(me.role))continue;const rows=await full(col,()=>true,x=>x);for(const x of rows){const p=taskProjection(me,kinds[col],x);if(p&&!p.noSource&&p.state&&p.actions.includes(p.state.currentAction))n++;}}
  return n;
 }
 return {execute,unitOk,taskProjection,readable,todoCount};
}
module.exports={createService,UnitStockError,unitWxTaskOf,COL,US_UNITS,US_UNIT_DICT,US_TRUCK_MAX_T,US_TRUCK_MAX_P,US_BOOK_MAX_T,US_BOOK_MAX_P,US_MAX_ROWS,balId};
