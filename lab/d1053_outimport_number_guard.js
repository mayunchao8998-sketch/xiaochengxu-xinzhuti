const assert=require('assert');const {mkPage}=require('./mpload');
for(const patch of [{weight:'Infinity'},{salePrice:'Infinity'},{pieces:'-1'},{pieces:'1.2'},{pieces:'Infinity'}]){
 const writes=[];const p=mkPage('pages/outimport/index.js',{call:async(...a)=>writes.push(a)});Object.assign(p.data,{step:'preview',head:{date:'2026-10-09',party:'合成单位'},projectName:'合成项目',address:'合成地址',salesManager:'合成业务经理',rows:[{spec:'Φ25×9000',weight:'1.000',pieces:'40',salePrice:'3000',...patch}]});
 p.confirm();assert.strictEqual(p.data.busy,false,'非法数字不能开始提交 '+JSON.stringify(patch));assert(p.data.error);assert.strictEqual(writes.length,0);
 p.recalcStat();assert(!/NaN|Infinity/.test(p.data.stat.weight+' '+p.data.stat.pieces));
}
const p=mkPage('pages/outimport/index.js',{});p._intentId='synthetic-old';p._reset();assert.strictEqual(p._intentId,'','重新选文件清旧业务意图，下一份不沿用');
console.log('d1053 出库导入：非有限吨价/非法件数不发提交，重选不继承旧意图');
