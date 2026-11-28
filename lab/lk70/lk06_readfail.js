// lk06 · 已锁读失败（livePlanReservedBySpec .catch → 已锁按 0）能否批出超卖；其它库存计算的读失败
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, allAvail, near, DB, SPEC } = C;
// 只坏「status in [locked]」那种读（livePlanReservedBySpec）；expireLocks / lockedReservedBySpec 用的是 status:'locked' 字符串，不受影响
const onlyLive = w => w && w.status && typeof w.status === 'object' && JSON.stringify(w.status.v || '') === '["locked"]';
const breakLive = () => { S.__throwNth = { col: 'plans', skip: 0, when: onlyLive }; };
const lockOne = async (w) => { const r = await sub(w, { lockMode: true }); const id = r.data.id; await call('o-b', { action: 'reviewPlan', id, pass: true }); return id; };
(async () => {
  reset(20); const L = await lockOne(8);
  let o = await probe(); ok(allAvail(o, 12), '锁 8：可用 12');
  console.log('\n【R1】提计划闸：已锁读失败');
  breakLive(); let r = await sub(15); const P = r.data && r.data.id;
  console.log('  业务经理提 15 吨（可用本应 12）：', r.ok ? '提交成功' : r.msg, '｜读坏了没：', S.__throwNth ? '没触发' : '已触发');
  ok(!r.ok, '已锁读失败时提计划应拦或报错，不应按「已锁 0」放行');
  console.log('\n【R2】审批复核：已锁读失败');
  let pid = P;
  if (!pid) { pid = 'pp15'; S.plans.push({ _id: pid, status: 'pending', mode: 'out', schemeCode: 'PP15', customerName: '演练客户', orgUnit: '公司领导', rev: 0, planDate: '2026-09-23', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 15, quotePrice: 3300 }], trucks: [C.truck(15, true, '晋B15000')] }); }
  breakLive(); r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  console.log('  领导批 15 吨：', r.ok ? '批准、建单' : r.msg, '｜读坏了没：', S.__throwNth ? '没触发' : '已触发');
  o = await probe(); console.log('  之后', fmt(o), '｜结存 − 已锁 =', (o.physical - o.bootLocked).toFixed(3));
  ok(!r.ok, '已锁读失败时审批应拦或报错，不应批出（锁价客户的 8 吨被卖掉）');
  console.log('\n【R3】锁价批准本身：已锁读失败');
  reset(20); await lockOne(8);
  r = await sub(12, { lockMode: true }); const L2 = r.data && r.data.id;   // 可用 12，提 12 刚好够
  S.orders[0].items[0].weight = 20;   // 结存不变
  const L3 = 'pl3'; S.plans.push({ _id: L3, status: 'pending', lockMode: true, mode: 'out', schemeCode: 'PL3', customerName: '演练客户', orgUnit: '公司领导', rev: 0, planDate: '2026-09-23', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 12, quotePrice: 3300 }], trucks: [C.truck(12, false)] });
  await call('o-b', { action: 'reviewPlan', id: L2, pass: true });
  breakLive(); r = await call('o-b', { action: 'reviewPlan', id: L3, pass: true });
  o = await probe(); console.log('  再批第三张锁价 12 吨：', r.ok ? '批准' : r.msg, '｜', fmt(o));
  ok(!r.ok, '已锁读失败时锁价批准应拦（否则已锁 ' + o.bootLocked + ' > 结存 ' + o.physical + '）');
  console.log('\n【R4】客户现货：已锁读失败');
  reset(20); await lockOne(8);
  breakLive(); C.as('o-g'); r = await C.api.main({ action: 'qGuestStock' });
  const gs = ((r.data && r.data.specs) || []).find(x => x.spec === SPEC) || {};
  const gl = ((r.data && r.data.locked) || []).find(x => x.spec === SPEC) || {};
  console.log('  客户看到：现货', gs.left, '｜已锁', gl.weight);
  ok(r.ok === false || near(gs.left, 12), '读失败时客户现货应报错或仍 12（实际 ' + gs.left + '，同屏已锁 ' + gl.weight + '）');
  console.log('\n【R5】结存聚合读失败（stockLeftBySpec / actGuestStock 无 catch）');
  const AP = Object.getPrototypeOf(DB.collection('orders').aggregate()); const oe = AP.end; let n = 1;
  AP.end = async function () { if (n > 0) { n--; throw Object.assign(new Error('timeout agg'), { errCode: -501001 }); } return oe.call(this); };
  r = await sub(5); console.log('  提 5 吨：', r.ok ? '提交成功' : r.msg); ok(!r.ok, '聚合坏了：提计划不放行（报错）');
  n = 1; C.as('o-g'); r = await C.api.main({ action: 'qGuestStock' }); console.log('  客户现货：', r.ok ? '返回数据' : r.msg); ok(!r.ok, '聚合坏了：客户现货报错不给假数');
  AP.end = oe;
  console.log(C.bad ? '\nlk06 有 ' + C.bad + ' 处不对' : '\nlk06 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
