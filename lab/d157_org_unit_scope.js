// d157 · 按所属单位隔开（2026-09-23 待办 1.7，D9）
// 公司领导看全部；分公司领导只看、只批本单位；库管不隔；新单写业务经理的单位；会签/通知只到本单位领导 + 公司领导；
// 导出、AI 同一套；老单迁移 dry-run / 真写 / 撤销。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const aiData = load('cloudfunctions/ai/data.js');
const mig = load('cloudfunctions/migrateOrgUnit0923/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '电商分公司', TJ = '天津分公司';
const base = { mode: 'out', voided: false, date: '2026-09-20', exported: true, saleSettleStatus: 'settled', todoSealed: false,
  items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }], totalWeight: 10, createTime: new Date() };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'bJ', _openid: 'o-bJ', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: TJ },
    { _id: 'bO', _openid: 'o-bOld', name: '老领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sJ', _openid: 'o-sJ', name: '天津业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TJ },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.orders = [
    Object.assign({ _id: 'oE', code: 'SJTH-E', salesOpenid: 'o-sE', orgUnit: E, party: '电商客户' }, base),
    Object.assign({ _id: 'oJ', code: 'SJTH-J', salesOpenid: 'o-sJ', orgUnit: TJ, party: '天津客户' }, base),
    Object.assign({ _id: 'oIn', code: 'RK-1', mode: 'in', party: '建龙' }, base, { mode: 'in' }),
    { _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }
  ];
  S.plans = [
    { _id: 'pE', schemeCode: 'SH-E', status: 'pending', salesOpenid: 'o-sE', orgUnit: E, customerName: '电商客户', rows: [], totalWeight: 1, createTime: new Date() },
    { _id: 'pJ', schemeCode: 'SH-J', status: 'pending', salesOpenid: 'o-sJ', orgUnit: TJ, customerName: '天津客户', rows: [], totalWeight: 1, createTime: new Date() }
  ];
  S.requests = [
    { _id: 'qE', status: 'pending', kind: 'order', orderId: 'oE', orgUnit: E, _openid: 'o-sE', signers: [{ openid: 'o-bE' }, { openid: 'o-bTop' }], signed: [], createTime: new Date() },
    { _id: 'qJ', status: 'pending', kind: 'order', orderId: 'oJ', orgUnit: TJ, _openid: 'o-sJ', signers: [{ openid: 'o-bJ' }, { openid: 'o-bTop' }], signed: [], createTime: new Date() }
  ];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-1', direction: 'in', status: 'pending_approval', customerOpenid: 'o-g', rows: [], createTime: new Date() }];
  S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.prices = [];
}

