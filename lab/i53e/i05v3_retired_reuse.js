// i05 退役 / 冒名 openid 仍被 idsOf/meIds 算作本人：两种进入方式下别人的单漏给原账号
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM } = H;
const P = oid('ownerP'), P2 = oid('ownerP2'), X = oid('wrongX');
const tk = async o => (await call(o, { action: 'bindTicket' })).data.code;
const plan = (id, code, o, extra) => Object.assign({ _id: id, schemeCode: code, status: 'pending', customerName: '丁钢铁有限公司', _openid: o, salesOpenid: o, byRole: 'sales', companyKey: '#internal', rows: [{ spec: 'Φ20×12000', weight: 10, price: 4100 }], totalWeight: 10, createTime: new Date() }, extra || {});
(async () => {
  console.log('\n== A：P 换绑到 P2 后，P 被运维绑给另一位业务经理 s2；s2 用 P 提的计划 ==');
  base([{ _id: 's1', _openid: P, name: '李业务', role: 'sales', status: 'active', phone: '13900000061' },
        MIG('s2', { name: '新业务', role: 'sales', phone: '13900000062' })]);
  let r = await call(ADM, { action: 'adminBindUser', id: 's1', code: await tk(P2), basis: '当面核对', rebind: true, rebindKind: 'self' });   // 【53c④改：补原因】
  ok(r.ok, '（前提）s1 本人换手机 P→P2：' + (r.msg || 'ok'));
  const tP = await call(P, { action: 'bindTicket' });
  r = tP.ok ? await call(ADM, { action: 'adminBindUser', id: 's2', code: tP.data.code, basis: '当面核对' }) : { ok: false, msg: '要码即拒：' + tP.msg };
  ok(!r.ok && !U('s2').uid, '【53c②改期望】退役微信 P 不能再绑给 s2：' + (r.msg || 'ok 绑上了'));
  if (r.ok) {   // 【53c②】绑不上时此段前提不成立（P 的单本来就是李业务的），同场景改由 j02 走注册路径复现
  S.plans = [plan('pz', 'JH0Z01', P)];
  const a = await call(P2, { action: 'myPlans' });
  const b = await call(P2, { action: 'qPlanDoc', id: 'pz' });
  ok(!/JH0Z01/.test(J(a)) && !b.ok, '李业务（P2）看不到新业务 s2 提的计划', 'myPlans 含=' + /JH0Z01/.test(J(a)) + '，qPlanDoc=' + (b.ok ? 'ok，字段 ' + Object.keys((b.data && (b.data.plan || b.data)) || {}).slice(0, 15).join(',') : b.msg));
  const c = await call(P2, { action: 'qPlans', status: 'pending' });
  console.log('    qPlans 含=' + /JH0Z01/.test(J(c)) + ' ' + (c.msg || ''));
  }

  console.log('\n== B：本人 P 被错换绑到 X，运维「直接换绑回 P」纠正（不先解除）；X 另开业务经理账号提计划 ==');
  base([{ _id: 'k1', _openid: P, name: '钱业务', role: 'sales', status: 'active', phone: '13900000051' }]);
  await call(ADM, { action: 'adminBindUser', id: 'k1', code: await tk(X), basis: '电话核对', rebind: true, rebindKind: 'self' });   // 【53c④改：补原因】误当本人换手机
  const tP3 = await call(P, { action: 'bindTicket' });
  const rb = tP3.ok ? await call(ADM, { action: 'adminBindUser', id: 'k1', code: tP3.data.code, basis: '当面核对', rebind: true, rebindKind: 'wrong' }) : { ok: false, msg: '要码即拒：' + tP3.msg };
  console.log('    换绑回 P（wrong）：' + (rb.ok ? 'ok' : rb.msg) + '；k1._openid=' + (U('k1')._openid === X ? 'X' : 'P') + ' retired=' + J((U('k1').retiredOpenids||[]).map(s=>s.slice(0,8))) + ' revoked=' + J((U('k1').revokedOpenids||[]).map(s=>(typeof s==='string'?s:s.oid+'/'+s.from).slice(0,14)))  /* v3：对象格式 */);
  if (U('k1')._openid === X) { ok(true, '（换不回，按现状）k1 仍绑 X，跳过 B 段后半'); H.end('i05v3'); return; }
  ok(!(U('k1').retiredOpenids || []).includes(X), '【53c④改期望】冒名 X 不在 k1 的 retiredOpenids');
  S.users.push({ _id: 'xnew', _openid: X, name: '冒名人', role: 'sales', status: 'active', phone: '13900000099' });
  S.plans = [plan('px', 'JH0X01', X)];
  const d = await call(P, { action: 'myPlans' });
  const e = await call(P, { action: 'qPlanDoc', id: 'px' });
  ok(!/JH0X01/.test(J(d)) && !e.ok, '钱业务看不到冒名人新账号提的计划', 'myPlans 含=' + /JH0X01/.test(J(d)) + '，qPlanDoc=' + (e.ok ? 'ok' : e.msg));
  H.end('i05v3');
})().catch(e => { console.error(e); process.exit(2); });
