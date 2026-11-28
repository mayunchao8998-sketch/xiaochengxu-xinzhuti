// lk04 · issuePickup 的 locked→pending 翻转到建单之间的窗口；两人同时出提货单
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, allAvail, near, DB, SPEC } = C;
const QP = Object.getPrototypeOf(DB.collection('plans'));
const origUpd = QP.update, origAdd = QP.add;
let gate = null, gateAt = null;   // gateAt: 'flip' | 'add'
QP.update = async function (o) {
  const r = await origUpd.call(this, o);
  if (gateAt === 'flip' && this.name === 'plans' && o && o.data && o.data.status === 'pending' && o.data.lockMode === false && gate) { const g = gate; gate = null; await g.p; }
  return r;
};
QP.add = async function (o) {
  if (gateAt === 'add' && this.name === 'orders' && gate && o && o.data && o.data.planId === gate.plan) { const g = gate; gate = null; await g.p; }
  return origAdd.call(this, o);
};
const mkGate = (plan) => { let rel; const p = new Promise(r => { rel = r; }); return { p, rel, plan }; };
const lockOne = async (w) => { const r = await sub(w, { lockMode: true }); const id = r.data.id; await call('o-b', { action: 'reviewPlan', id, pass: true });
  await call('o-s', { action: 'fillLockTrucks', planId: id, trucks: [{ truckNo: '晋A88888', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000' }] }); return id; };
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  console.log('\n【A】窗口停在「翻成 pending 之后、复核之前」：窗口里别人提 15 吨并被批');
  reset(20); let L = await lockOne(8);
  let o = await probe(); ok(allAvail(o, 12), '锁 8 后可用 12');
  gateAt = 'flip'; gate = mkGate(L);
  const g = gate;
  const pIssue = call('o-s', { action: 'issuePickup', id: L });
  for (let i = 0; i < 50; i++) await tick();
  console.log('  窗口里：计划状态 =', S.plans.find(p => p._id === L).status, ' lockMode =', S.plans.find(p => p._id === L).lockMode);
  o = await probe(); console.log('  窗口里', fmt(o));
  ok(allAvail(o, 12), '窗口里三处仍应 12（实际客户现货 ' + o.guest + '、提计划闸 ' + o.submit + '、审批复核 ' + o.review + '）');
  let r = await sub(15); const P = r.data && r.data.id;
  console.log('  窗口里业务经理提 15 吨：', r.ok ? '提交成功' : r.msg);
  if (P) { r = await call('o-b', { action: 'reviewPlan', id: P, pass: true }); console.log('  窗口里领导批 15 吨：', r.ok ? '批准、建单' : r.msg); }
  g.rel(); const ri = await pIssue;
  console.log('  出提货单结果：', ri.ok ? '成功' : ri.msg);
  o = await probe(); console.log('  结束', fmt(o));
  ok(o.physical >= 0 && o.guest >= 0 && o.review >= 0, '结束后「结存 − 已锁」不为负（实物 ' + o.physical + '，已锁 ' + o.bootLocked + '，可用应为 ' + (o.physical - o.bootLocked) + '）');
  ok(!(P && S.plans.find(p => p._id === P).status === 'approved'), '窗口里别人的 15 吨不该被批出');

  console.log('\n【B】窗口停在「复核已过、出库单还没写」：别人提 15 吨并被批');
  reset(20); L = await lockOne(8);
  gateAt = 'add'; gate = mkGate(L); const g2 = gate;
  const pIssue2 = call('o-s', { action: 'issuePickup', id: L });
  for (let i = 0; i < 200 && gate; i++) await tick();
  console.log('  停住时 gate 已触发 =', !gate, ' 计划状态 =', S.plans.find(p => p._id === L).status);
  r = await sub(15); const P2 = r.data && r.data.id; console.log('  窗口里提 15 吨：', r.ok ? '提交成功' : r.msg);
  if (P2) { r = await call('o-b', { action: 'reviewPlan', id: P2, pass: true }); console.log('  窗口里批 15 吨：', r.ok ? '批准、建单' : r.msg); }
  g2.rel(); const ri2 = await pIssue2; console.log('  出提货单结果：', ri2.ok ? '成功' : ri2.msg);
  o = await probe(); console.log('  结束', fmt(o));
  ok(o.physical >= 0, '实物结存不为负（实际 ' + o.physical + '）');

  console.log('\n【C】两人同时对同一锁价单出提货单');
  reset(20); L = await lockOne(8); gateAt = null;
  const [x1, x2] = await Promise.all([call('o-s', { action: 'issuePickup', id: L }), call('o-a', { action: 'issuePickup', id: L })]);
  const n = S.orders.filter(x => x.planId === L && !x.voided).length;
  o = await probe();
  console.log('  业务经理：', x1.ok ? '成功' : x1.msg, '｜运维：', x2.ok ? '成功' : x2.msg);
  ok((x1.ok ^ x2.ok) && n === 1 && o.physical === 12 && allAvail(o, 12), '只出一张单、只扣一次（单数 ' + n + '）  ' + fmt(o));
  console.log(C.bad ? '\nlk04 有 ' + C.bad + ' 处不对' : '\nlk04 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
