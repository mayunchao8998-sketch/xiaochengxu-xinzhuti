'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：本演练的业务经理提自营账计划，本单位归非寄存分公司（集采业务经理提计划货源只能选本单位寄存）
// -*- coding: utf-8 -*-
// d5200 · 提单人自批反证（Fable 裁定 11-01，依据问349「运维的一切权限全部要打开」、问353「没有运维不能使用的功能」、10-29 裁 A）
//   业务经理自己提的计划自己批：拒、计划仍待审、没有任何日志；
//   运维代提的计划运维自己批：放行，计划日志含「运维代办：自批」，操作日志同样留痕；
//   运维以 asUid 代业务经理提计划再自批：同样放行并留痕；
//   反证 --bug：去掉留痕那几行 → 运维自批的两条留痕断言必红（退出码 1）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5200_selfapprove_admin_trace.js [--bug]
const C = require('./v15chain');
const { S, ok, call, seed, as, finish } = C;
const BUG = process.argv.indexOf('--bug') >= 0;
const apiX = BUG ? C.load('cloudfunctions/api/index.js', { replace: [{ from: 'const selfLog = adminSelf ? [', to: 'const selfLog = false ? [' }, { from: 'if (adminSelf) await oplog(', to: 'if (false) await oplog(' }] }) : C.api;
const run = async (who, ev) => { as(who); return apiX.main(ev); };
const SPEC = 'Φ16×12000';
let seq = 0;
const plan = id => S.plans.find(p => String(p._id) === String(id));
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
async function sub(who, extra) {
  const ev = Object.assign({ action: 'submitPlan', salesManager: C.NAME_OF.FAKE_sales, customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市', trucks: [{ truckNo: 'FAKE_车' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2, quotePrice: 3300 }] }] },
    who === 'FAKE_admin' ? { salesUid: 'U_FAKE_sales' } : {}, extra || {});
  let r = await run(who, ev);
  if (r && r.nearDup && r.ok === false) r = await run(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
const traced = p => (p.logs || []).some(g => /运维代办：自批/.test(String(g.act || '')) && g.byRole === 'admin');
(async () => {
  console.log('\n【d5200】提单人自批：非运维拒、运维放行且留痕' + (BUG ? '（--bug 去掉留痕）' : ''));
  seed(function (X) {
    X.orders = [{ _id: 'SELF-IN', code: 'RK-SELF', mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_自营车', party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 20, pieces: 10, settled: true, costPrice: 3000, costAmount: 60000 }], totalWeight: 20, totalCost: 60000 }];
  });
  // 一、业务经理自批：拒
  let r = await sub('FAKE_sales');
  const pA = r.ok && r.data.id;
  ok(!!pA, '业务经理提一张计划　' + msg(r));
  r = await run('FAKE_sales', { action: 'reviewPlan', id: pA, pass: true });
  ok(r.ok === false && plan(pA).status !== 'approved' && !(plan(pA).logs || []).some(g => /自批/.test(String(g.act || ''))), '业务经理自批：拒、计划未批、无「自批」日志　' + msg(r));
  // 二、运维代提运维自批：放行＋留痕（计划日志与操作日志）
  S.oplogs = S.oplogs || [];
  r = await sub('FAKE_admin');
  const pB = r.ok && r.data.id;
  ok(!!pB, '运维代提一张计划　' + msg(r));
  r = await run('FAKE_admin', { action: 'reviewPlan', id: pB, pass: true });
  ok(r.ok === true && plan(pB).status !== 'pending', '运维自批放行：计划不再待审　' + msg(r));
  ok(traced(plan(pB)), '运维自批：计划日志含「运维代办：自批」且操作人岗位为运维（--bug 去掉留痕必红）');
  ok(S.oplogs.some(g => /运维代办：自批/.test(String(g.act || ''))), '运维自批：操作日志含「运维代办：自批」（--bug 去掉留痕必红）');
  // 三、他人批运维代提的单不留自批痕
  r = await sub('FAKE_admin');
  const pC = r.ok && r.data.id;
  r = await run('FAKE_boss', { action: 'reviewPlan', id: pC, pass: true });
  ok(r.ok === true && !(plan(pC).logs || []).some(g => /自批/.test(String(g.act || ''))), '公司领导批运维代提的单：成功、不记「自批」');
  // 四、领导是提单人（把计划的提交人改成他）自批：非运维照拦
  r = await sub('FAKE_sales');
  const pD = r.ok && r.data.id;
  plan(pD)._openid = (S.users.find(u => u._id === 'U_FAKE_boss') || {})._openid;
  r = await run('FAKE_boss', { action: 'reviewPlan', id: pD, pass: true });
  ok(r.ok === false && /自己提交/.test(msg(r)) && plan(pD).status === 'pending', '领导是提单人自批：拒、文案含「自己提交」、仍待审　' + msg(r));
  finish('d5200');
})().catch(e => { console.error('演练异常', e); process.exit(2); });
