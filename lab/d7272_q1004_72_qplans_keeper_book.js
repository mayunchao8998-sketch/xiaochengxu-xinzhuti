// -*- coding: utf-8 -*-
'use strict';
// d7272 · 问1004-72 qPlans／qTodo 库管账本闸（直断）：集采计划提交并批准后，各档（pending／approved／locked）和 qTodo，
//   贸易库管 o-kt 看不到、集采库管 o-kj 看得到、共用库管 o-k0 看得到。撤修反证见 d7271（qTodo 闸撤掉、填数后集采单漏给贸易库管 → d7301 反查器红）；本件在批前后直断 qPlans 待批档与 qTodo 的对照。
const fs = require('fs');
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, SPEC, SALES, BOSS, TAG, CUSTN, PRICE, calc, NT, probe, ok, rid } = D;
const MUT = false;
const env = K.load([]), call = env.call;
K.stub.openapi = new Proxy({}, { get() { return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } }); } });
const sub = (b, tons) => call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: CUSTN(b), projectName: 'FAKE_项目' + TAG[b] + '1', address: '山西省运城市',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + '1', driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 250, weight: tons, quotePrice: PRICE[b] }] }] }, b ? { stockOwner: b, payTerm: 'cash' } : {}));
(async () => {
  console.log('\n【d7272】问1004-72 qPlans／qTodo 库管账本闸' + (MUT ? '（反证 MUT=1）' : ''));
  D.seedAll();
  const b = JC;
  await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: CUSTN(b), amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ7272' });
  const r = await sub(b, 5); const pid = r && r.data && r.data.id;
  ok(r && r.ok === true && !!pid, '集采业务经理提 5 吨计划');
  const has = async (oid, st) => { const x = await call(oid, { action: 'qPlans', status: st }); return !!(x && x.ok && (x.data || []).some(p => String(p._id) === String(pid))); };
  const codes = () => [(S.plans.find(p => String(p._id) === String(pid)) || {}).code].concat((S.orders || []).filter(o => String(o.planId || '') === String(pid)).map(o => o.code)).filter(Boolean);
  const hasT = async oid => { const j = JSON.stringify((await call(oid, { action: 'qTodo' })) || ''); return codes().some(c => j.indexOf(c) >= 0); };
  ok(await has('o-kt', 'pending') === false, 'qPlans 待批档：贸易库管 o-kt 看不到集采计划');
  ok(await has('o-kj', 'pending') === true, 'qPlans 待批档：集采库管 o-kj 看得到（对照）');
  ok(await has('o-k0', 'pending') === true, 'qPlans 待批档：共用库管 o-k0 看得到（对照）');
  const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true });
  ok(r2 && r2.ok === true, '集采领导批准');
  ok(codes().length >= 2, '批后有计划、出库单编号可查（' + codes().join('、') + '）');
  ok(await hasT('o-kt') === false, 'qTodo：贸易库管 o-kt 不带集采计划／出库单');
  ok(await hasT('o-kj') === true, 'qTodo：集采库管 o-kj 带着（对照）');
  K.finish('d7272' + (MUT ? '（反证 MUT=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
