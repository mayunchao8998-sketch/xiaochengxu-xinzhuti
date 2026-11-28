// d807 · 2026-10-04 X-13（I-03 / I-04，非闻喜库部分）：被移除、还没改公司的员工手持旧单号/旧计划号
// 被移除员工（status=removed，库里公司字段还在）读 qPlanDoc / qOrderDoc（详情与「操作记录」同源）/ qCustStockDoc / myPlans / custStockList：
// 一律「账号未启用」，且「他自己提过的计划」「别家公司的计划」「不存在的号」三种回包逐字相同——不透出单在不在。
// 本公司员工、业务经理（账号 3）读别家/别人的/不存在的号：同一句「无权限或不存在」。d435:66-72 原只断言 !r.ok，这里断言话术。样本 FAKE_ 前缀，本地桩
const H = require('./h83_common');
const { S, as, api } = H;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d807】X-13 被移除员工与旧单号话术');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, unit, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: unit }, x || {});
  const CO = 'FAKE_甲公司', CB = 'FAKE_乙公司', HQ = '贸易分公司';
  S.users = [mu('own', 'guest', '', { company: CO, companyKey: CO, companyRole: 'owner' }), mu('st', 'guest', '', { company: CO, companyKey: CO, companyRole: 'staff' }),
    mu('rm', 'guest', '', { company: CO, companyKey: CO, companyRole: 'staff', status: 'removed' }), mu('ob', 'guest', '', { company: CB, companyKey: CB, companyRole: 'owner' }),
    mu('s', 'sales', HQ), mu('s2', 'sales', HQ)];
  const P = (id, code, co, oid) => ({ _id: id, schemeCode: code, status: 'customer_submitted', salesOpenid: 'o-s', orgUnit: HQ, _openid: oid, companyKey: co, customerName: co, rows: [], trucks: [], totalWeight: 5, createTime: new Date() });
  S.plans = [P('pA', 'FA-A', CO, 'o-rm'), P('pB', 'FA-B', CB, 'o-ob')];
  S.orders = [{ _id: 'oA', code: 'X-A', mode: 'out', voided: false, date: '2026-09-20', salesOpenid: 'o-s', orgUnit: HQ, party: CO, items: [], totalWeight: 1, createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'jA', code: 'CS-A', companyKey: CO, customerOpenid: 'o-rm', status: 'pending', createTime: new Date() }];
  S.customer_stock_ledger = []; S.prices = []; S.requests = []; S.oplogs = [];
  const go = async (w, ev) => { as(w); return api.main(ev); };
  const same = rs => rs.every(r => JSON.stringify(r) === JSON.stringify(rs[0]));
  const NOACC = '账号未启用', NOPE = '无权限或不存在';

  for (const [act, own, other] of [['qPlanDoc', 'pA', 'pB'], ['qCustStockDoc', 'jA', 'jOther'], ['qOrderDoc', 'oA', 'oOther']]) {
    const rs = [await go('o-rm', { action: act, id: own }), await go('o-rm', { action: act, id: other }), await go('o-rm', { action: act, id: 'nope' })];
    ok(rs.every(r => r.ok === false && r.msg === NOACC) && same(rs), '被移除员工 ' + act + '：自己提过的号 / 别的号 / 不存在的号，三种回包逐字相同「' + rs[0].msg + '」');
  }
  for (const act of ['myPlans', 'custStockList']) {
    const r = await go('o-rm', { action: act });
    ok(r.ok === false && r.msg === NOACC && !/FA-A|CS-A/.test(JSON.stringify(r)), '被移除员工 ' + act + '：「账号未启用」，不带出旧计划/旧申请');
  }
  let rs = [await go('o-own', { action: 'qPlanDoc', id: 'pB' }), await go('o-own', { action: 'qPlanDoc', id: 'nope' })];
  ok(rs.every(r => r.ok === false && r.msg === NOPE) && same(rs), '本公司主账号读别家公司的计划号 / 不存在的号：同一句「' + NOPE + '」');
  rs = [await go('o-st', { action: 'qCustStockDoc', id: 'nope' }), await go('o-ob', { action: 'qCustStockDoc', id: 'jA' })];
  ok(rs.every(r => r.ok === false && r.msg === NOPE) && same(rs), '存货申请详情：别家公司读本家的号 / 不存在的号：同一句');
  ok((await go('o-st', { action: 'qPlanDoc', id: 'pA' })).ok === true, '本公司员工读本公司（含已被移除同事提的）计划：能（公司范围不受移除影响）');
  rs = [await go('o-s2', { action: 'qOrderDoc', id: 'oA' }), await go('o-s2', { action: 'qOrderDoc', id: 'nope' })];
  ok(rs.every(r => r.ok === false && r.msg === NOPE) && same(rs), '业务经理读别的业务经理名下的单 / 不存在的号：同一句「' + NOPE + '」');
  ok((await go('o-s', { action: 'qOrderDoc', id: 'oA' })).ok === true, '名下业务经理读自己的单：能');
  console.log(bad ? '\n❌ d807 有 ' + bad + ' 条不过' : '\n✅ d807 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
