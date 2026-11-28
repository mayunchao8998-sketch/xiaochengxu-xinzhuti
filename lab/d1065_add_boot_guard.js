const assert=require('assert');const {mkPage}=require('./mpload');
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{for(const bad of [null,{}, {salesHero:{tons:'1.000',cars:1,clients:1}}]){const p=mkPage('pages/add/index.js',{call:async()=>bad});p.data.isSalesView=true;p.loadBoot();await tick();assert.strictEqual(p.data.bootErr,true,'残缺不能冒充成功/零');assert.strictEqual(p.data.bootLoading,false);}
const jobs=[];const p=mkPage('pages/add/index.js',{call:()=>new Promise(r=>jobs.push(r))});p.data.isSalesView=true;
p.loadBoot();p.loadBoot();const valid=n=>({salesHero:{tons:n,cars:1,clients:1},salesTodo:{mine:[]},salesRecent:[]});jobs[1](valid('2.000'));await tick();jobs[0](valid('1.000'));await tick();assert.strictEqual(p.data.heroTons,'2.000');assert.strictEqual(p.data.bootErr,false);assert.strictEqual(p.data.bootLoading,false);
console.log('d1065 入库业务视角：缺字段不是0、加载收敛、旧请求不得覆盖新数');
})().catch(e=>{console.error(e);process.exitCode=1;});
