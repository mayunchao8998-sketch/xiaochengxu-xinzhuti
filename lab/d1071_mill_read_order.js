// d1071 建龙厂库存（millstock）读取：按现行页面（117d150 原样）核。
// 2026-10-10 对齐：原版断言「旧请求不覆盖新日期、残缺返回标旧并保留」属 Codex 10-07 版 millstock，
// 该版已被 f7009793 有意撤回（闻喜库零差异，依据待用户定 20261004 §32），其乱序保护断言随之撤销，不在此守。
// 现行页面行为：拉到有数据 → 覆盖并取新日期；空数据/抛错 → stale=true，页面保留已有分组不清空。零差异由 d869 守。
const assert=require('assert');const {mkPage}=require('./mpload');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
  const jobs=[];const p=mkPage('pages/millstock/index.js',{call:()=>new Promise((res,rej)=>jobs.push({res,rej}))});
  p.build();const builtN=p.data.groups.reduce((n,g)=>n+g.rows.length,0);assert(builtN>0,'内置兜底数据在');
  p.pull();jobs[0].res({asOf:'2099-01-02',rows:[{cat:'高线',name:'合成规格',stock:1}]});await tick();
  assert.strictEqual(p.data.asOf,'2099-01-02');assert.strictEqual(p.data.stale,false);assert.strictEqual(p.data.groups[0].rows[0].stock,1);
  p.pull();jobs[1].res({rows:[]});await tick();
  assert.strictEqual(p.data.stale,true,'云端空数据标旧');assert.strictEqual(p.data.groups[0].rows[0].stock,1,'空返回不清掉已显示的行');
  p.data.stale=false;p.pull();jobs[2].rej(new Error('x'));await tick();
  assert.strictEqual(p.data.stale,true,'请求失败标旧');assert.strictEqual(p.data.groups[0].rows[0].stock,1);
  console.log('d1071 建龙厂库存：现行页面读取——有数据覆盖，空数据/失败标旧并保留（乱序保护属已撤销版本，不守）');
})().catch(e=>{console.error(e);process.exitCode=1;});
