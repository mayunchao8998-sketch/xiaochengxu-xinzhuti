'use strict';
// -*- coding: utf-8 -*-
// d7197 · 问1016 正面：只有运维能替别人办，其他角色没有「替别人办事」这个功能（11-13 用户原话）
//   逐个入口证：真实岗位不是运维的，带 salesUid／asUid／别人名字／休假代办，能不能把事办到别人名下。能办成＝红＝缺陷。
//   不算代办：库管给三家出入库（问1014）、贸易业务员以本人名义做本部业务（问1011）、领导审批。
//   反证：D7197_MUT=1 把代录的运维判断放开（业务经理带 salesUid 应落到别人名下，绿转红）；
//         D7197_MUT=2 撤掉休假代办（coverOwner 一律回空，休假代办几项红转绿，证明根因在这）。
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, SPEC, ok, note, msg, rid } = K;
const MUT = process.env.D7197_MUT || '';
const rep = MUT === '1' ? [{ from: "async function proxySalesOwner(me, e) {\n  if (!me || me.role !== 'admin') return null;", to: "async function proxySalesOwner(me, e) {\n  if (!me) return null;" }]
  : MUT === '2' ? [{ from: "async function coverOwner(me, kind, d) {", to: "async function coverOwner(me, kind, d) {\n  if (kind) return null;" }] : [];
const { call } = K.load(rep);
let n = 0;
const planEv = x => Object.assign({ action: 'submitPlan', reqId: rid('pl'), customerName: 'FAKE_客户' + (++n), projectName: 'FAKE_项目' + n, address: '山西省运城市', stockOwner: '', payTerm: 'cash',
  trucks: [{ truckNo: 'FAKE_车P' + n, driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 1 + n / 1000, quotePrice: 3300 }] }] }, x || {});
