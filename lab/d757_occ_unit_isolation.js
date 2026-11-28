'use strict';
// d757 · 占用明细不跨单位（wkc 2026-10-05）：别的公司客户、别的单位业务 / 领导只看得到规格合计，看不到别人的单、客户、车；
// 单位寄存货的结存、流水、单据、差异按单位隔开。身份、客户、车全是人工 fixture
const MUT = require('./d750_mut').arm({
  planScope: [['cloudfunctions/api/index.js', "    || (me.role === 'boss' && inUnit(me, p));\n  const cov = !ok", "    || (me.role === 'boss');\n  const cov = !ok"]],   // 领导不按单位看计划
  guestLeak: [['cloudfunctions/api/index.js', "  return done(SA.guestView(stockList, reserved));", "  return done(Object.assign(SA.guestView(stockList, reserved), { plans: (await db.collection(PLANS).where({ status: 'locked' }).get()).data }));"]],   // 客户现货带出锁货计划原单
  unitOkAll: [['cloudfunctions/api/unitstock.js', "if(me.role==='sales')return validUnit(me.orgUnit)&&d.authorizedUnits(me,purpose).includes(u);return false;}", "if(me.role==='sales')return true;return false;}"]]   // 寄存货业务不按单位
});
const C = require('./lk70/lk_common');
const { S, ok, call, reset, sub } = C;
const tryIt = async f => { try { return { ok: true, v: await f() }; } catch (e) { return { ok: false, msg: String((e && (e.message || e.errMsg)) || e) }; } };
(async () => {
  // ── 计划侧：演练客户锁 8 吨（物资贸易总部业务提的）
  reset(20);
  S.users.push({ _id: 'g2', _openid: 'o-g2', name: 'FAKE_乙客户', role: 'guest', status: 'active', phoneVerified: true, company: 'FAKE_乙公司', companyKey: 'FAKE_乙公司' },
    { _id: 's2', _openid: 'o-s2', name: 'FAKE_乙业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'b2', _openid: 'o-b2', name: 'FAKE_乙领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' });
  const a = await sub(8, { lockMode: true }); const A = a.data.id; await call('o-b', { action: 'reviewPlan', id: A, pass: true });
  const P = S.plans.find(x => x._id === A);
  const secrets = [P.customerName, P.schemeCode, (P.trucks && P.trucks[0] && P.trucks[0].truckNo) || 'NONE'].filter(Boolean);
  const leaks = o => secrets.filter(s => JSON.stringify(o || {}).includes(s));
  // a 别家客户看现货：已锁只有规格、吨、件
  const g = await call('o-g2', { action: 'qGuestStock' });
  // 2026-10-17 审核：跟上 10-16 S3（aab144ed，客户现货只给已锁合计吨 lockedTotal，不再下发逐规格已锁明细 locked）；比原断言更严——连逐规格锁量也不许出现
  const lk = g.data && g.data.locked;
  console.log('  【a 别家客户现货】已锁合计 ' + JSON.stringify(g.data && g.data.lockedTotal) + ' 明细 ' + JSON.stringify(lk) + ' 漏 ' + JSON.stringify(leaks(g.data)));
  ok(g.ok && lk === undefined && g.data.lockedTotal === 8 && !leaks(g.data).length, 'a 别家客户只见已锁合计 8 吨，不见逐规格锁量、客户、单号、车');
  // b 别单位业务看看板：已锁只有规格→吨件
  const bt = await call('o-s2', { action: 'qBoot', start: '2026-09-01', end: '2026-09-30' });
  console.log('  【b 别单位业务看板】已锁 ' + JSON.stringify(bt.data && bt.data.locked) + ' 漏 ' + JSON.stringify(leaks(bt.data && bt.data.locked)));
  ok(bt.ok && !leaks(bt.data.locked).length && Object.values(bt.data.locked || {}).every(v => Object.keys(v).every(k => ['w', 'p', 'spec'].includes(k))), 'b 别单位业务看板已锁只有规格合计');
  // c 别单位业务、别单位领导直接调这张锁货计划详情：一律「无权」
  const d1 = await call('o-s2', { action: 'qPlanDoc', id: A }), d2 = await call('o-b2', { action: 'qPlanDoc', id: A });
  console.log('  【c 直接调详情】业务 ' + (d1.ok ? '看到了' : d1.msg) + ' / 领导 ' + (d2.ok ? '看到了' : d2.msg));
  ok(!d1.ok && !d2.ok, 'c 别单位业务、领导调别人锁货详情：都回无权');
  // ── 单位寄存货侧：贸易分公司有账、有一张已批（占用）出库单；集采分公司业务、领导查不到
  const { env, roles } = require('./d670-unitstock-partial');
  const x = env({ authorizedUnits: (m) => (m.orgUnit ? [m.orgUnit] : []) }); const us = (act, r, e) => x.svc.execute(act, r, e);
  const f = await us('proposeUnitOpening', roles.keeper, { reqId: 'fixture-open', unit: '贸易分公司', spec: 'Φ50×6', after: { pieces: 100, weight: 20 }, reason: '人工期初' });
  await us('reviewUnitFix', roles.boss, { fixId: f.fixId, rev: 0, approve: true });
  const J = (await us('submitUnitOut', roles.sales, { reqId: 'fixture-a', unit: '贸易分公司', truck: 'FAKE_车牌', driver: 'FAKE_司机', driverPhone: '人工手机号', rows: [{ spec: 'Φ50×6', pieces: 30, weight: 6 }] })).id;
  await us('reviewUnitOut', roles.boss, { id: J, rev: 0, approve: true });
  const S2 = { role: 'sales', orgUnit: '集采分公司', _openid: 'fixture-sales2' }, B2 = { role: 'boss', orgUnit: '集采分公司', _openid: 'fixture-boss2' };
  const r1 = await tryIt(() => us('qUnitStockBal', S2, { unit: '贸易分公司' }));
  const r2 = await tryIt(() => us('qUnitStockBal', S2, {}));
  const r3 = await tryIt(() => us('qUnitStockLedger', S2, { unit: '贸易分公司' }));
  const r4 = await tryIt(() => us('qUnitStockDoc', S2, { id: J }));
  const r5 = await tryIt(() => us('qUnitStockJobs', S2, {}));
  const r6 = await tryIt(() => us('qUnitStockDoc', B2, { id: J }));
  const r7 = await tryIt(() => us('qUnitStockBal', B2, { unit: '贸易分公司' }));
  const seen = r => r.ok && JSON.stringify(r.v).includes('贸易分公司');
  console.log('  【d 寄存货跨单位】结存指名 ' + (r1.ok ? '看到' : r1.msg) + '｜结存全列 ' + (seen(r2) ? '含电商' : r2.ok ? '不含' : r2.msg) + '｜流水 ' + (r3.ok ? '看到' : r3.msg)
    + '｜单据 ' + (r4.ok ? '看到' : r4.msg) + '｜列表 ' + (seen(r5) ? '含电商' : r5.ok ? '不含' : r5.msg) + '｜领导单据 ' + (r6.ok ? '看到' : r6.msg) + '｜领导结存 ' + (r7.ok ? '看到' : r7.msg));
  ok(!r1.ok && !seen(r2) && !r3.ok && !r4.ok && !seen(r5), 'd 别单位业务：贸易分公司寄存货结存、占用、流水、单据都看不到');
  ok(!r6.ok && !r7.ok, 'd 别单位领导：贸易分公司寄存货单据、结存看不到');
  const own = await tryIt(() => us('qUnitStockBal', roles.sales, { unit: '贸易分公司' }));
  ok(own.ok && JSON.stringify(own.v).includes('"reserved":6'), 'd 本单位业务看得到自己的占用 6 吨（对照）');
  console.log(C.bad ? '\nd757 有 ' + C.bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd757 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exit(C.bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
