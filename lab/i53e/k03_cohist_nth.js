// k03 X13 ① 同名公司：注册里 guestsNoKey(strict) 读成功、紧接着 coKeyHistory 里那次 guestsNoKey（非 strict）读坏 → 当没有历史，建成新主账号；批准后看老主账号的老单
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, PHONE } = H;
const { F } = require('./_fault');
const N = oid('newcomer'), OLD = oid('oldowner');
(async () => {
  base([{ _id: 'old', _openid: OLD, name: '老主', role: 'guest', company: '丁钢铁有限公司', status: 'removed', companyRole: 'owner', phone: '13900000401' }]);
  S.plans = [{ _id: 'pOld', schemeCode: 'JH0D01', status: 'completed', customerName: '丁钢铁有限公司', byRole: 'guest', _openid: OLD, rows: [{ spec: 'Φ20×12000', weight: 30, price: 3999 }], totalWeight: 30, createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'jOld', company: '丁钢铁有限公司', customerOpenid: OLD, customerName: '老主', status: 'done', createTime: new Date() }];
  PHONE.pk = '13900000999';
  const sp = await call(N, { action: 'bindPhone', code: 'pk' });
  // 只坏 coKeyHistory 里的 guestsNoKey：它是本次请求第二次「role=guest 且 companyKey 缺」的读
  let seen = 0;
  F.rules = [{ op: 'get', col: 'users', when: w => { const s = J(w); return false; } }];
  const Q = Object.getPrototypeOf(H.stub.database().collection('users')); const g0 = Q.get;
  Q.get = async function () { if (this.name === 'users' && this.w && !('companyKey' in this.w) && !('_openid' in this.w) && !('uid' in this.w) && !('phone' in this.w) && !('role' in this.w && 'status' in this.w)) { seen++; if (seen === 2) { console.log('    坏的那次读：' + (new Error().stack.split('\n').filter(l => /index.js/.test(l)).slice(0, 3).map(l => l.trim().replace(/.*cloudfunctions\//, '')).join(' <- '))); const e = new Error('timeout (iso nth)'); e.errCode = -501001; throw e; } } return g0.apply(this, arguments); };
  const r = await call(N, { action: 'register', name: '新人甲', role: 'guest', company: '丁钢铁有限公司', phone: '13900000999', phoneSig: sp.data && sp.data.phoneSig, _fv: 2 });
  Q.get = g0; F.rules = [];
  console.log('    guestsNoKey 读到第 ' + seen + ' 次；注册：' + (r.ok ? 'ok companyRole=' + (r.data.user && r.data.user.companyRole) : r.msg));
  ok(!r.ok, '同名公司第二次历史扫描读坏：应暂停注册（不当没有历史）', '放行成新主账号');
  if (r.ok) {
    const nu = S.users.find(u => u._openid === N); nu._id = 'nu';
    const ap = await call(ADM, { action: 'reviewUser', id: 'nu', pass: true });
    const mp = await call(N, { action: 'myPlans' }), pd = await call(N, { action: 'qPlanDoc', id: 'pOld' }), cs = await call(N, { action: 'custStockList' });
    console.log('    批准=' + (ap.ok ? 'ok' : ap.msg) + ' myPlans含老主老单=' + /JH0D01/.test(J(mp)) + ' qPlanDoc=' + (pd.ok ? 'ok（含单价=' + /3999/.test(J(pd)) + '）' : pd.msg) + ' custStockList含老单=' + /jOld/.test(J(cs)));
    ok(!/JH0D01/.test(J(mp)) && !pd.ok, '新主账号看不到老主账号的老单', 'myPlans/qPlanDoc 拿到老主的计划');
  }
  // 对照：不坏
  base([{ _id: 'old', _openid: OLD, name: '老主', role: 'guest', company: '丁钢铁有限公司', status: 'removed', companyRole: 'owner', phone: '13900000401' }]);
  const sp2 = await call(N, { action: 'bindPhone', code: 'pk' });
  const r2 = await call(N, { action: 'register', name: '新人甲', role: 'guest', company: '丁钢铁有限公司', phone: '13900000999', phoneSig: sp2.data && sp2.data.phoneSig, _fv: 2 });
  ok(!r2.ok && r2.msg === '该公司已有历史记录，请联系运维', '（对照）不坏时拒：' + (r2.msg || 'ok'));
  H.end('k03');
})().catch(e => { console.error(e); process.exit(2); });
