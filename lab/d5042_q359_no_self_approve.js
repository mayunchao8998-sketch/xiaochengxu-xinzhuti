'use strict';
// -*- coding: utf-8 -*-
// d5042 · 问359（11-01 Fable 裁定改判）：非运维的提单人不能自批；运维（含运维代办 asUid）自批放行，但必须留痕「运维代办：自批」
//   依据：问349「运维的一切权限全部要打开」、问353「没有运维不能使用的功能」、10-29 裁 A（非运维提单人不能自批）。原问359「运维也必拒」没有用户原话，已撤。
//   ① 运维本人提的寄存计划，运维自批：放行、计划日志留「运维代办：自批」；公司领导是提单人自批：拒（自己提交）
//   ② 运维代办业务经理提计划后，运维本人或代办领导身份批：放行并留痕（认真实操作人）
//   ③ 前端：权限状态表对非运维提单人不给 reviewPlan（审批页按钮取自 acts）、对运维和别人给
//   反证：D5042_MUT=0 摘服务端自批闸（领导自批变放行）、1 摘权限表隐藏按钮、2 运维也拦（回到原问359）、3 去掉留痕，必须红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5042_q359_no_self_approve.js
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as, UNIT } = C;
const L = require('./load');
const MUTS = [
  ['M0 服务端自批闸摘掉', 'api', "if (!internal && !viaExt && !adminSelf && selfSubmitted(me, plan)) return fail(", "if (false) return fail("],
  ['M1 不隐藏非运维提单人的审批按钮', 'api', "selfSubmitted(me, doc) && !(me.role === 'admin' || me.__proxyAdmin)) return", "false) return"],
  ['M2 运维也拦（回到原问359）', 'api', "&& (me.role === 'admin' || !!me.__proxyAdmin);", "&& false;"],
  ['M3 运维自批不留痕', 'api', "const selfLog = adminSelf ? [", "const selfLog = false ? ["]
];
const MI = process.env.D5042_MUT ? Number(process.env.D5042_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [] });
const call = async (who, ev) => { as(who); return api.main(ev); };
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const plan = id => S.plans.find(p => String(p._id) === String(id));
const SPEC = 'Φ16×12000';
let seq = 0;
async function sub(who, w, pcs, extra) {
  const ev = Object.assign({ action: 'submitPlan', salesManager: C.NAME_OF.FAKE_sales, salesUid: 'U_FAKE_sales', customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市',
    trucks: [{ truckNo: 'FAKE_车Q' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: w, quotePrice: 3600 }] }], stockOwner: UNIT, payTerm: 'credit', creditTerms: { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 } }, extra || {})   // 问1081-45：集采寄存计划现须选结算（问499 付款方式），本演练核自批，按赊销给;
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
(async () => {
  console.log('\n【d5042】问359 提单人不能自批' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed(function (X) {
    X.orders = [{ _id: 'IN1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车', party: 'FAKE_钢厂', stockOwner: UNIT,
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 80, pieces: 40, settled: true }], totalWeight: 80 }];
    X.cust_books = (X.cust_books || []).concat([{ _id: 'cb_d5042', ownerUnit: UNIT, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: 'FAKE_sales' }]);   // 问1081-45：赊销额度账（同 d6013 夹具）
  });
  sentReset();
  const traced = id => (plan(id).logs || []).some(g => /运维代办：自批/.test(String(g.act || '')) && g.byRole === 'admin');
  // ① 运维本人提
  let r = await sub('FAKE_admin', 2, 1);
  const pA = r.ok && r.data.id;
  ok(!!pA, '运维提一张寄存计划　' + msg(r));
  r = await call('FAKE_admin', { action: 'reviewPlan', id: pA, pass: true });
  ok(r.ok === true && plan(pA).status !== 'pending' && traced(pA), '① 运维自批自己提的：放行，计划日志留「运维代办：自批」　' + msg(r));
  // ① 领导是提单人（改提交人为他）自批：非运维照拦
  r = await sub('FAKE_admin', 2, 1);
  const pL = r.ok && r.data.id;
  plan(pL)._openid = (S.users.find(u => u._id === 'U_FAKE_boss') || {})._openid;
  r = await call('FAKE_boss', { action: 'reviewPlan', id: pL, pass: true });
  ok(r.ok === false && /自己提交/.test(msg(r)) && plan(pL).status === 'pending', '① 领导是提单人自批：拒、文案含「自己提交」、仍待审　' + msg(r));
  // ② 运维代办业务经理提
  // 代办提交的意图属于被代办人（桩默认按真实调用人开意图，这里手工开成被代办人的）
  const iidP = 'IT' + require('crypto').randomBytes(16).toString('hex');
  (S.bizIntents = S.bizIntents || []).push({ _id: iidP, kind: 'plan', openid: 'FAKE_sales', state: 'open', activeReqId: '', at: new Date(), atMs: Date.now() });
  r = await sub('FAKE_admin', 3, 2, { asUid: 'U_FAKE_sales', intentId: iidP, reqId: 'r' + require('crypto').randomBytes(16).toString('hex') });
  const pB = r.ok && r.data.id;
  ok(!!pB, '② 运维代办业务经理提计划　' + msg(r));
  if (pB) {
    r = await call('FAKE_admin', { action: 'reviewPlan', id: pB, pass: true, asUid: 'U_FAKE_boss' });
    ok(r.ok === true && plan(pB).status !== 'pending' && traced(pB), '② 运维再代办领导身份批自己代办提的：放行并留痕　' + msg(r));
  }
  // ③ 前端按钮取自服务端下发的 acts：非运维提单人看不到「审批」，运维和别的领导看得到
  const pC = (await sub('FAKE_admin', 4, 2)).data.id;
  const dMine = await call('FAKE_admin', { action: 'qPlanDoc', id: pC });
  const dOther = await call('FAKE_boss', { action: 'qPlanDoc', id: pC });
  const aMine = (dMine.data && dMine.data.plan && dMine.data.plan.acts) || [], aOther = (dOther.data && dOther.data.plan && dOther.data.plan.acts) || [];
  ok(dMine.ok && aMine.indexOf('reviewPlan') >= 0, '③ 运维是提单人：审批按钮照给（运维不拦）　' + aMine.join(','));
  ok(dOther.ok && aOther.indexOf('reviewPlan') >= 0, '③ 别的领导：给审批按钮　' + aOther.join(','));
  const pF = (await sub('FAKE_admin', 4, 2)).data.id;
  plan(pF)._openid = (S.users.find(u => u._id === 'U_FAKE_boss') || {})._openid;
  const dBoss = await call('FAKE_boss', { action: 'qPlanDoc', id: pF });
  const aBoss = (dBoss.data && dBoss.data.plan && dBoss.data.plan.acts) || [];
  ok(dBoss.ok && aBoss.indexOf('reviewPlan') < 0, '③ 领导是提单人：审批按钮不给（acts 无 reviewPlan）　' + aBoss.join(','));
  finish('d5042');
})();
