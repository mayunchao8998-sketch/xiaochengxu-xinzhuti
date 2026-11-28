// x_apifuzz · 2026-09-17：每个云函数动作 × 每个岗位 × 几组坏参数，查「系统繁忙」（服务端没接住的异常）
const { load, S, as } = require('./load');
const seedstock = require('./seedstock');
const api = load('cloudfunctions/api/index.js');
const ACTIONS = 'activeUsers addFundBatch addOrder applyPlanChange applyRequest bindPhone cancelMyPlan cancelRequest carMedia confirmPlan delFundBatch deletePrices fillLockTrucks fixOrderRows getConfig issuePickup issueSaleBill keeperConfirmBill listRequests login markPlanExported markSaleInvoice markSaleInvoiceBatch me myPlans pendingUsers qBoot qFlow qGuestQuotes qGuestStock qLastIn qLedger qMillStock qOrderDoc qOrders qPageBoot qPendingReq qPlanSuggest qPlans qPrices qPublicStock qSaleUninvoiced qSaleUnsettled qSalesNames qSettled qStock qTodo qTrace qWenxiStock qWenxiTasks register rejectCustomerPlan removeUser resetPwd retireUsers reviewPlan reviewRequest reviewUser saveMillStock savePlanTrucks savePrices setCompany setFundLimit setUserRole settleItem settleSale settleSaleBatch submitPlan unsettleOrder unsettleSale updateMyPlan uploadWarehouseBill uploadWenxiBill verifyOrder'.split(' ');
const ROLES = { guest: 'o-g', sales: 'o-s', keeper: 'o-k', purchase: 'o-p', boss: 'o-b', admin: 'o-a', wenxi: 'o-w', nobody: 'o-zz' };
let IDS = {};
async function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '立昂采购', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司' },
    { _id: 's', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' },
    { _id: 'p', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active' },
    { _id: 'b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' },
    { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'n', _openid: 'o-n', name: '新人', role: 'sales', status: 'pending' }];
  S.orders = [seedstock.order()];
  S.prices = [{ _id: 'pr1', date: '2026-09-01', spread: 103, items: [14].map(d => ({ diameter: d, category: '螺纹钢', mill: 3200 })) }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.config = []; S.fundBatches = [];
  const t = { truckNo: '晋LC4355', driver: '王', driverPhone: '13850000002', driverIdNo: '142522199001011234', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.4, quotePrice: 3300 }] };
  as('o-g'); let r = await api.main({ action: 'submitPlan', salesManager: '杨晓锋', projectName: 'X', address: 'Y', trucks: [t] });
  const gp = r.data.id;
  as('o-s'); r = await api.main({ action: 'submitPlan', salesManager: '杨晓锋', customerName: '甲', projectName: 'X', address: 'Y', trucks: [Object.assign({}, t, { rows: [Object.assign({}, t.rows[0], { weight: 20 })] })] });
  const sp = r.data.id;
  as('o-b'); r = await api.main({ action: 'reviewPlan', id: sp, pass: true });
  IDS = { gp, sp, oid: r.data.orderId || (r.data.orderIds || [])[0], in: 'SEED-IN' };
}
const errs = [];
const origErr = console.error;
let cur = '';
console.error = (...a) => { if (String(a[0]).startsWith('[api]')) errs.push(cur + '  →  ' + String(a[2] && a[2].stack || a[2]).split('\n').slice(0, 2).join(' | ')); };
const bad = () => [
  {},
  { id: 'nope', planId: 'nope', orderId: 'nope' },
  { id: IDS.oid, planId: IDS.gp, orderId: IDS.oid },
  { id: IDS.sp, planId: IDS.sp },
  { id: IDS.in, orderId: IDS.in },
  { id: IDS.oid, rows: 'x', trucks: 'x', items: 'x', ids: 'x', pieces: 'x', bill: 'x', photos: 'x' },
  { id: IDS.oid, rows: [null], trucks: [null], items: [null], ids: [null], pieces: [null] },
  { id: IDS.oid, rows: [{}], trucks: [{}], items: [{}], ids: [IDS.oid], pieces: [{}], prices: [{}], list: [{}] },
  { id: 123, planId: {}, start: 'bad', end: null, page: -1, date: 'x', amount: 'abc', limit: -5, role: 'boss', pass: 'yes' },
];
(async () => {
  let n = 0;
  for (const a of ACTIONS) for (const [rn, o] of Object.entries(ROLES)) for (let i = 0; i < 9; i++) {
    await seed();
    const p = bad()[i];
    cur = rn + ' ' + a + ' #' + i;
    as(o);
    try { await api.main(Object.assign({}, p, { action: a })); } catch (e) { errs.push(cur + '  → 抛出 ' + e.message); }
    n++;
  }
  console.error = origErr;
  console.log('调用 ' + n + ' 次，服务端没接住 ' + errs.length + ' 次');
  const seen = new Set();
  errs.forEach(e => { const k = e.replace(/^\S+ /, '').replace(/#\d+/, ''); if (seen.has(k)) return; seen.add(k); console.log('✗ ' + e); });
  process.exitCode = errs.length ? 1 : 0;   // 2026-09-26 审核 X19 第 81 条：没接住非零退出（runall 聚合退出码）
})();
