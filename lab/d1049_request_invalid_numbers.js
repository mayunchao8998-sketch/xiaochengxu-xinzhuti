const assert=require('assert');const {mkPage}=require('./mpload');
for(const patch of [{weight:'Infinity'},{pieces:'Infinity'},{salePrice:'Infinity'},{pieces:'-1'},{pieces:'1.2'},{salePrice:'-1'}]){
 const p=mkPage('pages/request/index.js',{});p._origin={mode:'out',items:[{spec:'测试规格',weight:1,pieces:1,salePrice:3000}]};Object.assign(p.data,{f:{},items:[{spec:'测试规格',weight:'1.000',pieces:'1',salePrice:'3000',...patch}]});
 p.calc();assert(!/Infinity|NaN/.test(p.data.totalWeight+' '+p.data.totalPieces),'汇总不可印非有限数');assert.strictEqual(p.buildChanges(),null,'非法数量/单价不能生成提交体 '+JSON.stringify(patch));
}
const p=mkPage('pages/request/index.js',{});Object.assign(p.data,{items:[{weight:'0.100',pieces:'2'},{weight:'0.200',pieces:'3'}]});p.calc();assert.strictEqual(p.data.totalWeight,'0.300');assert.strictEqual(p.data.totalPieces,5);
console.log('d1049 申请数量：非有限数/负件/小数件/负价不生成提交体，手算0.300吨5件');
