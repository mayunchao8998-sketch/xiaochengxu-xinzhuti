// n04 53f ④：坏标记另清——谁能触发、会不会清掉别人的好标记、rec 为 null / 空串 / 0 的坏标记会不会仍饿死
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, BOSS, BB, KP, SA, GA, GB, WX, api, as } = H;
const STR = oid('stranger');
const good = (id, pid) => ({ _id: id, _openid: '', name: id, role: 'keeper', status: 'active', identityAuditPending: { pid: pid, at: new Date(), rec: { kind: 'identityBind', act: '绑定微信', userId: id } } });
const badU = (id, pd) => ({ _id: id, _openid: '', name: id, role: 'keeper', status: 'active', identityAuditPending: pd });
const late = () => S.oplogs.filter(l => l.late);
(async () => {
  console.log('== ① 非运维（含未注册、带 Type:Timer、带 pid 参数）触发不了清坏标记 ==');
  for (const [n, o] of [['客户甲', GA], ['闻喜库', WX], ['业务甲', SA], ['库管甲', KP], ['分领导乙', BB], ['领导甲', BOSS], ['陌生人', STR]]) {
    base([badU('b1', { pid: 'x', at: new Date() }), badU('b2', null), good('g1', 'gp')]);
    for (const ev of [{ action: 'qTodo' }, { action: 'me' }, { Type: 'Timer', TriggerName: 'lockSweep' }, { action: 'flushIdentityAudit' }, { action: 'adminUnbindUser', id: 'g1', unbindKind: 'unbind', basis: '测' }, { action: 'qUsers', identityAuditPending: null }])
      await call(o, ev).catch(() => null);
    const kept = !!U('b1').identityAuditPending && U('b2').identityAuditPending === null && !!U('g1').identityAuditPending && late().length === 0;
    ok(kept, n + '：6 种调用后坏标记、好标记都在，没补写');
  }
  console.log('== ② 运维一次调用：坏标记清、好标记补写后清；清坏标记不碰好标记 ==');
  base([badU('b1', { pid: 'x', at: new Date() }), badU('b3', { at: new Date() }), good('g1', 'gp'), good('g2', undefined)]);
  delete U('g2').identityAuditPending.pid;
  await call(ADM, { action: 'qTodo' });
  console.log('    剩：' + J(S.users.filter(u => u.identityAuditPending !== undefined).map(u => u._id)) + '；补写 ' + late().length + ' 条');
  ok(!('identityAuditPending' in U('b1')) && !('identityAuditPending' in U('b3')) && !U('g1').identityAuditPending && !U('g2').identityAuditPending && late().length === 2, '坏的清、好的两条补上（含无 pid 老格式）');
  console.log('== ③ 竞态：读坏标记之后、清之前，它被真写成带 rec 的好标记 ==');
  base([badU('b1', { pid: 'x', at: new Date() })]);
  // 2026-09-26 审核 5eu：取桩和 load.js 同一实例（按包名），快照里相对路径会取到另一份
  const UQ = Object.getPrototypeOf(require('wx-server-sdk').database().collection('users'));
  const u0 = UQ.update; let armed = true;
  UQ.update = async function () { if (armed && this.name === 'users' && J(this.w || {}).indexOf('"b1"') >= 0 && J(this.w || {}).indexOf('rec') >= 0) { armed = false; U('b1').identityAuditPending = { pid: 'real', at: new Date(), rec: { kind: 'identityBind', userId: 'b1' } }; } return u0.apply(this, arguments); };
  await call(ADM, { action: 'qTodo' });
  UQ.update = u0;
  ok(U('b1').identityAuditPending && U('b1').identityAuditPending.pid === 'real', '清坏标记时它刚变成好的：不被误清（' + J(U('b1').identityAuditPending && U('b1').identityAuditPending.pid) + '）');
  console.log('== ④ rec 为 null / "" / 0 的坏标记 20 个在前，好标记会不会饿死 ==');
  for (const [nm, v] of [['null', null], ['空串', ''], ['0', 0], ['false', false]]) {
    base([]);
    for (let i = 0; i < 20; i++) S.users.push(badU('a' + String(i).padStart(2, '0'), { pid: 'q' + i, at: new Date(), rec: v }));
    S.users.push(good('zz', 'good'));
    for (let i = 0; i < 3; i++) await call(ADM, { action: 'qTodo' });
    const starve = !!U('zz').identityAuditPending, left = S.users.filter(u => u._id !== 'zz' && u.identityAuditPending).length;
    console.log('    rec=' + nm + '：好标记 zz ' + (starve ? '★三次运维调用仍补不上' : '补上了') + '；坏标记剩 ' + left);
    ok(!starve, 'rec=' + nm + ' 的坏标记不饿死好标记');
  }
  H.end('n04');
})().catch(e => { console.error(e); process.exit(2); });
