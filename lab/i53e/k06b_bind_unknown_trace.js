// k06b 绑定审计失败回「结果未明」之后，前端三条出路各自拿到什么（qReqResult / reqVerifyOpen / 再交一次）
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM, stub } = H;
const X = oid('wrongX');
const Q = Object.getPrototypeOf(stub.database().collection('oplogs'));
const add0 = Q.add; let failIB = 0;
Q.add = async function (o) { if (this.name === 'oplogs' && failIB > 0 && o && o.data && o.data.kind === 'identityBind') { failIB--; const e = new Error('timeout (iso)'); e.errCode = -501001; throw e; } return add0.apply(this, arguments); };
(async () => {
  base([MIG('m1', { name: '韩会计', role: 'keeper', phone: '13911112222' })]);
  const code = (await call(X, { action: 'bindTicket' })).data.code, rid = 'r' + require('crypto').randomBytes(16).toString('hex');
  failIB = 1;
  const ev = { action: 'adminBindUser', id: 'm1', code: code, basis: '当面核对', reqId: rid };
  const r = await call(ADM, ev);
  console.log('    提交：' + J(r) + '；m1 已绑=' + (U('m1')._openid === X));
  const q = await call(ADM, { action: 'qReqResult', id: rid });
  console.log('    查结果（前端「查看这张单现在的状态」）：' + J(q));
  ok(!(q.ok && q.data && q.data.found && q.data.code === 'rejected'), '身份已改：查结果不能回 rejected（前端会弹「没有办成」）', 'qReqResult code=' + (q.data && q.data.code) + ' msg=' + (q.data && q.data.msg));
  const v = await call(ADM, { action: 'reqVerifyOpen', id: rid, body: { id: 'm1', code: code, basis: '当面核对' } });
  console.log('    转运维核实：' + J(v));
  ok(v.ok && v.data && v.data.status === 'verify', '能转运维核实（X13 ②「结果未明待核」）', '转核实=' + (v.ok ? J(v.data) : v.msg));
  H.end('k06b');
})().catch(e => { console.error(e); process.exit(2); });
