const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 for(const kind of ['onDate','fillDate']){
  let resolve;const p=mkPage('pages/prices/index.js',{call:()=>new Promise(r=>resolve=r)});
  wx.pageScrollTo=()=>{};
  p.pickDefaultDate();if(kind==='onDate')p.onDate({detail:{value:'2026-10-08'}});else p.fillDate({currentTarget:{dataset:{date:'2026-10-08'}}});
  resolve({date:'2026-10-05'});await tick();assert.strictEqual(p.data.date,'2026-10-08','迟到默认日不能覆盖用户选择 '+kind);
 }
 const p=mkPage('pages/prices/index.js',{call:async()=>({date:'2026-10-18'})});p.pickDefaultDate();await tick();assert.strictEqual(p.data.date,'2026-10-16','未手选仍按最近入库，周末归周五');
 console.log('d1044 指导价：迟到默认日期不抢用户选择，未选择保留原默认规则');
})().catch(e=>{console.error(e);process.exitCode=1;});
