// k12 X13 ①：没有账号的微信（人被物理删过）名下有乙公司老计划（无 companyKey），以丙公司注册——count 读成功、紧接着 pz 读坏 → 放行；批准后丙公司身份看乙公司老单
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, PHONE } = H;
const { F } = require('./_fault');
const N = oid('newcomer');
(async () => {
  for (const bad of [false, true]) {
    base([]);
    S.plans = [{ _id: 'pY', schemeCode: 'JH0Y01', status: 'completed', customerName: '乙钢铁有限公司', byRole: 'guest', _openid: N, rows: [{ spec: 'Φ20×12000', weight: 30, price: 3999 }], totalWeight: 30, createTime: new Date() }];
    PHONE.pk = '13900000999';
    const sp = await call(N, { action: 'bindPhone', code: 'pk' });
    if (bad) F.rules = [{ op: 'get', col: 'plans', when: w => '_openid' in w, once: true }];
    const r = await call(N, { action: 'register', name: '新人甲', role: 'guest', company: '丙钢铁有限公司', phone: '13900000999', phoneSig: sp.data && sp.data.phoneSig, _fv: 2 });
    F.rules = [];
    console.log('    ' + (bad ? 'pz 读坏' : '（对照）不坏') + '：注册 ' + (r.ok ? 'ok' : r.msg));
    if (!bad) { ok(!r.ok, '（对照）不坏时拒'); continue; }
    ok(!r.ok, 'pz 读坏：应暂停注册', '放行（' + J(r.data && r.data.user && { companyRole: r.data.user.companyRole, status: r.data.user.status }) + '）');
    if (r.ok) {
      const nu = S.users.find(u => u._openid === N); nu._id = 'nu';
      const ap = await call(ADM, { action: 'reviewUser', id: 'nu', pass: true });
      const mp = await call(N, { action: 'myPlans' }), pd = await call(N, { action: 'qPlanDoc', id: 'pY' });
      console.log('    批准=' + (ap.ok ? 'ok' : ap.msg) + ' myPlans含乙老单=' + /JH0Y01/.test(J(mp)) + ' qPlanDoc=' + (pd.ok ? 'ok 键 ' + Object.keys(pd.data.plan || pd.data).join(',') : pd.msg));
      ok(!/JH0Y01/.test(J(mp)) && !pd.ok, '丙公司身份看不到乙公司老单', 'myPlans/qPlanDoc 拿到 JH0Y01');
    }
  }
  H.end('k12');
})().catch(e => { console.error(e); process.exit(2); });
