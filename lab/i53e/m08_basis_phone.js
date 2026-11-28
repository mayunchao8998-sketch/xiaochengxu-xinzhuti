// m08 解除原因（自由填）里的手机号、身份证号：identityBind 审计、分发层审计、待补标记里是不是原样
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, stub } = H;
const X = oid('xxbasis');
const Q = Object.getPrototypeOf(stub.database().collection('oplogs'));
const add0 = Q.add; let failIB = 0;
Q.add = async function (o) { if (this.name === 'oplogs' && failIB > 0 && o && o.data && o.data.kind === 'identityBind' && !o.data.late) { failIB--; const e = new Error('timeout'); e.errCode = -501001; throw e; } return add0.apply(this, arguments); };
(async () => {
  const PH = '13912345678', IDN = '140102199001011234';
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  const r = await call(ADM, { action: 'adminUnbindUser', id: 'k1', basis: '本人' + PH + '来电，身份证' + IDN, unbindKind: 'wrong' });
  const ib = S.oplogs.filter(l => l.kind === 'identityBind'), dsp = S.oplogs.filter(l => l.action === 'adminUnbindUser');
  console.log('    identityBind.basis=' + J(ib.map(l => l.basis)) + '\n    分发层 before/after/note=' + J(dsp.map(l => [l.note, l.before, l.after])).slice(0, 300));
  ok(!ib.some(l => J(l).indexOf(PH) >= 0 || J(l).indexOf(IDN) >= 0), 'identityBind 审计里原因的手机号 / 身份证号打码');
  ok(!dsp.some(l => J(l).indexOf(PH) >= 0 || J(l).indexOf(IDN) >= 0), '分发层审计里打码');
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  failIB = 1;
  await call(ADM, { action: 'adminUnbindUser', id: 'k1', basis: '本人' + PH + '来电', unbindKind: 'unbind' });
  const pd = U('k1').identityAuditPending;
  ok(pd && J(pd).indexOf(PH) < 0, '待补标记里原因的手机号打码：' + J(pd && pd.rec && pd.rec.basis));
  H.end('m08');
})().catch(e => { console.error(e); process.exit(2); });
