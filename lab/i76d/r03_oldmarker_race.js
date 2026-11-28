// r03 5ei ③：老格式（没 pid）标记补写期间，新失败记了带 pid 的好标记——按「没 pid」清会不会误清
const H = require('./_h');
const { S, ok, call, J, U, base, ADM, SA, BOSS } = H;
// 2026-09-26 审核 5eu：取桩要和 load.js 同一个实例（按包名走 node_modules）；按相对路径取，快照里 node_modules 软链到工作区时是两份桩，注入打不到云函数用的那份
const sdk = require('wx-server-sdk');
const C = sdk.database().collection('oplogs'); const P = Object.getPrototypeOf(C);
const oldU = (id, extra) => Object.assign({ _id: id, _openid: '', name: id, role: 'keeper', status: 'active', identityAuditPending: { at: new Date(1700000000000), rec: { kind: 'identityBind', act: '绑定微信', userId: id } } }, extra || {});
(async () => {
  // A 补写 oplogs 的那一刻，账号被写成新的带 pid 标记
  base([oldU('u1')]);
  const a0 = P.add; let armed = true;
  P.add = async function (o) { if (armed && this.name === 'oplogs' && o && o.data && String(o.data._id || '').indexOf('idaud_u1_') === 0) { armed = false; U('u1').identityAuditPending = { pid: 'newpid', at: new Date(), rec: { kind: 'identityBind', act: '解除微信绑定', userId: 'u1' } }; } return a0.apply(this, arguments); };
  await call(ADM, { action: 'qTodo' });
  P.add = a0;
  console.log('  A 竞态后 u1 标记=' + J(U('u1').identityAuditPending && U('u1').identityAuditPending.pid) + ' late 条数=' + S.oplogs.filter(l => l.late).length);
  ok(U('u1').identityAuditPending && U('u1').identityAuditPending.pid === 'newpid', '老格式补写期间新记的带 pid 标记不被误清');
  await call(ADM, { action: 'qTodo' });
  ok(!U('u1').identityAuditPending && S.oplogs.filter(l => l.late).length === 2, '下一次运维调用把新标记补上并清掉');
  // B 非运维 / Timer 伪装
  for (const [n, o] of [['业务甲', SA], ['领导甲', BOSS]]) {
    base([oldU('u2')]);
    await call(o, { action: 'qTodo' }); await call(o, { Type: 'Timer' }).catch(() => null);
    ok(!!U('u2').identityAuditPending && S.oplogs.filter(l => l.late).length === 0, n + ' 触发不了老格式清理/补写');
  }
  // C 老格式两次都没 at：同一人两条，第二条会不会被当重复直接清（丢审计）
  base([Object.assign(oldU('u3'), { identityAuditPending: { rec: { kind: 'identityBind', act: '绑定微信', userId: 'u3' } } })]);
  await call(ADM, { action: 'qTodo' });
  U('u3').identityAuditPending = { rec: { kind: 'identityBind', act: '解除微信绑定', userId: 'u3' } };
  await call(ADM, { action: 'qTodo' });
  const lates = S.oplogs.filter(l => l.late);
  console.log('  C 同人两条无 pid 无 at：late 条数=' + lates.length + ' ids=' + J(lates.map(l => l._id)) + ' 标记剩=' + J(U('u3').identityAuditPending));
  H.end('r03');
})().catch(e => { console.error(e); process.exit(2); });
