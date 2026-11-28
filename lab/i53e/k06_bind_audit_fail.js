// k06 X13 ②：绑定审计写失败 → 回结果未明；再点一次会怎样（同码、新码、带 reqId 重交、renewOf）；会不会双绑；分发层审计会不会把它记成 denied
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM, stub } = H;
const X = oid('wrongX'), Y = oid('otherY');
const Q = Object.getPrototypeOf(stub.database().collection('oplogs'));
const add0 = Q.add; let failIB = 0;
Q.add = async function (o) { if (this.name === 'oplogs' && failIB > 0 && o && o.data && o.data.kind === 'identityBind') { failIB--; const e = new Error('timeout (iso)'); e.errCode = -501001; throw e; } return add0.apply(this, arguments); };
const tk = async o => { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; };
const twoOf = o => S.users.filter(u => u._openid === o || u.uid === o).map(u => u._id);
(async () => {
  for (const withReq of [false, true]) {
    console.log('\n== 首绑 m1 ← X，身份审计写失败（' + (withReq ? '带 reqId' : '不带 reqId') + '） ==');
    base([MIG('m1', { name: '韩会计', role: 'keeper', phone: '13911112222' }), MIG('m2', { name: '周会计', role: 'keeper', phone: '13911113333' })]);
    const code = await tk(X), rid = 'r' + require('crypto').randomBytes(16).toString('hex');
    failIB = 1;
    const ev = { action: 'adminBindUser', id: 'm1', code: code, basis: '当面核对' }; if (withReq) ev.reqId = rid;
    const r = await call(ADM, ev);
    ok(!r.ok && r.unknown === true && r.msg === '还没确认是否提交上', '审计没记上 → 回结果未明：' + J(r));
    console.log('    实际：m1._openid=' + (U('m1')._openid === X ? 'X（已绑上）' : '未绑'));
    const au = S.oplogs.filter(l => l.action === 'adminBindUser');
    console.log('    分发层审计：' + J(au.map(l => ({ result: l.result, reason: l.reason, after: l.after && Object.keys(l.after) }))));
    ok(!au.some(l => l.result === 'denied'), '【口径】身份已改、分发层审计不该记成 denied（被拒）', '分发层留痕 result=denied reason=' + (au[0] && au[0].reason) + '——唯一的留痕说「被拒」，实际已绑上，核实的人会被误导');
    // 再点一次：同码
    let r2 = await call(ADM, Object.assign({}, ev, withReq ? { reqId: rid } : {}));
    console.log('    同码再点：' + J(r2));
    // 对方刷新拿新码
    const t3 = await call(X, { action: 'bindTicket' });
    console.log('    X 再要码：' + (t3.ok ? 'ok' : t3.msg));
    // 绑到 m2
    const r4 = t3.ok ? await call(ADM, { action: 'adminBindUser', id: 'm2', code: t3.data.code, basis: '当面核对' }) : { ok: false, msg: '无码' };
    ok(twoOf(X).length === 1, '不会双绑：X 只对上 ' + J(twoOf(X)) + '；绑 m2=' + (r4.ok ? 'ok' : r4.msg));
    if (withReq) {
      const r5 = await call(ADM, Object.assign({}, ev, { reqId: 'r' + require('crypto').randomBytes(16).toString('hex'), renewOf: rid }));
      console.log('    renewOf 再交：' + J(r5));
      const rr = (S.reqResults || []).find(x => x._id === rid) || (S.reqResults || []).find(x => String(x._id).indexOf(rid) >= 0);
      console.log('    reqResults 该编号：' + J(rr && { code: rr.code, action: rr.action, openid: rr.openid && (rr.openid.length > 12 ? '全文' : rr.openid) }));
    }
  }
  console.log('\n== 解除，审计写失败 ==');
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  failIB = 1;
  const u1 = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'k1', basis: '绑错人' });
  const u2 = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'k1', basis: '绑错人' });
  ok(u1.unknown === true && !u2.ok && (U('k1').revokedOpenids || []).length === 1, '解除审计失败回未明；再点回「' + u2.msg + '」，作废记录只一条：' + J(U('k1').revokedOpenids));
  console.log('\n== 换绑 wrong，审计写失败后再点 ==');
  base([{ _id: 'k1', _openid: X, uid: X, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  const cy = await tk(Y); failIB = 1;
  const w1 = await call(ADM, { action: 'adminBindUser', id: 'k1', code: cy, basis: '当面核对', rebind: true, rebindKind: 'wrong' });
  const cy2 = await tk(Y);
  const w2 = await call(ADM, { action: 'adminBindUser', id: 'k1', code: cy2 || '000000', basis: '当面核对', rebind: true, rebindKind: 'wrong' });
  ok(w1.unknown === true && !w2.ok && U('k1')._openid === Y && (U('k1').revokedOpenids || []).length === 1, 'wrong 换绑审计失败回未明；再要码=' + (cy2 ? '给码' : '拒') + '，再点=' + w2.msg + '；revoked 条数 ' + (U('k1').revokedOpenids || []).length);
  H.end('k06');
})().catch(e => { console.error(e); process.exit(2); });
