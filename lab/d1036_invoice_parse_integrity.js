// 残缺解析结果不能用 ||0 伪装三方对平，并触发自动核销。
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
function make(component){let p;vm.runInNewContext(fs.readFileSync(path.join(__dirname,component?'../miniprogram/pages/add-tool/sheets/invoice-sheet/index.js':'../miniprogram/pages/invoice/index.js'),'utf8'),{
 Page:x=>{p=x;},Component:x=>{p={data:x.data,...x.methods};},wx:{},console,
 require:n=>n.endsWith('/fmt.js')?{money:x=>Number(x).toFixed(2)}:n.endsWith('/specs.js')?{specShort:x=>x}:n.endsWith('/invoiceCheck.js')?require('../miniprogram/utils/invoiceCheck.js'):n.endsWith('/invoiceState.js')?require('../miniprogram/utils/invoiceState.js'):{}
 });p.setData=d=>Object.assign(p.data,d);p.data.canWrite=true;p._fileID='synthetic-file';let writes=0;p.doApply=()=>{writes++;};return {p,writes:()=>writes};}
const good=()=>({ok:true,result:{checks:{lineVsMeta:0,lineTaxVsMeta:0,metaVsHandover:0,invoiceNoMatch:true},totals:{invInc:6000,stInc:6000,dInc:0},invoices:[{no:'synthetic',inc:6000,tax:690}],rows:[],diffCount:0}});
for(const component of [false,true]){
 for(const edit of [r=>{delete r.result;},r=>{delete r.result.checks.lineTaxVsMeta;},r=>{r.result.totals.dInc=NaN;},r=>{r.result.invoices=null;},r=>{delete r.result.checks.invoiceNoMatch;}]){
  const a=make(component),r=good();edit(r);a.p.render(r);assert.strictEqual(a.writes(),0,'不完整解析不得自动核销');assert(a.p.data.error,'不完整解析必须显式报错');assert.notStrictEqual(a.p.data.verdict,'ok');
 }
 const b=make(component);b.p.render(good());assert.strictEqual(b.writes(),1,'完整且对平，按原流程自动核销');
 const c=make(component),r=good();r.result.checks.invoiceNoMatch=false;c.p.render(r);assert.strictEqual(c.writes(),0);assert.strictEqual(c.p.data.verdict,'warn','票号对不上仍为差异，不是读取失败');
}
console.log('d1036：页面和半屏均拒绝残缺/NaN解析，不冒充对平；完整原路径及真实差异保留');
