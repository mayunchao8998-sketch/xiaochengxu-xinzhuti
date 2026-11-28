// d752 · 驳回 / 撤回 / 作废：占用当场放回（wkc 2026-10-05，库存占用及时一致）
const MUT = require('./d750_mut').arm({
  canceledStillOcc: [['cloudfunctions/api/stockagg.js', "      { status: 'locked' },", "      { status: _.in(['locked', 'canceled']) },"]],   // 作废后仍算占用
  noVoidOrder: [['cloudfunctions/api/index.js', "          voided: true, voidTime: new Date(), voidBy: me.name,", "          voidTime: new Date(), voidBy: me.name,"]]   // 撤回不作废出库单
});
const C = require('./lk70/lk_common');
const { S, ok, call, reset, sub, probe } = C;
const reqOf = pid => (S.requests || []).filter(r => r.planId === pid && r.status === 'pending').slice(-1)[0];
async function approveReq(pid) { const q = reqOf(pid); if (!q) return { ok: false, msg: '没有申请' }; return call('o-b', { action: 'reviewRequest', id: q._id, pass: true, note: '同意' }); }
(async () => {
  // a 待审批驳回：提交不占，驳回前后可用都是 20
  { reset(20); const a = await sub(8, { lockMode: true }); const o1 = await probe();
    const r = await call('o-b', { action: 'reviewPlan', id: a.data.id, pass: false, note: '驳回演练' }); const o2 = await probe();
    console.log('  【a 待审批驳回】' + (r.ok ? '已驳回' : r.msg) + '｜可用 ' + o1.guest + '→' + o2.guest);
    ok(r.ok && C.allAvail(o1, 20) && C.allAvail(o2, 20), 'a 提交不占、驳回后可用仍 20'); }
  // b 锁货撤回：锁上可用 12，撤回批下当场回 20
  { reset(20); const a = await sub(8, { lockMode: true }); const A = a.data.id; await call('o-b', { action: 'reviewPlan', id: A, pass: true }); const o1 = await probe();
    const w = await call('o-s', { action: 'applyPlanWithdraw', planId: A, reason: '演练撤回' }); const r = await approveReq(A); const o2 = await probe();
    const st = S.plans.find(x => x._id === A).status;
    console.log('  【b 锁货撤回】申请 ' + (w.ok ? 'ok' : w.msg) + ' 批 ' + (r.ok ? 'ok' : r.msg) + '｜计划 ' + st + '｜可用 ' + o1.guest + '→' + o2.guest + ' 看板已锁 ' + o2.bootLocked);
    ok(C.allAvail(o1, 12) && st === 'canceled' && C.allAvail(o2, 20) && o2.bootLocked === 0, 'b 锁货撤回批下：可用当场 12→20、已锁清零'); }
  // c 锁货作废申请（撤锁放货）
  { reset(20); const a = await sub(8, { lockMode: true }); const A = a.data.id; await call('o-b', { action: 'reviewPlan', id: A, pass: true });
    const w = await call('o-s', { action: 'applyPlanChange', planId: A, type: 'void', reason: '演练作废' }); const r = await approveReq(A); const o2 = await probe();
    console.log('  【c 锁货作废】申请 ' + (w.ok ? 'ok' : w.msg) + ' 批 ' + (r.ok ? 'ok' : r.msg) + '｜计划 ' + S.plans.find(x => x._id === A).status + '｜可用 ' + o2.guest);
    ok(C.allAvail(o2, 20) && o2.bootLocked === 0, 'c 锁货作废批下：可用当场回 20'); }
  // d 普通计划已批（出库单已建）撤回：单作废、结存回 20
  { reset(20); const a = await sub(6); const A = a.data.id; await call('o-b', { action: 'reviewPlan', id: A, pass: true }); const o1 = await probe();
    const w = await call('o-s', { action: 'applyPlanWithdraw', planId: A, reason: '演练撤回' }); const r = await approveReq(A); const o2 = await probe();
    console.log('  【d 已批撤回】申请 ' + (w.ok ? 'ok' : w.msg) + ' 批 ' + (r.ok ? 'ok' : r.msg) + '｜结存 ' + o1.physical + '→' + o2.physical + ' 可用 ' + o1.guest + '→' + o2.guest);
    ok(o1.physical === 14 && C.allAvail(o1, 14) && o2.physical === 20 && C.allAvail(o2, 20), 'd 已批撤回批下：出库单作废、结存与可用当场回 20'); }
  console.log(C.bad ? '\nd752 有 ' + C.bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd752 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exit(C.bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
