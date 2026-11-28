// d810 · 2026-10-04 X-12（I-02）：跨单位搜客户、「我的客户」备选
// 客户名备选来自 qPlanSuggest：业务经理只拿自己名下计划与出库单里的客户；分公司领导只拿本单位；客户账号不给客户名；物采等岗位空。
// 页面搜客户是在 qFlow 回包上做的，所以 qFlow 回包里别人的客户名不出现也在这里一并核。样本 FAKE_ 前缀，本地桩
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d810】X-12 客户名备选与流水搜索范围');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, unit, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: unit }, x || {});
  const DS = '贸易分公司', TJ = '集采分公司';
  S.users = [mu('sD', 'sales', DS), mu('sD2', 'sales', DS), mu('sT', 'sales', TJ), mu('bD', 'boss', DS), mu('bT', 'boss', TJ), mu('k', 'keeper', '物资贸易总部'), mu('p', 'purchase', '物资贸易总部'),
    mu('g', 'guest', '', { company: 'FAKE_甲公司', companyKey: 'fakejia', companyRole: 'owner' })];
  for (const c of ['orders', 'plans', 'requests', 'counters', 'oplogs']) S[c] = [];
  const pl = (id, so, unit, cust, ck) => ({ stockOwner: unit === '集采分公司' ? unit : '', _id: id, _openid: so, salesOpenid: so, orgUnit: unit, status: 'pending', customerName: cust, companyKey: ck, rows: [], trucks: [], logs: [], createTime: new Date() });
  const od = (id, so, unit, cust) => ({ stockOwner: unit === '集采分公司' ? unit : '', _id: id, _openid: so, salesOpenid: so, orgUnit: unit, mode: 'out', code: 'FAKE-' + id, date: '2026-09-10', party: cust, items: [{ spec: 'HRB400E 20', weight: 10, price: 3000 }], voided: false, createTime: new Date() });
  S.plans = [pl('p1', 'o-sD', DS, 'FAKE_客户贸易一', 'fakejia'), pl('p2', 'o-sD2', DS, 'FAKE_客户贸易二', 'x2'), pl('p3', 'o-sT', TJ, 'FAKE_客户集采一', 'x3')];
  S.orders = [od('o1', 'o-sD', DS, 'FAKE_出库客户贸易'), od('o3', 'o-sT', TJ, 'FAKE_出库客户集采')];
  const go = async (w, ev) => { as(w); return api.main(ev); };
  const cs = async w => { const r = await go(w, { action: 'qPlanSuggest' }); return r.ok ? r.data.customers.slice().sort().join('|') : '拒:' + r.msg; };
  ok(await cs('o-sD') === 'FAKE_出库客户贸易|FAKE_客户贸易一', '贸易业务经理一：只有自己名下的客户：' + await cs('o-sD'));
  ok(await cs('o-sD2') === 'FAKE_客户贸易二', '贸易业务经理二（同单位别人）：看不到同事的客户：' + await cs('o-sD2'));
  ok(await cs('o-sT') === 'FAKE_出库客户集采|FAKE_客户集采一', '集采业务经理：只有集采的：' + await cs('o-sT'));
  ok(await cs('o-bT') === 'FAKE_出库客户集采|FAKE_客户集采一', '集采分公司领导：只有本单位的客户：' + await cs('o-bT'));
  ok(!/集采/.test(await cs('o-bD')) && /贸易一/.test(await cs('o-bD')), '贸易分公司领导：不含集采的客户');
  const g = await go('o-g', { action: 'qPlanSuggest' });
  ok(g.ok && g.data.customers.length === 0 && !/FAKE_客户|FAKE_出库/.test(JSON.stringify(g)), '客户账号：不给任何客户名');
  const pp = await go('o-p', { action: 'qPlanSuggest' });
  ok(pp.ok && pp.data.customers.length === 0 && pp.data.drivers.length === 0, '物采：客户名与司机都空');
  const fl = async w => { const r = await go(w, { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 }); return r.ok ? JSON.stringify(r.data) : '拒:' + r.msg; };
  ok(!/集采/.test(await fl('o-sD')) && /贸易/.test(await fl('o-sD')), '贸易业务经理的流水里没有集采的客户名');
  ok(!/贸易/.test(await fl('o-sT')) && /集采/.test(await fl('o-sT')), '集采业务经理的流水里没有贸易的客户名');
  const fb = await fl('o-bT');
  ok(!/FAKE_出库客户贸易/.test(fb), '集采分公司领导的流水里没有贸易的客户名');
  console.log(bad ? '\n❌ d810 有 ' + bad + ' 项不过' : '\n✅ d810 全部通过');
  process.exit(bad ? 1 : 0);
})();
