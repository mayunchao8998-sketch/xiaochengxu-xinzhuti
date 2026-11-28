const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 for(const invalid of [{},{rows:null},{rows:[],head:{},trucks:[],stat:null}]){
  const p=mkPage('pages/outimport/index.js',{});wx.cloud.uploadFile=async()=>({fileID:'synthetic-file'});p.fnSettle=async()=>invalid;p.upload({name:'synthetic.xlsx',path:'synthetic-path'});await tick();assert.strictEqual(p.data.step,'pick','残缺识别结果不得进入预览');assert(p.data.error);assert.strictEqual(p.data.busy,false);
 }
 let resolve;const p=mkPage('pages/outimport/index.js',{});p.data.rows=[{raw:'合成原清单'}];p.data.step='preview';wx.cloud.uploadFile=async()=>({fileID:'synthetic-file'});p.fnSettle=()=>new Promise(r=>resolve=r);p.upload({name:'synthetic.xlsx',path:'synthetic-path'});await tick();
 p.reset();assert.strictEqual(p.data.busy,true,'识别或提交期间重选不能丢掉当前操作');assert.strictEqual(p.data.step,'preview');assert.strictEqual(p.data.rows[0].raw,'合成原清单');
 resolve({rows:[],head:{},trucks:[],stat:{total:0,matched:0,unmatched:0,noWeight:0,weight:0,pieces:0}});await tick();assert.strictEqual(p.data.step,'preview');assert.strictEqual(p.data.busy,false);
 console.log('d1052 出库导入：残缺结果不伪装可用清单，处理中重选不冲掉操作');
})().catch(e=>{console.error(e);process.exitCode=1;});
