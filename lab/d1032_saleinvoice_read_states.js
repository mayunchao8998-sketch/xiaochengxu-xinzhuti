const assert=require('assert'),fs=require('fs'),path=require('path');const {mkPage}=require('./mpload');
const tick=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
(async()=>{
 const missing=mkPage('pages/saleinvoice/index.js',{call:()=>Promise.resolve(null)});missing.loadDone();await tick();
 assert.strictEqual(missing.data.doneErr,true,'缺失回包不是从未识别发票');assert.strictEqual(missing.data.doneLoading,false);
 const reads=[];const p=mkPage('pages/saleinvoice/index.js',{call:()=>{const d=defer();reads.push(d);return d.promise;}});
 p.loadDone();p.loadDone();reads[1].resolve([{no:'synthetic-new',inc:12000,n:2}]);await tick();reads[0].resolve([{no:'synthetic-old',inc:1,n:1}]);await tick();
 assert.strictEqual(p.data.doneList[0].no,'synthetic-new','旧请求不能覆盖新列表');assert.strictEqual(p.data.doneList[0].incText,'12,000.00');
 p.loadDone();reads[2].reject(new Error('无权限'));await tick();assert.strictEqual(p.data.noPerm,true);assert.strictEqual(p.data.doneList.length,0);
 const empty=mkPage('pages/saleinvoice/index.js',{call:()=>Promise.resolve([])});empty.loadDone();await tick();assert.strictEqual(empty.data.doneErr,false);assert.strictEqual(empty.data.doneList.length,0);
 const keeper=mkPage('pages/saleinvoice/index.js',{call:()=>{throw new Error('无权不应调用');}});wx.setStorageSync('user_role','keeper');keeper.onLoad();assert.strictEqual(keeper.data.noPerm,true);
 const w=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/saleinvoice/index.wxml'),'utf8');
 assert(/wx:if="\{\{noPerm\}\}"[^>]*>\s*<emptydraw[^>]*text="这一页你看不到"/.test(w),'无权按已批准B图显示统一玻璃图示');
 assert(/wx:elif="\{\{!doneLoading\}\}"[^>]*>\s*<emptydraw[^>]*text="还没有识别过的发票"/.test(w),'只读空态按B图显示玻璃图示，不套内容卡');
 console.log('d1032：销项只读缺失回包/失败/空态/无权/新旧请求隔离，批准图示已接入');
})().catch(e=>{console.error(e);process.exitCode=1;});
