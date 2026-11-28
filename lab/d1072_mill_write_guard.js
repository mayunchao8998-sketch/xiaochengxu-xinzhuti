// d1072 建龙厂库存（millstock）写入守卫：按现行页面（117d150 原样）核。
// 2026-10-10 对齐：原版断言「只读角色 openImport 不开半屏、写入中 closeImport/cancelOcr 不关」属 Codex 10-07 版，
// 已被 f7009793 有意撤回（闻喜库零差异，依据待用户定 20261004 §32），不在此守。
// 现行页面守卫：canWrite 按岗位（采购/运维）；doImport 忙态不重入；无日期不让导；confirmMill 忙态不重入。零差异由 d869 守。
const assert=require('assert');const {mkPage}=require('./mpload');
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
  const calls=[];
  const mk=()=>mkPage('pages/millstock/index.js',{call:async(a,d)=>{calls.push([a,d]);return {};}});
  // 没带日期：不提交
  let p=mk();p.data.impText='盘螺Φ6 123';p.doImport();await tick();
  assert(/日期/.test(p.data.impErr),'没有日期不让导');assert.strictEqual(p.data.importing,false);
  // 忙态不重入
  p=mk();p.data.impText='9.18\n盘螺Φ6 123';p.data.importing=true;const n0=calls.length;p.doImport();await tick();
  assert.strictEqual(calls.length,n0,'importing 时 doImport 不再发请求');
  p.data.ocrBusy=true;p.data.ocrRows=[{cat:'盘螺',name:'盘螺Φ6',multi:false,stock:1}];p.confirmMill();await tick();
  assert.strictEqual(calls.length,n0,'ocrBusy 时 confirmMill 不再发请求');
  // 岗位：采购/运维可写，其余不可写（onLoad 按 isPurchase）
  for(const [r,want] of [['purchase',true],['admin',true],['keeper',false],['boss',false]]){
    wx._store={};wx.setStorageSync('user_role',r);p=mk();
    p.onLoad();assert.strictEqual(p.data.canWrite,want,r+' canWrite');
  }
  console.log('d1072 建龙厂库存：现行页面写入守卫——岗位、无日期、忙态不重入（只读开半屏/写入中关闭属已撤销版本，不守）');
})().catch(e=>{console.error(e);process.exitCode=1;});
