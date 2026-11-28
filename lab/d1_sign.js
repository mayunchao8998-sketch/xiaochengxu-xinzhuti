// 演练一：从客户提计划 → 领导批 → 库管改单 → 会签 → 导出，全程看留痕
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id:'u1', _openid:'o-ma',  name:'马超',  role:'boss',   status:'active', account:'ma' },
  { _id:'u2', _openid:'o-wang',name:'王总',  role:'boss',   status:'active', account:'wang' },
  { _id:'u3', _openid:'o-k',   name:'张库管',role:'keeper', status:'active', orgUnit: '贸易分公司', account:'k' },
  { _id:'u6', _openid:'o-s',   name:'王业务',role:'sales',  status:'active', orgUnit: '贸易分公司', account:'s' },
  { _id:'u4', _openid:'o-adm', name:'运维',  role:'admin',  status:'active', account:'myc5240552' },
  { _id:'u5', _openid:'o-g',   name:'西安五创万鑫供应链管理有限公司', role:'guest', status:'active', account:'g' },
];
S.prices = []; S.orders = [require('./seedstock').order()]; S.requests = []; S.plans = []; S.counters = [];

(async () => {
console.log('\n【演练一】审批留痕 · 真实业务流');

// 1 客户提需用计划
let r = await call('o-g', { action:'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode:'SH-X', customerName:'西安五创万鑫供应链管理有限公司',
  rows:[{ cat:'螺纹钢', spec:'Φ20×12000', weight:30 }] });
console.log('  客户试提计划:', JSON.stringify(r).slice(0,120));
ok(!r.ok, '客户不能提计划（铁律）');
r = await call('o-s', { action:'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode:'SH-202608-02', customerName:'西安五创万鑫供应链管理有限公司',
  delivery:'self',
  rows:[{ cat:'螺纹钢', spec:'Φ20×12000', grade:'HRB400E', weight:30, quotePrice:3400 }] });
console.log('  业务经理提计划:', JSON.stringify(r).slice(0,160));
ok(r.ok, '业务经理可以提计划');
const planId = (r.data && (r.data.id || r.data._id)) || (S.plans[0] && S.plans[0]._id);

// 1b 库管不能替客户提？（铁律：客户不能提交计划，只有库管）—— 复核实际口径
console.log('  当前 plans 条数:', S.plans.length, ' 提交人:', S.plans[0] && S.plans[0].byName);

// 2 领导批准计划 → 生成出库单，日志要有「审批：马超」
r = await call('o-ma', { action:'reviewPlan', id: planId, pass:true, note:'按此执行' });
console.log('  批计划:', JSON.stringify(r).slice(0,160));
const ord = S.orders[1];
if (ord) {
  const lg = ord.logs && ord.logs[0];
  console.log('  建单日志:', JSON.stringify(lg));
  ok(lg && lg.act === '需用计划批准生成', '批准生成日志存在');
  ok(lg && lg.sign === '审批：马超', 'sign = 审批：马超');
  ok(lg && /批注：按此执行/.test(lg.note||''), '批注入痕');
} else { ok(false, '应生成单据'); }

const orderId = ord && ord._id;

// 3 库管申请改单
as('o-k');
r = await call('o-k', { action:'applyRequest', orderId: orderId, type:'edit',
  reason:'客户换车', changes:{ fields:{ truck:'晋M06865D' } } });
console.log('  申请改单:', JSON.stringify(r).slice(0,160));
const reqId = S.requests[0] && S.requests[0]._id;
console.log('  会签名单:', JSON.stringify((S.requests[0]||{}).signers));

// 4 马超一个人批 → 直接落地（2026-09-03 用户改规则：任一领导签了就算过，不再等签齐）。
//   改规则之前这里验的是「第一票只是中间票」，那是旧期望，不是代码错。
r = await call('o-ma', { action:'reviewRequest', id: reqId, pass:true });
console.log('  马超批:', JSON.stringify(r).slice(0,160));
let logs = S.orders[1].logs;
const fin = logs[logs.length-1];
console.log('  落地日志:', JSON.stringify(fin));
ok(!(r.data && r.data.pending), '不再有「等其他领导」的中间态');
ok(/会签：马超/.test(fin.sign||''), '落地 sign 记了是马超签的：'+fin.sign);
// 日志只写谁签的，不点名谁没签（2026-09-03 用户定）；名单和票在 requests 里留底
ok((fin.sign||'').indexOf('未签') < 0, '落地 sign 不写谁没签：'+fin.sign);
ok((S.requests[0].signers||[]).length === 2, 'signers 全名单仍留在 requests 里');
ok(S.requests[0].status === 'approved', '申请已批准');
ok(S.orders[1].truck === '晋M06865D', '车号真的改了：'+S.orders[1].truck);

// 5 王总事后再点同一条 → 已处理，不能重复落地
r = await call('o-wang', { action:'reviewRequest', id: reqId, pass:true });
ok(r.ok === false, '王总再点被挡：'+(r.msg||''));

// 6 再提一条作废申请 → 马超驳回
r = await call('o-k', { action:'applyRequest', orderId: orderId, type:'void', reason:'重复登记' });
const reqId2 = S.requests.find(x=>x.type==='void')._id;
r = await call('o-ma', { action:'reviewRequest', id: reqId2, pass:false, note:'先核实磅单再说' });
console.log('  驳回:', JSON.stringify(r).slice(0,120));
logs = S.orders[1].logs;
const rej = logs[logs.length-1];
console.log('  驳回日志:', JSON.stringify(rej));
ok(rej.act === '驳回申请' && rej.by === '马超', '驳回记了谁驳的');

// 7 运维越权执行一条 → sign 要写「运维 X 执行（无会签记录）」
r = await call('o-k', { action:'applyRequest', orderId: orderId, type:'void', reason:'再试一次' });
const reqId3 = S.requests.filter(x=>x.status==='pending')[0]._id;
r = await call('o-adm', { action:'reviewRequest', id: reqId3, pass:true });
console.log('  运维执行:', JSON.stringify(r).slice(0,120));
logs = S.orders[1].logs;
const adm = logs[logs.length-1];
console.log('  运维日志:', JSON.stringify(adm));
ok(/运维/.test(adm.sign||''), '运维越权留痕：'+adm.sign);

console.log('\n  ——— 演练一结果：' + (bad ? bad + ' 处不通过' : '全通过'));
process.exit(bad ? 1 : 0);
})().catch(e => { console.error('崩了：', e); process.exit(2); });
