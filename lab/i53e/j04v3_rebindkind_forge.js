// j04 rebindKind 伪造 / 缺省：各种取值、首绑带原因、解除带原因、非运维带原因
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM, KP, BOSS } = H;
const N = oid('newPhone');
const revFrom = (u, o) => { const x = (u.revokedOpenids || []).find(y => y === o || (y && y.oid === o)); return x === undefined ? null : (typeof x === 'string' ? 'wrong(老格式)' : x.from); };
const tk = async o => { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; };
(async () => {
  const kinds = [undefined, null, '', 'SELF', ' self', 'self ', 'Wrong', 'other', 'retired', 'revoked', 0, 1, true, ['self'], ['wrong'], { a: 1 }, 'self​'];
  for (const k of kinds) {
    base([]);
    const ev = { action: 'adminBindUser', id: 'kp', code: await tk(N), basis: '当面核对', rebind: true };
    if (k !== undefined) ev.rebindKind = k;
    const r = await call(ADM, ev);
    const u = U('kp');
    const acc = r.ok;
    const where = (u.retiredOpenids || []).includes(KP) ? 'retired' : revFrom(u, KP) ? 'revoked' : '无';
    console.log('    rebindKind=' + J(k) + ' → ' + (acc ? 'ok 旧微信进 ' + where + ' path=' + u.bindPath : r.msg));
    /* v3：5dq 存疑 6 定「数组不收」——原来数组那条放宽断言收紧成同其它取值一样拒 */ ok(!acc && r.msg === '请选换绑原因' && u._openid === KP, 'rebindKind=' + J(k) + ' 拒「请选换绑原因」', r.msg || 'ok');
  }
  // 首绑（待认领）带 rebindKind：不应写入 retired/revoked，path=admin
  base([MIG('m1', { name: '周会计', role: 'keeper' })]);
  let r = await call(ADM, { action: 'adminBindUser', id: 'm1', code: await tk(N), basis: '当面核对', rebindKind: 'wrong' });
  ok(r.ok && U('m1').bindPath === 'admin' && !U('m1').revokedOpenids && !U('m1').retiredOpenids, '首绑带 rebindKind=wrong 被忽略：path=' + U('m1').bindPath);
  // rebind 不为 true 但带 kind → 已绑定
  base([]);
  r = await call(ADM, { action: 'adminBindUser', id: 'kp', code: await tk(N), basis: '当面核对', rebind: 'true', rebindKind: 'self' });
  ok(!r.ok && U('kp')._openid === KP, 'rebind:"true"（字符串）不算换绑：' + r.msg);
  // 解除带 rebindKind=self → 仍进 revoked
  base([]);
  r = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'kp', basis: '换手机', rebindKind: 'self' });
  ok(r.ok && revFrom(U('kp'), KP) === 'unbind' && !(U('kp').retiredOpenids || []).includes(KP), '【v3 改期望：对象格式】解除带 rebindKind=self 被忽略，旧微信进 revoked 且 from=unbind（实得 ' + revFrom(U('kp'), KP) + '）');
  // 非运维带合法 kind
  base([]);
  r = await call(BOSS, { action: 'adminBindUser', id: 'kp', code: await tk(N), basis: '当面核对', rebind: true, rebindKind: 'self' });
  ok(!r.ok && U('kp')._openid === KP, '领导带 rebindKind=self 仍拒：' + r.msg);
  // basis 伪造
  base([]);
  r = await call(ADM, { action: 'adminBindUser', id: 'kp', code: await tk(N), basis: '当面核对 ', rebind: true, rebindKind: 'self' });
  ok(!r.ok, 'basis 带尾空格拒：' + r.msg);
  H.end('j04v3');
})().catch(e => { console.error(e); process.exit(2); });
