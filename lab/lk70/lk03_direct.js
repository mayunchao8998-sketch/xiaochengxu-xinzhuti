// lk03 · 直发锁价不占现货；「已锁 X 吨」显示是否也不算直发
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, allAvail, near } = C;
(async () => {
  reset(20);
  let r = await sub(8, { lockMode: true, mode: 'direct' }); const D = r.data && r.data.id;
  ok(r.ok, '业务经理提直发锁价 8 吨（库存 20）' + (r.ok ? '' : r.msg));
  r = await call('o-b', { action: 'reviewPlan', id: D, pass: true });
  ok(r.ok && S.plans.find(p => p._id === D).status === 'locked', '批准 → locked');
  let o = await probe(); console.log('  直发锁价批准后', fmt(o));
  ok(allAvail(o, 20), '可用三处都不扣（20）');
  ok(near(o.guestLocked, 0), '客户现货页「已锁」不含直发（实际 ' + o.guestLocked + '）');
  ok(near(o.bootLocked, 0), '看板规格行「已锁」不含直发（实际 ' + o.bootLocked + '）');
  // 大于库存的直发锁价
  r = await sub(50, { lockMode: true, mode: 'direct' }); const D2 = r.data && r.data.id;
  r = await call('o-b', { action: 'reviewPlan', id: D2, pass: true });
  o = await probe(); console.log('  再锁直发 50 吨后', fmt(o));
  ok(r.ok && allAvail(o, 20), '直发 50 吨（>库存）照批、可用不动');
  await call('o-s', { action: 'fillLockTrucks', planId: D, trucks: [{ truckNo: '晋A99999', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000' }] });
  r = await call('o-s', { action: 'issuePickup', id: D });
  o = await probe(); ok(r.ok && allAvail(o, 20) && o.physical === 20, '直发出提货单：实物、可用都不动  ' + fmt(o) + (r.ok ? '' : r.msg));
  console.log(C.bad ? '\nlk03 有 ' + C.bad + ' 处不对' : '\nlk03 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
