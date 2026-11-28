// lk05 · 出提货单建单失败 / 中途抛错：锁能不能原样回到 locked
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, allAvail, near, DB, SPEC, truck } = C;
const QP = Object.getPrototypeOf(DB.collection('plans'));
const AP = Object.getPrototypeOf(DB.collection('orders').aggregate());
const origAdd = QP.add, origEnd = AP.end;
let failAdd = 0, failAddSkip = 0, failAgg = 0, aggSkip = 0;
QP.add = async function (o) {
  if (this.name === 'orders' && failAdd > 0 && o && o.data && o.data.planId) { if (failAddSkip > 0) failAddSkip--; else { failAdd--; const e = new Error('database request timeout (lk05)'); e.errCode = -501001; throw e; } }
  return origAdd.call(this, o);
};
AP.end = async function () { if (failAgg > 0) { if (aggSkip > 0) aggSkip--; else { failAgg--; const e = new Error('database request timeout (lk05 agg)'); e.errCode = -501001; throw e; } } return origEnd.call(this); };
const fill = (id, n) => call('o-s', { action: 'fillLockTrucks', planId: id, trucks: Array.from({ length: n || 1 }, (_, i) => ({ truckNo: '晋A8888' + i, driver: '司机' + i, driverPhone: '1300000000' + i, driverIdNo: '00000000000000000' + i })) });
const lockOne = async (w) => { const r = await sub(w, { lockMode: true }); const id = r.data.id; await call('o-b', { action: 'reviewPlan', id, pass: true }); await fill(id); return id; };
(async () => {
  console.log('\n【F1】单车：建出库单那一步写失败');
  reset(20); let L = await lockOne(8); const rev0 = S.plans.find(p => p._id === L);
  const before = { reviewBy: rev0.reviewBy, planDate: rev0.planDate };
  failAdd = 1;
  let r = await call('o-s', { action: 'issuePickup', id: L });
  let p = S.plans.find(x => x._id === L); let o = await probe();
  console.log('  返回：', r.ok ? '成功' : r.msg, '｜状态', p.status, 'lockMode', p.lockMode, '｜reviewBy', JSON.stringify(p.reviewBy), '(原 ' + before.reviewBy + ')');
  ok(!r.ok && p.status === 'locked' && p.lockMode === true && allAvail(o, 12) && near(o.bootLocked, 8), '回到 locked、仍占 8、可用 12  ' + fmt(o));
  ok(p.reviewBy === before.reviewBy, '批准人留痕没被清掉（实际 reviewBy=' + JSON.stringify(p.reviewBy) + '）');
  r = await call('o-s', { action: 'issuePickup', id: L }); o = await probe();
  ok(r.ok && o.physical === 12 && allAvail(o, 12), '恢复后再出一次：成功，只扣一次  ' + fmt(o) + (r.ok ? '' : r.msg));

  console.log('\n【F2】多车：第 2 车建单失败（第 1 车已建）');
  reset(20);
  r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', lockMode: true, trucks: [truck(5, false), truck(4, false)] });
  const M = r.data.id; await call('o-b', { action: 'reviewPlan', id: M, pass: true }); await fill(M, 2);
  failAdd = 1; failAddSkip = 1;
  r = await call('o-s', { action: 'issuePickup', id: M });
  p = S.plans.find(x => x._id === M); o = await probe();
  const live = S.orders.filter(x => x.planId === M && !x.voided).length;
  ok(!r.ok && p.status === 'locked' && live === 0 && allAvail(o, 11) && o.physical === 20, '整批作废、回到 locked、仍占 9  ' + fmt(o) + '｜有效单 ' + live + '｜' + r.msg);

  console.log('\n【F3】出提货单时读结存（聚合）超时——抛错不是 fail');
  reset(20); L = await lockOne(8);
  failAgg = 1;
  r = await call('o-s', { action: 'issuePickup', id: L });
  failAgg = 0;
  p = S.plans.find(x => x._id === L); o = await probe();
  console.log('  返回：', r.ok ? '成功' : r.msg, '｜状态', p.status, 'lockMode', p.lockMode);
  ok(p.status === 'locked' && p.lockMode === true, '抛错后应回 locked（实际 ' + p.status + ' / lockMode ' + p.lockMode + '）');
  ok(allAvail(o, 12), '可用应仍 12（实际 ' + fmt(o) + '）');
  const q = await call('o-b', { action: 'qPlans', status: 'pending' });
  const inBoss = ((q.data || [])).some(x => String(x._id) === String(L));
  console.log('  领导「待审批」列表里出现这张已付款锁价单：', inBoss);
  r = await call('o-s', { action: 'issuePickup', id: L });
  console.log('  业务经理再点出提货单：', r.ok ? '成功' : r.msg);
  r = await call('o-s', { action: 'fillLockTrucks', planId: L, trucks: [] });
  console.log('  再补司机：', r.ok ? '成功' : r.msg);
  // 窗口已放掉的 8 吨被别人拿走
  r = await sub(20); console.log('  此时业务经理提 20 吨：', r.ok ? '提交成功（锁的 8 吨已不算占用）' : r.msg);
  console.log(C.bad ? '\nlk05 有 ' + C.bad + ' 处不对' : '\nlk05 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
