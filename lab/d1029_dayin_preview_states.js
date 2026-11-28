// 26-dayin 六帧，计算用现役 price.js；期望额手算，不用桩成本算自己。
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'../miniprogram');const tick=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
function make(role,reply,prices,fail) {
 let p;const reads=[],nav=[];const price={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'utils/price.js'),'utf8'),{module:price,require:n=>n==='./api.js'?{}:require(path.join(root,'utils',n))});
 vm.runInNewContext(fs.readFileSync(path.join(root,'pages/dayin/index.js'),'utf8'),{
 Page:x=>{p=x;},wx:{getDeviceInfo:()=>({benchmarkLevel:10})},console,
 require:n=>n.endsWith('/lite.js')?require('./litestub')({benchmarkLevel:10}):n.endsWith('/api.js')?{call:(a,q)=>{reads.push([a,q]);return fail?Promise.reject(new Error('offline')):Promise.resolve(a==='qOrders'?reply:prices);}}
 :n.endsWith('/user.js')?{peekMe:()=>({role}),fetchMe:()=>Promise.resolve({role})}
 :n.endsWith('/role.js')?{getRole:()=>role}:n.endsWith('/orgunits.js')?{scopeTag:()=>''}
 :n.endsWith('/price.js')?price.exports:n.endsWith('/go.js')?{go:(...a)=>nav.push(a)}:require(path.join(root,'pages/dayin',n))});
 p.setData=d=>Object.assign(p.data,d);p.data.date='2026-10-09';return {p,reads,nav};
}
(async()=>{
 const a=make('purchase',[
 {_id:'synthetic-in',date:'2026-10-09',mode:'in',truck:'测试车辆甲',items:[{spec:'Φ20×9000',weight:2,settled:true,costPrice:3000,costAmount:6000},{spec:'Φ18×9000',weight:1}]},
 {_id:'synthetic-direct',date:'2026-10-09',mode:'direct',truck:'测试车辆乙',items:[{spec:'Φ25×9000',weight:1},{spec:'Φ6（盘螺）',weight:1}]}
 ],[{date:'2026-10-09',diameter:18,category:'螺纹钢',mill:3200,spread:100},{date:'2026-10-09',diameter:25,category:'螺纹钢',mill:3300,spread:100}]);
 a.p.onLoad({date:'2026-10-09'});await tick();
 assert.strictEqual(a.p.data.loading,false);assert.strictEqual(a.p.data.lite,true);
 assert.strictEqual(a.p.data.sumW,'5.000');assert.strictEqual(a.p.data.sumAmt.replace(/,/g,''),'12300.00','6000+3100+3200，缺价部分不捏造金额');
 assert.strictEqual(a.p.data.est,true);assert.strictEqual(a.p.data.noPriceAny,true);
 assert.strictEqual(a.p.data.orders[0].modeText,'入库');assert.strictEqual(a.p.data.orders[1].modeText,'直发');
 assert.strictEqual(a.p.data.orders[1].items[1].amt,'');assert.strictEqual(a.p.data.orders[1].partNo,true);
 a.p.openOrder({currentTarget:{dataset:{id:'synthetic-in'}}});assert(a.nav[0][1].endsWith('?id=synthetic-in&from=dayin'));
 const e=make('keeper',[],[]);e.p.onLoad({date:'2026-10-09'});await tick();assert.strictEqual(e.p.data.orders.length,0);assert.strictEqual(e.p.data.error,'');
 const f=make('purchase',[],[],true);f.p.onLoad({date:'2026-10-09'});await tick();assert.strictEqual(f.p.data.error,'没加载出来，');assert.strictEqual(f.p.data.loading,false);
 f.p.data.orders=[{id:'old'}];f.p.retry();await tick();assert.strictEqual(f.p.data.orders[0].id,'old','刷新失败留旧列表');
 const n=make('sales',[],[]);n.p.onLoad({date:'2026-10-09'});await tick();assert.strictEqual(n.p.data.noPerm,true);assert.strictEqual(n.reads.length,0);
 const w=fs.readFileSync(path.join(root,'pages/dayin/index.wxml'),'utf8');assert(w.includes("error ? 'stale' : ''"));assert(w.includes('wx:if="{{orders.length}}"'));assert(w.includes('v2="{{true}}"'));
 console.log('d1029：当日进货默认/空/失败/旧列表/无权/lite六帧契约，真实取价手算12300元');
})().catch(e=>{console.error(e);process.exitCode=1;});
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
