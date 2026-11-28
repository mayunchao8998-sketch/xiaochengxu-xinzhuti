// 指导价缺失回包不能变成“空历史、允许保存默认价”；旧请求不覆盖新价。
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const defer = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };
const tick = async () => { for(let i=0;i<12;i++) await Promise.resolve(); };
function make() {
  let p; const reads=[], dialogs=[], writes=[];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/prices/index.js'),'utf8'), {
    Page:x=>{p=x;}, console, wx:{showToast(){},showLoading(){},hideLoading(){}},
    require:n=> n.endsWith('/api.js') ? {call:()=>{const d=defer();reads.push(d);return d.promise;},modal:x=>dialogs.push(x),alert(){}}
      :n.endsWith('/submitFlow.js')?{submitFlow:(...a)=>{writes.push(a);return Promise.resolve({});}}
      :n.endsWith('/role.js')?{isPurchase:()=>true}
      :n.endsWith('/fmt.js')?{today:()=> '2026-10-09'}
      :n.endsWith('/price.js')?{expandPrices:x=>x}
      :n.endsWith('/holiday.js')?{isWorkday:()=>true}:{}
  });
  p.setData=d=>Object.assign(p.data,d);return {p,reads,dialogs,writes};
}
const quote = mill => [{date:'2026-10-09',category:'高线',diameter:6,mill,net:3500,spread:103}];
(async()=>{
  const a=make();a.p.load();a.reads[0].resolve(null);await tick();
  assert.strictEqual(a.p.data.loaded,false,'缺失回包不视为加载成功');
  assert(a.p.data.loadErr,'缺失回包显示读失败');a.p.save();
  assert.strictEqual(a.dialogs[0].title,'先把历史价加载出来');assert.strictEqual(a.writes.length,0);
  const b=make();b.p.load();b.p.load();b.reads[1].resolve(quote(3300));await tick();
  b.reads[0].resolve(quote(3100));await tick();/* 2026-10-10 P061：展示序螺纹钢在前，高线行不再是第 0 行，按价找行 */assert(b.p.data.rows.some(r=>r.mill==='3300')&&!b.p.data.rows.some(r=>r.mill==='3100'),'晚到旧价不覆盖新价');
  b.p.load();b.reads[2].reject(new Error('offline'));await tick();assert(b.p.data.loadErr);
  b.p.load();b.reads[3].resolve(quote(3400));await tick();assert.strictEqual(b.p.data.loadErr,'','成功重试清理旧错误');
  const c=make();c.p.data.canEdit=false;c.p.data.loaded=true;c.p.data.loading=false;
  c.p.save();c.p.delDate({currentTarget:{dataset:{date:'2026-10-09'}}});c.p.saveAllPending();
  assert.strictEqual(c.dialogs.length,0,'只读岗位不打开写入确认');assert.strictEqual(c.writes.length,0);
  console.log('d1028：缺失历史禁止存默认价、乱序读价不覆盖、重试成功清错、只读写入入口关闭');
})().catch(e=>{console.error(e);process.exitCode=1;});
