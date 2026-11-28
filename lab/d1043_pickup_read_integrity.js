const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const alerts=[];let bad=true;
 const p=mkPage('pages/pickup-tool/index.js',{call:async(a,q)=>{if(q.status==='locked'&&bad)throw new Error('测试锁货读取失败');return [];},alert:(...x)=>alerts.push(x)});
 p.data.lockedList=[{_id:'old-locked'}];p.data.list=[{_id:'old-approved'}];p.load();await tick();
 assert.strictEqual(p.data.error,true,'锁货读取失败不能当真空态');assert.strictEqual(p.data.lockedList[0]._id,'old-locked');assert.strictEqual(p.data.list[0]._id,'old-approved');
 bad=false;p.load();await tick();assert.strictEqual(p.data.error,false);assert.strictEqual(p.data.lockedList.length,0);
 const malformed=mkPage('pages/pickup-tool/index.js',{call:async()=>null,alert:()=>{}});malformed.load();await tick();assert.strictEqual(malformed.data.error,true);
 const reads=[];const q=mkPage('pages/pickup-tool/index.js',{call:(a,v)=>new Promise(resolve=>reads.push({v,resolve})),alert:()=>{}});
 q.load();q.load();reads[2].resolve([]);reads[3].resolve([]);await tick();
 reads[0].resolve(null);reads[1].resolve(null);await tick();assert.strictEqual(q.data.error,false,'晚到旧错误不能盖掉新成功');
 console.log('d1043 提货读取：锁货失败/残包保留旧数、完整空态、旧请求失效');
})().catch(e=>{console.error(e);process.exitCode=1;});
