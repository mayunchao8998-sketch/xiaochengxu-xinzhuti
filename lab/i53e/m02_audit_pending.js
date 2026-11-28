// m02 53e identityAuditPending：谁能触发补写、pid 能否伪造、标记里有没有 openid 全文、补写失败 / 定时器 / 重复补
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM, BOSS, BB, KP, SA, GA, GB, WX, stub, api, as } = H;
const X = oid('newXX'), Y = oid('newYY'), STR = oid('strang');
const Q = Object.getPrototypeOf(stub.database().collection('oplogs'));
const add0 = Q.add; let failIB = 0, failAll = 0, failLate = 0;
Q.add = async function (o) {
  const d = o && o.data;
  if (this.name === 'oplogs' && d && ((failIB > 0 && d.kind === 'identityBind' && !d.late) || (failLate > 0 && d.late) || failAll > 0)) {
    if (failIB > 0 && d.kind === 'identityBind' && !d.late) failIB--; else if (failLate > 0 && d.late) failLate--; else failAll--;
    const e = new Error('timeout (iso)'); e.errCode = -501001; throw e;
  }
  return add0.apply(this, arguments);
};
const tk = async o => { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; };
const pend = id => U(id).identityAuditPending;
const lateLogs = () => S.oplogs.filter(l => l.kind === 'identityBind' && l.late);
const FULL = [X, Y, ADM, KP, SA];
const hasFull = v => { const s = J(v); return FULL.some(o => s.indexOf(o) >= 0); };
const OIDRE = /o[A-Za-z0-9_-]{27}/;
(async () => {
  console.log('\n== ① 首绑审计写失败 → 记待补 ==');
  base([MIG('m1', { name: '韩会计', role: 'keeper', phone: '13911112222' }), MIG('m2', { name: '周会计', role: 'keeper', phone: '13911113333' })]);
  const c1 = await tk(X); failIB = 1;
  const r1 = await call(ADM, { action: 'adminBindUser', id: 'm1', code: c1, basis: '当面核对' });
  ok(r1.unknown === true && U('m1')._openid === X && !!pend('m1'), '回结果未明、身份已改、标记在：' + J(r1));
  console.log('    标记：' + J(pend('m1')));
  ok(!hasFull(pend('m1')) && !OIDRE.test(J(pend('m1'))), '标记里没有任何 openid 全文 / 28 位形状');
  ok(!!pend('m1').pid && /^[0-9a-f]{16}$/.test(pend('m1').pid), 'pid 服务端随机 16 hex');
  // 本人 X（刚绑上的库管）读 me / qTodo 看不到标记
  const meX = await call(X, { action: 'me' });
  ok(!/identityAuditPending|auditPending|pid/.test(J(meX)), 'X 自己的 me 回包不带标记：' + Object.keys((meX.data && meX.data.user) || {}).filter(k => /udit|pend/i.test(k)).join(','));

  console.log('\n== ② 非运维调用不触发补写 ==');
  for (const [n, o, a] of [['领导', BOSS, 'qTodo'], ['分领导', BB, 'qTodo'], ['库管', KP, 'qTodo'], ['业务', SA, 'qOrders'], ['客户', GA, 'myPlans'], ['闻喜库', WX, 'qWenxiTasks'], ['本人 X', X, 'qTodo'], ['陌生微信', STR, 'me']]) {
    await call(o, { action: a });
    await call(o, { action: 'adminBindUser', id: 'm1', code: '123456', basis: '当面核对' });
  }
  ok(!!pend('m1') && lateLogs().length === 0, '八种非运维身份各调一次读 + 一次越权写后：标记仍在、没有补写（' + lateLogs().length + ' 条）');
  // 客户端伪装定时器：Type=Timer 但有 OPENID
  const tf = await call(GA, { Type: 'Timer', TriggerName: 'lockSweep' });
  ok(!!pend('m1') && lateLogs().length === 0, '客户带 Type:Timer 调（有 OPENID）不走定时器分支：' + J(tf).slice(0, 80));

  console.log('\n== ③ 运维再点同一账号：分发层先补写，补成后照常判 ==');
  failLate = 1;   // 让分发层这次补写也失败
  const r2 = await call(ADM, { action: 'adminUnbindUser', id: 'm1', basis: '再点', unbindKind: 'unbind' });
  ok(!r2.ok && r2.msg === '已绑上，审计待补' && U('m1')._openid === X, '补写失败时再点解除：回「' + r2.msg + '」、身份不动');
  const r2b = await call(ADM, { action: 'adminBindUser', id: 'm1', code: '000000', basis: '当面核对', rebind: true, rebindKind: 'wrong' });
  console.log('    同时点换绑：' + r2b.msg);
  // 别的账号不受影响
  const c2 = await tk(Y); failLate = 1;
  const r3 = await call(ADM, { action: 'adminBindUser', id: 'm2', code: c2, basis: '当面核对' });
  ok(r3.ok && U('m2')._openid === Y, '补写失败不挡别的账号的绑定：' + (r3.msg || 'ok'));
  // 运维读动作触发补写
  await call(ADM, { action: 'qTodo' });
  ok(!pend('m1') && lateLogs().length === 1, '运维一次读动作就补上：标记清、补写一条');
  const L = lateLogs()[0] || {};
  console.log('    补写：' + J(L));
  ok(L._id && /^idaud_m1_[0-9a-f]{16}$/.test(L._id) && !hasFull(L) && L.path === 'admin' && L.userId === 'm1', '补写 _id 固定、内容无全文、path/userId 对');
  await call(ADM, { action: 'qTodo' });
  ok(lateLogs().length === 1, '再调一次不重复补');

  console.log('\n== ④ 清标记那步失败 → 下次补写撞 _id（重复）照样清，只一条 ==');
  failLate = 0; failIB = 0;
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  failIB = 1;
  const u1 = await call(ADM, { action: 'adminUnbindUser', id: 'k1', basis: '绑错人', unbindKind: 'wrong' });
  ok(u1.unknown && !!pend('k1'), '解除审计失败 → 待补');
  const pd0 = pend('k1');
  // 手工先写一条同 _id（模拟上次补写写上了、清标记没清掉）
  S.oplogs.push(Object.assign({ _id: 'idaud_k1_' + pd0.pid }, pd0.rec, { late: true }));
  await call(ADM, { action: 'qTodo' });
  ok(!pend('k1') && S.oplogs.filter(l => l._id === 'idaud_k1_' + pd0.pid).length === 1, '撞 _id 当已补：标记清、只一条');

  console.log('\n== ⑤ pid 伪造 / 借清别人的标记 ==');
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  failIB = 1; await call(ADM, { action: 'adminUnbindUser', id: 'k1', basis: '测', unbindKind: 'unbind' });
  const pdk = pend('k1');
  // 各身份带 pid / identityAuditPending 参数调各种动作
  for (const [n, o] of [['领导', BOSS], ['库管', KP], ['业务', SA], ['客户', GA]]) {
    for (const a of ['register', 'bindPhone', 'updateProfile', 'saveProfile', 'me', 'qTodo', 'adminUnbindUser', 'flushIdentityAudit', 'identityAuditFlush']) {
      await call(o, { action: a, id: 'k1', pid: pdk.pid, identityAuditPending: null, _id: 'k1' });
    }
  }
  ok(pend('k1') && pend('k1').pid === pdk.pid && lateLogs().length === 0, '四种非运维带 pid / id 调 9 个动作：标记不被清、不补写');
  // 驳回重申的人在注册包里塞 identityAuditPending
  base([{ _id: 'rj', _openid: STR, name: '驳回人', role: 'keeper', status: 'rejected', orgUnit: '仓储物流分公司', phone: '13900000099', phoneVerified: true }]);
  H.PHONE.kk = '13900000099';
  const sp = await call(STR, { action: 'bindPhone', code: 'kk' });
  const rg = await call(STR, { action: 'register', name: '驳回人', role: 'keeper', orgUnit: '仓储物流分公司', phone: '13900000099', phoneSig: sp.data && sp.data.phoneSig, identityAuditPending: { pid: 'x', rec: { kind: 'identityBind', act: '绑定微信', byName: '伪造' } } });
  ok(!U('rj').identityAuditPending, '注册包里塞 identityAuditPending 不落库（' + (rg.ok ? 'ok' : rg.msg) + '）');

  console.log('\n== ⑥ 定时器 ==');
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  failIB = 1; await call(ADM, { action: 'adminUnbindUser', id: 'k1', basis: '测', unbindKind: 'unbind' });
  failLate = 99;
  as(''); const t1 = await api.main({ Type: 'Timer', TriggerName: 'lockSweep' });
  ok(t1.ok && !!pend('k1') && t1.data && t1.data.idAudit === 0, '定时器补写失败：标记留着、其它清扫照跑、idAudit=' + J(t1.data && t1.data.idAudit) + '；回 ' + Object.keys(t1.data || {}).join(','));
  failLate = 0;
  // 读 users 失败
  const UQ = Object.getPrototypeOf(stub.database().collection('users')); const g0 = UQ.get; let ug = 1;
  UQ.get = async function () { if (this.name === 'users' && ug > 0 && J(this.w || {}).indexOf('identityAuditPending') >= 0) { ug--; const e = new Error('timeout'); e.errCode = -501001; throw e; } return g0.apply(this, arguments); };
  as(''); const t2 = await api.main({ Type: 'Timer', TriggerName: 'lockSweep' });
  ok(t2.ok && t2.data.idAudit === null && !!pend('k1'), '定时器读待补失败：idAudit=null、别的清扫照跑');
  UQ.get = g0;
  as(''); const t3 = await api.main({ Type: 'Timer', TriggerName: 'lockSweep' });
  ok(t3.ok && t3.data.idAudit === 1 && !pend('k1'), '定时器正常：补 1 条、标记清');
  // 运维读 users 失败时本次操作不受影响
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  ug = 1; UQ.get = async function () { if (this.name === 'users' && ug > 0 && J(this.w || {}).indexOf('identityAuditPending') >= 0) { ug--; const e = new Error('timeout'); e.errCode = -501001; throw e; } return g0.apply(this, arguments); };
  const q = await call(ADM, { action: 'qTodo' });
  ok(q.ok, '运维调用时补写读失败：本次操作照常');
  UQ.get = g0;

  console.log('\n== ⑦ 超过 20 个待补 ==');
  base([]);
  for (let i = 0; i < 25; i++) S.users.push({ _id: 'z' + String(i).padStart(2, '0'), _openid: '', name: 'z' + i, role: 'keeper', status: 'active', identityAuditPending: { pid: 'p' + i, at: new Date(), rec: { kind: 'identityBind', act: '绑定微信', userId: 'z' + i } } });
  await call(ADM, { action: 'qTodo' });
  const left = S.users.filter(u => u.identityAuditPending).length;
  console.log('    一次运维调用后剩 ' + left + ' 个待补');
  await call(ADM, { action: 'qTodo' });
  ok(S.users.filter(u => u.identityAuditPending).length === 0, '两次运维调用后 25 个全补完');
  // 没 rec 的坏标记会不会一直占着前 20 个名额
  base([]);
  for (let i = 0; i < 20; i++) S.users.push({ _id: 'a' + String(i).padStart(2, '0'), _openid: '', name: 'a' + i, role: 'keeper', status: 'active', identityAuditPending: { pid: 'q' + i, at: new Date() } });
  S.users.push({ _id: 'zz', _openid: '', name: 'zz', role: 'keeper', status: 'active', identityAuditPending: { pid: 'good', at: new Date(), rec: { kind: 'identityBind', act: '绑定微信', userId: 'zz' } } });
  for (let i = 0; i < 3; i++) await call(ADM, { action: 'qTodo' });
  console.log('    20 个没 rec 的坏标记在前：好的那条 zz ' + (U('zz').identityAuditPending ? '一直补不上（饿死）' : '补上了') + '；坏标记剩 ' + S.users.filter(u => u.identityAuditPending && !u.identityAuditPending.rec).length);
  H.end('m02');
})().catch(e => { console.error(e); process.exit(2); });
