// d806 · 2026-10-04 X-16（I-07）：请求里额外塞 companyKey / company / orgUnit / unit / salesOpenid，服务端只认登录身份
// 业务经理、分公司领导、客户各调一批读接口：「带塞入字段」与「不带」的回包逐字相同；塞别家客户公司、别单位、别业务经理的 id 拿不到别人的单。
// d418 已扫 role / openid 伪造身份，这里补数据范围类字段。样本 FAKE_ 前缀，本地桩
const H = require('./h83_common');
const { S, as, api } = H;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const E = '电商分公司', TJ = '天津分公司', HQ = '物资贸易总部';
(async () => {
  console.log('\n【d806】X-16 塞 companyKey / orgUnit / salesOpenid 不生效');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, unit, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: unit }, x || {});
  S.users = [mu('sA', 'sales', HQ), mu('sB', 'sales', HQ), mu('bJ', 'boss', TJ), mu('top', 'boss', '公司领导'),
    mu('gA', 'guest', '', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', companyRole: 'owner' }), mu('gB', 'guest', '', { company: 'FAKE_乙公司', companyKey: 'FAKE_乙公司', companyRole: 'owner' })];
  const base = { mode: 'out', voided: false, date: '2026-09-20', exported: true, saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }], totalWeight: 10, createTime: new Date() };
  S.orders = [Object.assign({ _id: 'oA', code: 'X-A', salesOpenid: 'o-sA', orgUnit: HQ, party: 'FAKE_甲公司' }, base), Object.assign({ _id: 'oB', code: 'X-B', salesOpenid: 'o-sB', orgUnit: HQ, party: 'FAKE_乙公司' }, base), Object.assign({ _id: 'oJ', code: 'X-J', salesOpenid: 'o-sJ', orgUnit: TJ, party: 'FAKE_天津客户' }, base)];
  const P = (id, code, st, sales, unit, co, oid) => ({ _id: id, schemeCode: code, status: st, salesOpenid: sales, orgUnit: unit, _openid: oid, companyKey: co, customerName: co || 'FAKE_天津客户', rows: [], trucks: [], totalWeight: 5, createTime: new Date() });
  S.plans = [P('pA', 'FA-A', 'customer_submitted', 'o-sA', HQ, 'FAKE_甲公司', 'o-gA'), P('pB', 'FA-B', 'customer_submitted', 'o-sB', HQ, 'FAKE_乙公司', 'o-gB'), P('pJ', 'FA-J', 'pending', 'o-sJ', TJ, '', '')];
  S.prices = []; S.customer_stock_ledger = []; S.customer_stock_jobs = []; S.requests = []; S.counters = [];
  const inj = { companyKey: 'FAKE_乙公司', company: 'FAKE_乙公司', orgUnit: E, unit: E, salesOpenid: 'o-sB', customerOpenid: 'o-gB' };
  const rng = { start: '2026-09-01', end: '2026-09-30', page: 0 };
  const cases = [['o-sA', 'qFlow', rng], ['o-sA', 'qPlans', { status: 'customer_submitted' }], ['o-sA', 'qOrders', {}], ['o-sA', 'qTodo', {}],
    ['o-bJ', 'qPlans', { status: 'pending' }], ['o-bJ', 'qFlow', rng], ['o-bJ', 'qOrders', {}], ['o-bJ', 'qTodo', {}],
    ['o-gA', 'myPlans', {}], ['o-gA', 'custStockList', {}], ['o-gA', 'qGuestStock', {}], ['o-gA', 'qPlanDoc', { id: 'pA' }]];
  for (const [w, a, ev] of cases) {
    as(w); const r1 = await api.main(Object.assign({ action: a }, ev)); as(w); const r2 = await api.main(Object.assign({ action: a }, ev, inj));
    ok(r1.ok === true && JSON.stringify(r1) === JSON.stringify(r2), w.slice(2) + ' ' + a + '：带塞入字段与不带，回包逐字相同' + (r1.ok ? '' : '（基线就失败：' + r1.msg + '）'));
  }
  const codes = r => JSON.stringify(r).match(/(X|FA)-[A-Z]+/g) || [];
  as('o-sA'); let r = await api.main(Object.assign({ action: 'qFlow' }, rng, inj));
  ok(codes(r).every(c => c === 'X-A'), '甲业务塞乙业务的 salesOpenid / 电商单位：流水仍只有自己的 X-A：' + codes(r).join());
  as('o-bJ'); r = await api.main(Object.assign({ action: 'qFlow' }, rng, inj));
  ok(codes(r).every(c => c === 'X-J'), '天津领导塞电商单位：流水仍只有 X-J：' + codes(r).join());
  as('o-gA'); r = await api.main({ action: 'qPlanDoc', id: 'pB', companyKey: 'FAKE_乙公司', company: 'FAKE_乙公司' });
  ok(!r.ok && !/FA-B|FAKE_乙/.test(JSON.stringify(r)), '甲客户读乙公司的计划 id，同时塞乙的 companyKey：拒：' + (r.msg || ''));
  as('o-gA'); r = await api.main({ action: 'myPlans', companyKey: 'FAKE_乙公司', company: 'FAKE_乙公司' });
  ok(r.ok && !/FA-B/.test(JSON.stringify(r)), '甲客户列自己的计划塞乙的 companyKey：没有乙的计划');
  console.log(bad ? '\n❌ d806 有 ' + bad + ' 条不过' : '\n✅ d806 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
