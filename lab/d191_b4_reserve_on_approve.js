// d191 · 2026-09-23 返修 B4（用户定·改口径）：库存在**领导审批完**才核减（锁货锁价批准即扣），**不是提了计划就扣**。
// ① 两张计划都能提（提交对照「结存 − 已锁」，待批的不再占货）；② 先批的扣走库存，后批的审批时再核、不够就拦，
//    拦的话说清哪个规格差多少吨；③ 一键「退回」：原因由服务端按此刻库存重算差额自动写，状态 rejected，
//    提交人「我的计划」看到已退回 + 原因，领导待审列表里没了它；④ 锁货批准即扣：之后提计划对照「结存 − 已锁」；
//    ⑤ 库存够了再点退回 → 拦（该直接批）；直发不走库存
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const SPEC = 'Φ20×12000';

(async () => {
  console.log('\n【d191】B4 审批完才核减库存');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 15, pieces: 0 }], totalWeight: 15 }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
  const sub = (w, extra) => call('o-s', Object.assign({ action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23',
    trucks: [{ truckNo: '晋A0000' + Math.round(w), driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] }] }, extra || {}));

  console.log('\n① 两张都能提（待批的不占货）');
  let r = await sub(10); const A = r.data && r.data.id;
  ok(r.ok, '计划 A 10 吨：提交成功（结存 15）' + (r.ok ? '' : '：' + r.msg));
  r = await sub(10.5); const B = r.data && r.data.id;
  ok(r.ok, '★ 计划 B 10.5 吨：也能提（A 还没批，不占货——原来这里就被拦）' + (r.ok ? '' : '：' + r.msg));

  console.log('\n② 先批的扣走，后批的审批时再核');
  r = await call('o-b', { action: 'reviewPlan', id: A, pass: true });
  ok(r.ok, '批 A：通过（批完当场建出库单扣库存）' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-b', { action: 'reviewPlan', id: B, pass: true });
  ok(!r.ok && /库存不够/.test(r.msg) && /差 5\.500 吨/.test(r.msg), '批 B：拦住，说清差多少（' + r.msg + '）');
  ok(S.plans.find(p => p._id === B).status === 'pending', '拦住时 B 还是待审批，没动');

  console.log('\n③ 一键退回');
  const todoN = async who => { const t = await call(who, { action: 'qTodo' }); return (t.data && (t.data.total != null ? t.data.total : (t.data.mine || []).reduce((a, x) => a + (x.n || 0), 0))) || 0; };
  const bossBefore = await todoN('o-b');
  r = await call('o-b', { action: 'reviewPlan', id: B, pass: false, returnShort: true, note: '先提 5 吨' });
  const pb = S.plans.find(p => p._id === B);
  ok(r.ok && pb.status === 'rejected', '退回成功，B 变「已退回」' + (r.ok ? '' : '：' + r.msg));
  ok(/^库存不足：Φ20×12000 差 5\.500 吨（可用 5\.000 吨）。改吨数后重新提交　领导补充：先提 5 吨$/.test(pb.reviewNote || ''), '退回原因：服务端自动写差额（可用多少）在前，领导补的一句接在后面：' + pb.reviewNote);
  ok((await todoN('o-b')) < bossBefore, '领导待办当场少了这一张（' + bossBefore + ' → ' + (await todoN('o-b')) + '）');
  r = await call('o-s', { action: 'myPlans' });
  const mine = (r.data || []).find(p => String(p._id) === String(B)) || {};
  ok(r.ok && mine.status === 'rejected', '提交人「我的计划」：B 已退回');
  r = await call('o-b', { action: 'qPlans', status: 'pending' });
  ok(r.ok && !(r.data || []).some(p => String(p._id) === String(B)), '领导待审列表里没有 B 了');

  console.log('\n③b 提交人改吨数重提 → 批准');
  r = await call('o-s', { action: 'resubmitPlan', planId: B, trucks: [{ truckNo: '晋A00011', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 5, quotePrice: 3300 }] }] });
  const pb2 = S.plans.find(p => p._id === B);
  ok(r.ok && pb2.status === 'pending' && pb2.totalWeight === 5 && !pb2.reviewNote, '改成 5 吨重提：回到待领导审批，退回原因清掉' + (r.ok ? '' : '：' + r.msg));
  ok((pb2.logs || []).some(l => /改后重新提交/.test(l.act || '') && /上次退回：库存不足/.test(l.note || '')), '操作记录记了「改后重新提交」和上次退回原因');
  r = await call('o-b', { action: 'qPlans', status: 'pending' });
  ok(r.ok && (r.data || []).some(p => String(p._id) === String(B)), '领导待审列表里又有它了');
  r = await call('o-b', { action: 'reviewPlan', id: B, pass: true });
  ok(r.ok, '领导批准通过（结存 5 刚好够）' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-g', { action: 'resubmitPlan', planId: A, rows: [] });
  ok(!r.ok, '别家 / 没被退回的计划不能重提：' + r.msg);

  console.log('\n④ 锁货锁价批准即扣');
  S.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', date: '2026-09-02', voided: false, items: [{ spec: SPEC, weight: 10, pieces: 0 }], totalWeight: 10 });   // 结存 = 15 + 10 − 10 − 5 = 10
  r = await sub(6, { lockMode: true }); const C = r.data && r.data.id;
  ok(r.ok, '锁价计划 C 6 吨：提交成功' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-b', { action: 'reviewPlan', id: C, pass: true });
  ok(r.ok && S.plans.find(p => p._id === C).status === 'locked', '批 C：锁定（批准即占 6 吨）' + (r.ok ? '' : '：' + r.msg));
  r = await sub(5);
  ok(!r.ok && /可用 4 吨/.test(r.msg) && /差 1\.000 吨/.test(r.msg), '再提 5 吨：对照「结存 10 − 已锁 6 = 4」拦住并说差额（' + r.msg + '）');
  r = await sub(4);
  ok(r.ok, '提 4 吨：刚好够，能提');
  as('o-g'); r = await api.main({ action: 'qGuestStock' });
  const gs = (r.data && r.data.specs || []).find(x => x.spec === SPEC);
  ok(r.ok && gs && Math.abs(gs.left - 4) < 0.001, '客户看到的可用 = 结存 − 已锁（待批那张 4 吨不扣）：' + (gs && gs.left));

  console.log('\n④b 撤锁 / 锁满 3 天退回：已锁的吨数当场加回');
  S.plans.find(p => p._id === C).status = 'canceled';   // 与 expireLocks / 撤锁批准落库的状态一致（锁满 3 天退回 = canceled + lockExpired）
  as('o-g'); r = await api.main({ action: 'qGuestStock' });
  const gs2 = (r.data && r.data.specs || []).find(x => x.spec === SPEC);
  ok(r.ok && gs2 && Math.abs(gs2.left - 10) < 0.001, 'C 退回后：客户可用 4 → 10（锁的 6 吨加回，待批那张仍不扣）：' + (gs2 && gs2.left));

  // 看板规格结存行「已锁 X 吨」：页面真本拿 qBoot 带的 locked 渲染（上一轮这里 boot 作用域写错，看板整页读取失败——演练没点到页面，漏了）
  S.plans.find(p => p._id === C).status = 'locked';
  { const { mkPage } = require('./mpload'); const W = globalThis.wx;
    W.getStorageSync = k => (k === 'user_role' ? 'boss' : ''); W.setStorageSync = () => {}; W.removeStorageSync = () => {}; W.pageScrollTo = () => {};
    W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }), fields: () => ({ exec: cb => cb([null]) }) }) });
    as('o-b');
    // 演练台的桩没实现 qBoot 里的 aggregate（d26 注），这里按真 qBoot 的形状喂：locked 用服务端真函数算出来的（去 qGuestStock 取同一份）
    as('o-g'); const gq = await api.main({ action: 'qGuestStock' });
    // 2026-10-17 审核：qGuestStock 只回已锁合计 lockedTotal（aab144ed B 组 S），本段计划都是 SPEC 一个规格，合计即该规格
    const lockedW = Number((gq.data && gq.data.lockedTotal) || 0);
    const boot = { stock: { specAgg: [{ _id: SPEC, inW: 25, outW: 15, inP: 0, outP: 0 }], monAgg: [], saleAgg: [], recent: [] }, orders: [], prices: [], config: {}, locked: { [SPEC]: { w: lockedW, p: 0 } } };
    const pg = mkPage('pages/stock/index.js', { call: async a => (a === 'qBoot' ? boot : []), alert: () => {}, askNotice: async () => true });
    pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
    await new Promise(res => setTimeout(res, 300));
    const row = (pg.data.specs || []).find(x => x.spec === SPEC) || {};
    ok(!pg.data.error && row.lockText === '6.000', '看板规格结存行：「已锁 6.000 吨」（页面真本渲染；error=' + (pg.data.error || '无') + '）'); }
  S.plans.find(p => p._id === C).status = 'canceled';

  console.log('\n⑤ 该拦的照拦');
  const D = r && S.plans[S.plans.length - 1]._id;
  r = await call('o-b', { action: 'reviewPlan', id: D, pass: false, returnShort: true });
  ok(!r.ok && /库存现在够了/.test(r.msg), '库存够的时候点退回：拦（该直接批）：' + r.msg);

  console.log(bad ? '\n❌ d191 有 ' + bad + ' 处不对' : '\n✅ d191 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
