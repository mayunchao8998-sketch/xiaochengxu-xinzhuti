// 演练二：确认导出提货申请单 → 留痕；补车辆信息 → 单独一条
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

S.users = [
  { _id:'u1', _openid:'o-ma', name:'马超', role:'boss', status:'active' },
  { _id:'u3', _openid:'o-k',  name:'张库管', role:'keeper', status:'active', orgUnit: '贸易分公司' },
  { _id:'u6', _openid:'o-s',  name:'王业务', role:'sales',  status:'active', orgUnit: '贸易分公司' },
];
S.prices=[]; S.orders = [require('./seedstock').order()]; S.requests=[]; S.plans=[]; S.counters=[];

(async () => {
console.log('\n【演练二】导出提货申请单 · 留痕');
let r = await call('o-s', { action:'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode:'SH-202608-03', customerName:'西安五创万鑫供应链管理有限公司',
  delivery:'self', rows:[{ cat:'螺纹钢', spec:'Φ16×12000', grade:'HRB400E', weight:28, quotePrice:3500 }] });
const planId = r.data.id;
r = await call('o-ma', { action:'reviewPlan', id: planId, pass:true });
ok(r.ok, '计划已批准，单号 ' + (r.data && r.data.code));

// 首次：填车辆信息 + 确认导出
r = await call('o-k', { action:'markPlanExported', id: planId,
  rows:[{ truck:'晋M05377D', driver:'张仁贵', driverPhone:'13850000005', driverIdNo:'142729199001013917' }] });
console.log('  确认导出:', JSON.stringify(r).slice(0,140));
let lg = S.orders[1].logs;
lg.forEach((x,i)=>console.log('   ['+i+']', x.act, '|', x.by, '|', (x.note||'').slice(0,60), '|', x.sign||''));
const exp = lg.find(x=>x.act === '确认导出提货申请单');
ok(!!exp, '有「确认导出提货申请单」日志');
ok(exp && /马超 批准/.test(exp.note||''), '导出日志写明谁批准的：' + (exp&&exp.note));
ok(exp && /JH-\d{6}-\d{3}/.test(exp.note||''), '导出日志带计划编号（系统发的 JH 号，客户号 SH-202608-03 存 extCode）：' + (exp&&exp.note));
ok(S.plans[0].extCode === 'SH-202608-03' && /^JH-\d{6}-001$/.test(S.plans[0].schemeCode), '计划编号系统发 ' + S.plans[0].schemeCode + '，客户编号存 extCode ' + S.plans[0].extCode);

// 第三次：再点一次导出，不应重复记一条
const n0 = S.orders[1].logs.length;
r = await call('o-k', { action:'markPlanExported', id: planId,
  rows:[{ truck:'晋M05377D', driver:'张仁贵', driverPhone:'13850000005', driverIdNo:'142729199001013917' }] });
ok(S.orders[1].logs.length === n0, '重复点导出不重复记账（'+n0+'→'+S.orders[1].logs.length+'）');

// 第四次：改了车辆信息 → 补车辆信息应记一条
r = await call('o-k', { action:'markPlanExported', id: planId,
  rows:[{ truck:'晋M06865D', driver:'李平安', driverPhone:'13850000013', driverIdNo:'142729199001013933' }] });
const last = S.orders[1].logs[S.orders[1].logs.length-1];
console.log('  改车后:', JSON.stringify(last));
ok(last.act === '补车辆信息', '改车辆信息单独记一条');

console.log('\n  ——— 演练二结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