const ordEv = x => ({ action: 'addOrder', reqId: rid('od'), order: Object.assign({ mode: 'out', date: '2026-09-20', truck: 'FAKE_车O' + (++n), party: 'FAKE_客户O' + n, items: [{ spec: SPEC, grade: 'HRB400E', weight: 1 + n / 1000, pieces: 1, salePrice: 3300 }] }, x || {}) });
const planOf = r => r && r.ok && (S.plans || []).find(x => x._id === r.data.id);
const ordOf = r => r && r.ok && (S.orders || []).find(x => x._id === (r.data.id || r.data._id));
(async () => {
  K.seedBase((X, U) => {
    U('o-st2', 'sales', TR); U('o-st3', 'sales', TR);
    // A（o-st）名下在途：一张未结算出库单、一张客户提交待确认的计划
    X.orders.push({ _id: 'oA', code: 'CKA', mode: 'out', date: '2026-09-18', createTime: new Date('2026-09-18T08:00:00+08:00'), orgUnit: TR, salesOpenid: 'o-st', _openid: 'o-st', salesManager: '演练o-st', party: 'FAKE_客户A', truck: 'FAKE_车A', items: [{ spec: SPEC, grade: 'HRB400E', weight: 2, pieces: 1, salePrice: 3300 }], totalWeight: 2, rev: 1, logs: [] });
    X.plans.push({ _id: 'pA', code: 'JHA', schemeCode: 'JHA', status: 'customer_submitted', orgUnit: TR, salesOpenid: 'o-st', salesManager: '演练o-st', customerName: 'FAKE_客户A', customer: 'FAKE_客户A', projectName: 'FAKE_项目A', date: '2026-09-20', createTime: new Date('2026-09-20T08:00:00+08:00'), totalWeight: 2, items: [{ spec: SPEC, weight: 2, pieces: 1 }], trucks: [{ truckNo: 'FAKE_车PA', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2 }] }] });
  });
  console.log('一、业务经理提计划、录出库时指向别人');
  let r = await call('o-st', planEv({ salesUid: 'Uo-st2', salesManager: '演练o-st2' })), p = planOf(r);
  ok(p && p.salesOpenid === 'o-st', '业务经理 A 提计划带 salesUid＝B：归属仍是 A 本人（' + (p ? p.salesOpenid : msg(r)) + '）');
  ok(p && p.salesManager === '演练o-st', '同一张计划上「业务经理」写的是 A 本人的名字，不是 B（写成：' + (p ? p.salesManager : msg(r)) + '）');
  r = await call('o-st', planEv({ salesManager: '演练o-sj' })); p = planOf(r);
  ok(!p || p.salesManager === '演练o-st', '业务经理 A 提计划只写别单位经理的名字：不照收（' + (p ? '通，写成 ' + p.salesManager : '拒「' + msg(r) + '」') + '）');
  r = await call('o-st', ordEv({ salesUid: 'Uo-st2', salesManager: '演练o-st2' })); let o = ordOf(r);
  ok(o && o.salesOpenid === 'o-st' && o.salesManager === '演练o-st', '业务经理 A 录出库带 salesUid＝B、写 B 名字：归属和名字都是 A 本人（' + (o ? o.salesOpenid + '／' + o.salesManager : msg(r)) + '）');
  console.log('\n二、非运维带 asUid（运维代办的入参）：服务端不认');
  r = await call('o-st', planEv({ asUid: 'Uo-st2', salesManager: '演练o-st' })); p = planOf(r);
  ok(p && p.salesOpenid === 'o-st', '业务经理 A 带 asUid＝B 提计划：仍落 A 名下（' + (p ? p.salesOpenid : msg(r)) + '）');
  for (const [w, nm] of [['o-bt', '分公司领导'], ['o-kt', '库管'], ['o-pt', '物采'], ['o-bj', '集采领导']]) {
    const before = (S.plans || []).length + (S.orders || []).length;
    const r1 = await call(w, planEv({ asUid: 'Uo-st2', salesUid: 'Uo-st2' })), r2 = await call(w, ordEv({ asUid: 'Uo-st2', salesUid: 'Uo-st2' }));
    ok(!r1.ok && !r2.ok && (S.plans.length + S.orders.length) === before, nm + ' 带 asUid＋salesUid＝B 提计划、录出库：都拒、没落任何单（「' + msg(r1) + '」「' + msg(r2) + '」）');
  }
  r = await call('o-kt', { action: 'qOrders', asUid: 'Uo-st', mode: 'out' });
  note('库管带 asUid＝业务经理 A 读出库列表：' + (r.ok ? '通，按库管本人范围回' : '拒「' + msg(r) + '」'));
  console.log('\n三、休假代办（领导给 A 设休假，代办人 B）：B 能不能办 A 名下的事');
  r = await call('o-st', { action: 'setAway', id: 'Uo-st', cover: 'Uo-st2', from: '2026-09-19', to: '2026-09-25' });
  ok(!r.ok, '业务经理自己设休假代办：拒（「' + msg(r) + '」）');
  r = await call('o-kt', { action: 'setAway', id: 'Uo-st', cover: 'Uo-st2', from: '2026-09-19', to: '2026-09-25' });
  ok(!r.ok, '库管设休假代办：拒（「' + msg(r) + '」）');
  const pre = { doc: await call('o-st2', { action: 'qOrderDoc', id: 'oA' }), plan: await call('o-st2', { action: 'qPlanDoc', id: 'pA' }) };
  ok(!pre.plan.ok, '没设代办时 B 看 A 的计划：拒（对照）');
  r = await call('o-bt', { action: 'setAway', id: 'Uo-st', cover: 'Uo-st2', from: '2026-09-19', to: '2026-09-25' });
  const away = (S.users.find(u => u._id === 'Uo-st') || {}).away;
  ok(!r.ok, '分公司领导把 A 名下的事交给 B 代办（setAway）：按「只有运维能替别人办」不该有这个功能（现状：' + (r.ok ? '通，away.cover＝' + (away && away.cover) : '拒「' + msg(r) + '」') + '）');
  if (!away) S.users.find(u => u._id === 'Uo-st').away = { from: '2026-09-19', to: '2026-09-25', cover: 'o-st2', coverName: '演练o-st2', by: '演练', at: new Date() };
  r = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
  ok(!r.ok, '代办人 B 看 A 名下在途计划：应拒（现状：' + (r.ok ? '通' : '拒') + '）');
  r = await call('o-st3', { action: 'qPlanDoc', id: 'pA' });
  ok(!r.ok, '不是代办人的 C 看 A 名下计划：拒（对照）');
  r = await call('o-st2', { action: 'rejectCustomerPlan', planId: 'pA', note: '演练退回' });
  const pa = S.plans.find(x => x._id === 'pA');
  ok(!r.ok && pa.status === 'customer_submitted', '代办人 B 退回 A 名下的客户计划：应拒、状态不变（现状：' + (r.ok ? '通，状态变 ' + pa.status : '拒「' + msg(r) + '」') + '）');
  pa.status = 'customer_submitted';
  r = await call('o-st3', { action: 'rejectCustomerPlan', planId: 'pA', note: '演练退回' });
  ok(!r.ok && pa.status === 'customer_submitted', '不是代办人的 C 退回 A 的客户计划：拒（对照）');
  const rc = await call('o-st3', planEv({ action: 'confirmPlan', planId: 'pA' }));
  r = await call('o-st2', planEv({ action: 'confirmPlan', planId: 'pA' }));
  const pa2 = S.plans.find(x => x._id === 'pA');
  ok(!r.ok && msg(r) === msg(rc) && pa2.status === 'customer_submitted', '代办人 B 确认 A 名下的客户计划：应和不是代办人的 C 一样被拒（B：' + (r.ok ? '通，状态 ' + pa2.status + '，归属 ' + pa2.salesOpenid + '，业务经理写 ' + pa2.salesManager : '「' + msg(r) + '」') + '；C：「' + msg(rc) + '」）');
  { // 对照：运维设的代办照旧生效（byRole 凭证），代办人 B 能看 A 的在途计划
    const ua = S.users.find(u => u._id === 'Uo-st'); ua.away = null;
    r = await call('FAKE_admin', { action: 'setAway', id: 'Uo-st', cover: 'Uo-st2', from: '2026-09-19', to: '2026-09-25' });
    ok(r.ok && ua.away && ua.away.byRole === 'admin', '运维设休假代办：照旧能设（对照）　' + msg(r));
    const rv = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
    ok(rv.ok, '运维设的代办生效：代办人 B 看得到 A 名下在途计划（对照）　' + msg(rv));
    ua.away = null;
    // 问1004-61 补项：存量记录没有 byRole，按设置人（away.by 姓名）现在的岗位判
    const adm = S.users.find(u => u.role === 'admin' && u.status === 'active'), staff = S.users.find(u => u.role !== 'admin' && u.name);
    const leg = by => ({ from: '2026-09-19', to: '2026-09-25', cover: 'o-st2', coverName: 'B', by: by, at: new Date() });
    ua.away = leg(adm && adm.name);
    let rl = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
    ok(!!adm && rl.ok, '没有 byRole、设置人是在职运维的旧代办记录：照旧生效，代办人 B 看得到 A 名下在途计划　' + msg(rl));
    ua.away = leg(staff && staff.name);
    rl = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
    ok(!rl.ok, '没有 byRole、设置人不是运维的旧代办记录：不认（' + (rl.ok ? '竟生效' : '「' + msg(rl) + '」') + '）');
    { // 问1052-06：在职同名的人里有非运维——按姓名认不准，不认；同名的非运维走完撤掉，对照回到认
      const twin = { _id: 'Utwin', _openid: 'o-twin', name: adm && adm.name, role: 'boss', status: 'active', orgUnit: ua.orgUnit };
      S.users.push(twin); ua.away = leg(adm && adm.name);
      rl = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
      ok(!rl.ok, '没有 byRole、设置人姓名在职重名且有人不是运维：不认（' + (rl.ok ? '竟生效' : '「' + msg(rl) + '」') + '）');
      S.users.splice(S.users.indexOf(twin), 1);
      rl = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
      ok(rl.ok, '重名的非运维离开后：旧记录照旧认（对照）　' + msg(rl));
    }
    ua.away = leg('');
    rl = await call('o-st2', { action: 'qPlanDoc', id: 'pA' });
    ok(!rl.ok, '没有 byRole、也没有设置人的旧代办记录：一律不认（' + (rl.ok ? '竟生效' : '「' + msg(rl) + '」') + '）');
    ua.away = null;
  }
  console.log('\n四、对别人名下的单提作废');
  S.orders.push({ _id: 'oB', code: 'CKB', mode: 'out', date: '2026-09-18', createTime: new Date('2026-09-18T08:00:00+08:00'), orgUnit: TR, salesOpenid: 'o-st3', _openid: 'o-st3', salesManager: '演练o-st3', party: 'FAKE_客户B', truck: 'FAKE_车B', items: [{ spec: SPEC, grade: 'HRB400E', weight: 2, pieces: 1, salePrice: 3300 }], totalWeight: 2, rev: 1, logs: [] });
  for (const [w, nm] of [['o-st', '同单位另一业务经理'], ['o-bt', '分公司领导'], ['o-pt', '物采'], ['o-sj', '集采业务经理']]) {
    r = await call(w, { action: 'applyRequest', orderId: 'oB', type: 'void', reason: '演练' });
    ok(!r.ok, nm + ' 对 C 名下出库单提作废：拒（' + (r.ok ? '通' : '「' + msg(r) + '」') + '）');
    if (r.ok) { S.requests = S.requests.filter(x => x._id !== r.data.id); const ob = S.orders.find(x => x._id === 'oB'); delete ob.pendingReq; delete ob.reqPending; }
  }
  r = await call('o-kt', { action: 'applyRequest', orderId: 'oB', type: 'void', reason: '演练' });
  const q = r.ok && S.requests.find(x => x._id === r.data.id);
  note('库管对 C 名下出库单提作废：' + (r.ok ? '通，申请人记库管本人（' + (q && q.byName) + '），单据归属不变——库管本职纠错，是否算代办待裁' : '拒「' + msg(r) + '」'));
  console.log('\n五、指定客户的负责业务经理');
  for (const [w, nm] of [['o-st', '业务经理'], ['o-kt', '库管'], ['o-pt', '物采']]) { r = await call(w, { action: 'setCustMgr', customerName: 'FAKE_客户A', mgrUid: 'Uo-st2', ownerUnit: '' }); ok(!r.ok, nm + ' 指定客户负责经理：拒（「' + msg(r) + '」）'); }
  K.finish('d7197' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.log('d7197 异常：' + (e && e.stack || e)); process.exit(2); });
