// 2026-09-11：看板金额（万）改成三位小数显示，断言跟着改（数本身没变）
// 演练五：预付额度页改额度 → 权限 + 看板即时跟随
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

S.users = [
  { _id:'u1', _openid:'o-ma', name:'马超', role:'boss', status:'active' },
  { _id:'u3', _openid:'o-k',  name:'张库管', role:'keeper', status:'active' },
  { _id:'u5', _openid:'o-g',  name:'某客户', role:'guest', status:'active' },
];
S.orders=[]; S.prices=[]; S.requests=[]; S.plans=[]; S.counters=[]; S.millstock=[];

(async()=>{
console.log('\n【演练五】预付额度设置');
let r = await call('o-ma', { action:'getConfig' });
console.log('  初始 getConfig:', JSON.stringify(r).slice(0,140));
ok(r.ok, '领导可读配置');
const init = r.data && r.data.fundLimit;
ok(Number(init) === 4800000 || !init, '默认 480 万（或空走前端兜底）：'+init);

r = await call('o-k', { action:'setFundLimit', fundLimit: 6000000 });
console.log('  库管改额度:', JSON.stringify(r).slice(0,120));
ok(!r.ok, '库管不能改预付额度');

r = await call('o-g', { action:'setFundLimit', fundLimit: 6000000 });
ok(!r.ok, '客户不能改预付额度');

r = await call('o-ma', { action:'setFundLimit', fundLimit: 6000000 });
console.log('  领导改额度:', JSON.stringify(r).slice(0,160));
ok(r.ok, '领导可以改');

r = await call('o-ma', { action:'getConfig' });
console.log('  改后 getConfig:', JSON.stringify(r).slice(0,180));
ok(r.data && Number(r.data.fundLimit) === 6000000, '读回 600 万：'+(r.data&&r.data.fundLimit));
ok(r.data && /(^| · )马超$/.test(r.data.byName), '记了是谁改的（1.10 起「单位 · 姓名」）：'+(r.data&&r.data.byName));

// 非法值
for (const v of [0, -100, 'abc']) {
  const rr = await call('o-ma', { action:'setFundLimit', fundLimit: v });
  ok(!rr.ok, '拒绝非法额度 '+JSON.stringify(v)+'：'+(rr.msg||''));
}

// 看板跟随：600 万额度下，进 500 吨
const { mkPage } = require('./mpload'); const { u } = require('./mpreq'); const P = u('utils/price.js');
const ITEMS=[{ diameter:20, category:'螺纹钢', mill:3025, net:3400 }];
const PR=[{ date:'2026-08-05', spread:0, createTime:'2026-08-05T01:00:00Z', items:ITEMS }];
const OD=[{ _id:'i1', mode:'in', date:'2026-08-10', items:[{ spec:'Φ20×12000', weight:500 }] }];
// 看板改走 qBoot 一次取齐（2026-08-30 查卡顿时改的），桩用同一份数据组装
const ST = { specAgg:[{_id:'Φ20×12000',inW:500,outW:0,inP:0,outP:0}], monAgg:[], saleAgg:[],
             missTotal:0, pendTotal:0, unbilledTotal:0, recent:[] };
const h = { call: async(a)=> a==='qBoot' ? { stock: ST, orders: OD, prices: PR, config:{ fundLimit: 6000000 } }
  : a==='qStock' ? ST
  : a==='qPrices' ? PR : a==='qOrders' ? OD : a==='getConfig' ? { fundLimit: 6000000 } : {},
  loadPriced: async()=>({ orders:OD, prices:P.expandPrices(PR) }) };
const pg = mkPage('pages/stock/index.js', h);
await new Promise(res=>pg.load(res));
console.log('  看板（600 万额度）:', '已预付 '+pg.data.fund.limit+' 万  已用 '+pg.data.fund.used+' 万  可用 '+pg.data.fund.avail+' 万  '+pg.data.fund.pct+'%');
ok(pg.data.fund.limit === '600.000', '看板已预付跟到 600 万');
ok(pg.data.fund.avail === '448.750', '可用 = 600 − 151.25 = 448.75：'+pg.data.fund.avail);
ok(pg.data.fund.pct === 25, '使用率按新额度算 = 25%：'+pg.data.fund.pct);

console.log('\n  ——— 演练五结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
