const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');const tick=()=>new Promise(r=>setImmediate(r));const MP=path.join(__dirname,'../miniprogram');
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function make(read){let p;vm.runInNewContext(fs.readFileSync(path.join(MP,'pages/aitrade/list.js'),'utf8'),{Page:o=>{p=o;},wx:{getDeviceInfo:()=>({platform:'android',benchmarkLevel:50})},console,require:n=>n.endsWith('/lite.js')?require('./litestub')({platform:'android',benchmarkLevel:50}):n.endsWith('aiTrade.js')?{read,TYPE_NAME:{}}:n.endsWith('aiTradeUnk.js')?{has:()=>false}:require(path.join(MP,'pages/aitrade',n))});p.data=JSON.parse(JSON.stringify(p.data));p.setData=o=>Object.assign(p.data,o);p._seq=1;p.data.tabs=[{tab:'inbox',label:'待我决定'}];return p;}
(async()=>{
 const p=make(async()=>({ok:true,data:{}}));p.data.state='ok';p.data.items=[{taskId:'synthetic-old'}];await p.load(false);assert.strictEqual(p.data.items.length,1,'缺items不是空结果，保留当前身份旧数据');assert(p.data.staleAt);assert.strictEqual(p.data.state,'ok');
 const d=defer();let calls=0;const q=make(()=>{calls++;return d.promise;});q.data.state='ok';q.data.cursor='synthetic-cursor';q.data.items=[];q.more();q.more();assert.strictEqual(calls,1,'同页同游标不能并发翻页');d.resolve({ok:true,data:{items:[{taskId:'synthetic-next',row:{title:'合成建议',grid:[]}}],counts:{},nextCursor:null}});await tick();assert.strictEqual(q.data.items.length,1);
 const current=defer();const r=make(()=>current.promise);r.data.role='sales';r.data.scopeLabel='合成旧单位';r.data.items=[{taskId:'synthetic-old-owner'}];r.onShow();assert.strictEqual(r.data.items.length,0,'重新进入先清上次身份内容，不能先闪旧账号缓存');assert.strictEqual(r.data.scopeLabel,'');r.onHide();current.resolve({ok:false});await tick();
 const a=make(async()=>({ok:false}));a.onLoad({});assert.strictEqual(a.data.lite,true);
 console.log('d1059 AI列表：残缺回包不冒充空、并发分页防重、重新进入清身份缓存、安卓降级');
})().catch(e=>{console.error(e);process.exitCode=1;});
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
