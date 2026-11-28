'use strict';
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert');
const file=require.resolve('../cloudfunctions/api/weeklyreport');
const cases=[
 ['不启用跨期归属', "attribution: 'booking', asOf:", 'asOf:', './d611_weekly_booking'],
 ['丢公共入库（先按单位过滤再算在库，10-10 K-2）', 'const pool = PRICE.stockLayers(orders, prices, cutDay, bk), values = PRICE.stockShape(pool);', 'const pool = PRICE.stockLayers(scoped, prices, cutDay, bk), values = PRICE.stockShape(pool);', './d614_weekly_unit_inventory'],
 ['额度已用夹带别单位采购', ': toCents(PRICE.fundUsed(scoped, prices, bk)), overF', ': toCents(PRICE.fundUsed(orders, prices, bk)), overF', './d614_weekly_unit_inventory'],
 ['遗漏直发', 'R.outs.concat(R.direct).filter', 'R.outs.filter', './d615_weekly_direct'],
 ['丢资金成本', "['fundingFen', 'okFundFen']", "['fundingFen', 'okCogsFen']", './d611_weekly_booking'],
 ['漏负数批次轨迹', 'if (event.okMilli !== 0)', 'if (event.okMilli > 0)', './d611_weekly_booking'],
 ['单位下发原始快照', 'function projectUnit(doc) {', 'function projectUnit(doc) { return doc;', './d601_weeklyreport_access']
];
async function main(){
 let good=0;
 for(const [name,from,to,test] of cases){
  const testFile=require.resolve(test),original=Module._extensions['.js'];let hit=false,red=false;
  delete require.cache[file];delete require.cache[testFile];
  Module._extensions['.js']=function(m,f){if(f!==file)return original(m,f);const text=fs.readFileSync(f,'utf8');assert(text.includes(from),'ANCHOR_MISSING');hit=true;m._compile(text.replace(from,to),f);};
  try{const run=require(testFile);if(typeof run==='function')await run();}catch(err){red=true;console.log('RED',name,err.message);}
  finally{Module._extensions['.js']=original;delete require.cache[file];delete require.cache[testFile];}
  assert(hit&&red,name+'必须命中且变红');good++;
 }
 console.log('d616：反证通过'+good+'、失败0');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
