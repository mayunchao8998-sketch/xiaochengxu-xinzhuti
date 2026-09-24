// 2026-09-11：看板金额（万）改成三位小数显示，断言跟着改（数本身没变）
// 演练六：直发那句说明用的是哪个数、什么时候该出现
const { mkPage } = require('./mpload'); const { u } = require('./mpreq'); const P = u('utils/price.js');
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};
const FL=4800000;
const ITEMS=[{diameter:20,category:'螺纹钢',mill:3025,net:3400}];
const PR=[{date:'2026-08-05',spread:0,createTime:'2026-08-05T01:00:00Z',items:ITEMS}];
let OD=[], SALE=[];
// 看板改走 qBoot 一次取齐（2026-08-30），桩用同一份数据组装
const ST={specAgg:[],monAgg:[],saleAgg:SALE,missTotal:0,pendTotal:0,unbilledTotal:0,recent:[]};
const h={ call: async(a)=> a==='qBoot' ? { stock:ST, orders:JSON.parse(JSON.stringify(OD)), prices:PR, config:{fundLimit:FL} }
  : a==='qStock' ? ST
  : a==='qPrices'?PR : a==='qOrders'?JSON.parse(JSON.stringify(OD)) : a==='getConfig'?{fundLimit:FL} : {},
  loadPriced: async()=>({orders:JSON.parse(JSON.stringify(OD)),prices:P.expandPrices(PR)}) };
const pg=mkPage('pages/stock/index.js',h);

(async()=>{
console.log('\n【演练六】直发说明文案取数');

// ① 没有直发
OD=[{_id:'i1',mode:'in',date:'2026-08-10',items:[{spec:'Φ20×12000',weight:100}]}];
await new Promise(r=>pg.load(r));
ok(pg.data.fund.hasDirectAll === false, '无直发时那句不显示');

// ② 直发 50 吨，全部未回款
OD.push({_id:'d1',mode:'direct',date:'2026-08-11',items:[{spec:'Φ20×12000',weight:50}],payStatus:'unpaid'});
await new Promise(r=>pg.load(r));
let f=pg.data.fund;
console.log('  直发全额 '+f.directAll+' 万　未回款 '+f.direct+' 万　牌上显示 '+f.directAll);
ok(f.hasDirectAll===true, '有直发就显示');
ok(f.directAll==='15.125', '直发全额 = 50×3025 = 151,250 → 15.13：'+f.directAll);
ok(f.direct==='15.125', '未回款也是 15.13（全部没回）');

// ③ 再直发 30 吨，这一车款到发货（已回款）
OD.push({_id:'d2',mode:'direct',date:'2026-08-12',items:[{spec:'Φ20×12000',weight:30}],payStatus:'paid'});
await new Promise(r=>pg.load(r));
f=pg.data.fund;
console.log('  直发全额 '+f.directAll+' 万　未回款 '+f.direct+' 万');
ok(f.directAll==='24.200', '直发全额 = 80×3025 = 242,000 → 24.20：'+f.directAll);
ok(f.direct==='15.125', '未回款仍是 15.13（第二车已回款）：'+f.direct);
ok(f.used==='54.450', '已用含直发全额 = (100+80)×3025 = 544,500 → 54.45：'+f.used);

// ④ 直发全部回款 —— 说明必须还在（额度照扣，卖掉不还）
OD[1].payStatus='paid';
await new Promise(r=>pg.load(r));
f=pg.data.fund;
console.log('  直发全额 '+f.directAll+' 万　未回款 '+f.direct+' 万　hasDirect='+f.hasDirect+' hasDirectAll='+f.hasDirectAll);
ok(f.hasDirectAll===true, '直发全部回款后，那句说明仍然显示（这是修掉的 bug）');
ok(f.hasDirect===false, '「尚未回款」的尾巴自动收起');
ok(f.directAll==='24.200', '牌上和说明里都还是 24.20 万');
ok(f.used==='54.450', '已用一分不少：'+f.used);

console.log('\n  ——— 演练六结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