(async function () {
  console.log('\n【d157】按所属单位隔开');
  seed();
  console.log('\n① 看：公司领导全部、分公司领导本单位、库管不隔');
  let r = await call('o-bE', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  let codes = (r.data || []).map(o => o.code).sort().join();
  ok(r.ok && codes === 'SJTH-E', '电商领导的流水：只有电商的单（纯入库归公司领导，也看不到）：' + codes);
  r = await call('o-bTop', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok(r.ok && r.data.length === 3, '公司领导的流水：全部 3 张');
  r = await call('o-bOld', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok(r.ok && r.data.length === 3, '老领导没填单位：按公司领导算，看全部（上线当天不变）');
  r = await call('o-k', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok(r.ok && r.data.length === 3, '库管不隔：全部');
  r = await call('o-bE', { action: 'qOrderDoc', id: 'oJ' });
  ok(!r.ok, '电商领导拿天津单的 id 读详情：拒');
  r = await call('o-bE', { action: 'qOrderDoc', id: 'oE' });
  ok(r.ok, '电商领导读本单位的单：能');
  r = await call('o-bE', { action: 'qPlans', status: 'pending' });
  ok(r.ok && r.data.map(p => p.schemeCode).join() === 'SH-E', '待审计划：只有本单位的');
  r = await call('o-bE', { action: 'listRequests', status: 'pending' });
  ok(r.ok && r.data.map(q => q._id).join() === 'qE', '待审申请：只有本单位的');
  r = await call('o-bE', { action: 'qTodo' });
  const planTodo = ((r.data && r.data.mine) || []).find(x => /计划/.test(x.label || '')) || {};
  const reqTodo = ((r.data && r.data.mine) || []).find(x => /改单申请/.test(x.label || '')) || {};
  ok(r.ok && planTodo.n === 1 && reqTodo.n === 1, '待办数：计划 1、改单 1（不含天津的）');

  console.log('\n② 批：只批本单位的；公司领导批全部');
  r = await call('o-bE', { action: 'reviewPlan', id: 'pJ', pass: false, note: '越权' });
  // 2026-09-24 隔离返修单 3：分公司领导碰别单位的单，同一句「无权限或不存在」（不再说「不归你所在的单位」）
  ok(!r.ok && r.msg === '无权限或不存在' && S.plans.find(p => p._id === 'pJ').status === 'pending', '电商领导批天津的计划：拒「无权限或不存在」');
  r = await call('o-bE', { action: 'reviewPlan', id: 'pE', pass: false, note: '本单位驳回' });
  ok(r.ok, '电商领导批本单位的计划：能');
  r = await call('o-bTop', { action: 'reviewPlan', id: 'pJ', pass: false, note: '公司领导驳回' });
  ok(r.ok, '公司领导批天津的计划：能');
  r = await call('o-bE', { action: 'reviewRequest', id: 'qJ', pass: false, note: 'x' });
  ok(!r.ok && r.msg === '无权限或不存在', '电商领导批天津的申请：拒「无权限或不存在」');
  r = await call('o-bE', { action: 'reviewCustStock', id: 'cs1', pass: true });
  ok(!r.ok && r.msg === '无权限或不存在', '客户存货归公司领导范围：分公司领导批不了（读单前就拒，同一句）');
  r = await call('o-bTop', { action: 'reviewCustStock', id: 'cs1', pass: true });
  ok(r.ok, '公司领导批客户存货：能');

  console.log('\n③ 新单写单位；会签只到本单位领导 + 公司领导');
  seed();
  r = await call('o-sE', { action: 'submitPlan', salesManager: '电商业务', customerName: '电商客户', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }] });
  const np = S.plans.find(p => p._id === (r.data && r.data.id));
  ok(r.ok && np && np.orgUnit === E, '业务经理录的计划：写他的单位' + (r.ok ? '' : '：' + r.msg));
  const sent = JSON.stringify(S.__sent || []);
  r = await call('o-g', { action: 'submitPlan', salesManager: '天津业务', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 5, pieces: 2, quotePrice: 3100 }] });
  const gp = S.plans.find(p => p._id === (r.data && r.data.id));
  ok(r.ok && gp && !gp.orgUnit, '客户提的计划：先不写单位' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-sJ', { action: 'confirmPlan', planId: gp._id, projectName: '项目', address: '山西省运城市闻喜县', salesManager: '天津业务',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 5, pieces: 2, quotePrice: 3100 }] });
  ok(r.ok && S.plans.find(p => p._id === gp._id).orgUnit === TJ, '业务经理认领：归认领人的单位' + (r.ok ? '' : '：' + r.msg));
  Object.assign(S.orders.find(o => o._id === 'oE'), { saleSettleStatus: 'none', date: '2026-09-22' });   // 没结算、封账线之后，才能申请作废
  S.requests = S.requests.filter(q => q.orderId !== 'oE');   // 样本里那条待审的先拿掉（一单只许一条待审）
  r = await call('o-sE', { action: 'applyRequest', orderId: 'oE', type: 'void', reason: '演练作废' });
  const nq = S.requests.find(q => q._id === (r.data && r.data.id));
  const sg = nq ? nq.signers.map(x => x.openid).sort().join() : '';
  ok(r.ok && nq.orgUnit === E && sg === ['o-bE', 'o-bOld', 'o-bTop'].sort().join(), '改单申请归单的单位；会签 = 电商领导 + 公司领导（含没填单位的老领导），不含天津领导：' + sg + (r.ok ? '' : r.msg));

  console.log('\n④ 导出、AI 同一套');
  as('o-bE');
  r = await ex.main({ type: 'salebill', orderId: 'oJ' });
  ok(!r.ok && r.msg === '无权限或不存在', '电商领导导天津单的销售结算单：拒「无权限或不存在」');
  const ao = await aiData.scopedOrders({ role: 'boss', orgUnit: E, _openid: 'o-bE' });
  ok(ao.map(o => o._id).sort().join() === 'oE', 'AI 取数：电商领导只有本单位的单');
  const at = await aiData.scopedOrders({ role: 'boss', orgUnit: '公司领导', _openid: 'o-bTop' });
  ok(at.length === S.orders.length, 'AI 取数：公司领导全部');

  console.log('\n⑤ 老单迁移（依赖 0.9 已补 salesOpenid）');
  seed();
  S.orders.push(Object.assign({ _id: 'old1', code: 'SJTH-OLD1', salesOpenid: 'o-sE' }, base),
                Object.assign({ _id: 'old2', code: 'SJTH-OLD2', salesOpenid: 'o-nobody' }, base),
                Object.assign({ _id: 'old3', code: 'SJTH-OLD3', salesOpenid: 'o-sX' }, base));
  S.users.push({ _id: 'sX', _openid: 'o-sX', name: '没单位业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '' });
  S.plans.push({ _id: 'oldp', schemeCode: 'SH-OLD', status: 'pending', salesOpenid: 'o-sJ', rows: [] });
  S.requests.push({ _id: 'oldq', status: 'pending', kind: 'order', orderId: 'old1' });
  as('o-bTop');
  r = await mig.main({});
  ok(!r.ok && /控制台/.test(r.msg), '小程序里调：拒');
  as('');
  r = await mig.main({});
  const rp = r.report || {};
  ok(r.ok && rp.mode === 'dry-run' && rp.willFix === 2 && !S.orders.find(o => o._id === 'old1').orgUnit, 'dry-run：能补 2 条（old1、老计划），一个字没写');
  ok(rp.skip.userNotFound.some(x => /OLD2/.test(x)) && rp.skip.noUnit.some(x => /OLD3/.test(x)) && rp.noSales >= 1, '查不到人、业务经理没填单位的列清单；纯入库没业务经理不动');
  r = await mig.main({ key: 'MIG-UNIT-GO' });
  ok(r.ok && S.orders.find(o => o._id === 'old1').orgUnit === E && S.orders.find(o => o._id === 'old1').orgUnitFrom === 'sales' && S.plans.find(p => p._id === 'oldp').orgUnit === TJ, '真写：按业务经理单位补上，带可撤标记');
  ok(S.orders.find(o => o._id === 'oE').orgUnitFrom === undefined, '本来有单位的不动');
  ok(S.requests.find(q => q._id === 'oldq').orgUnit === E, '待审申请按它挂的单补');
  r = await mig.main({ key: 'MIG-UNIT-UNDO' });
  ok(r.ok && !S.orders.find(o => o._id === 'old1').orgUnit && S.orders.find(o => o._id === 'oE').orgUnit === E, '撤销：只撤迁移写的');

  console.log(bad ? ('\n❌ d157 有 ' + bad + ' 处不对') : '\n✅ d157 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
