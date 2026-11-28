// k01 退役 / 作废微信「本来就有一条被驳回 / 被移除 / 已撤回的旧账号记录」：actRegister 走 exist 分支（重申），跳过 !exist 那道 openidUse 闸
const path0 = require('path');
process.env.NODE_PATH = [path0.join(__dirname, '..', 'node_modules'), path0.join(__dirname, '..', 'vendor/node_modules')].join(path0.delimiter);
require('module').Module._initPaths();
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, PHONE } = H;
const X = oid('wrongX'), P = oid('ownerP'), P2 = oid('ownerP2'), P3 = oid('ownerP3');
const tk = async o => { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; };
const plan = (id, code, o) => ({ _id: id, schemeCode: code, status: 'pending', orgUnit: '仓储物流分公司', customerName: '丁钢铁有限公司', _openid: o, salesOpenid: o, byRole: 'sales', companyKey: '#internal', rows: [{ spec: 'Φ20×12000', weight: 10, price: 4100 }], totalWeight: 10, createTime: new Date() });
(async () => {
  for (const st of ['rejected', 'removed', 'canceled']) {
    console.log('\n== 作废（wrong）：X 名下原有一条 ' + st + ' 的业务经理申请记录；误换绑 s1 期间提了计划；纠正后 X 走重申 ==');
    base([{ _id: 's1', _openid: P, name: '钱业务', role: 'sales', orgUnit: '仓储物流分公司', status: 'active', phone: '13900000051', phoneVerified: true },
          { _id: 'xr', _openid: X, name: '冒名人', role: 'sales', orgUnit: '仓储物流分公司', status: st, phone: '13900000777', phoneVerified: true }]);
    const t = await tk(X);
    let r = await call(ADM, { action: 'adminBindUser', id: 's1', code: t, basis: '电话核对', rebind: true, rebindKind: 'self' });
    console.log('    （前提）误换绑 P→X：' + (r.ok ? 'ok' : r.msg + ' 要码=' + (t ? 'ok' : '拒')));
    if (!r.ok) { ok(true, st + '：X 有旧记录时连误绑都绑不上：' + r.msg); continue; }
    S.plans = [plan('pX', 'JH0X01', X)];
    r = await call(ADM, { action: 'adminBindUser', id: 's1', code: await tk(P3), basis: '当面核对', rebind: true, rebindKind: 'wrong' });
    ok(r.ok, '（前提）纠正 wrong：' + (r.msg || 'ok'));
    const rg = await call(X, { action: 'register', name: '冒名人', role: 'sales', orgUnit: '仓储物流分公司', phone: '13900000777', _fv: 2 });
    console.log('    X 重申：' + (rg.ok ? 'ok ' + J(rg.data && rg.data.user && rg.data.user.status) : rg.msg));
    let leak = false, detail = '';
    if (rg.ok) {
      const ap = await call(ADM, { action: 'reviewUser', id: 'xr', pass: true });
      const mp = await call(X, { action: 'myPlans' }), pd = await call(X, { action: 'qPlanDoc', id: 'pX' });
      leak = /JH0X01/.test(J(mp)) || pd.ok;
      detail = '批准=' + (ap.ok ? 'ok' : ap.msg) + ' myPlans含JH0X01=' + /JH0X01/.test(J(mp)) + ' qPlanDoc=' + (pd.ok ? 'ok 键 ' + Object.keys(pd.data.plan || pd.data).slice(0, 10).join(',') : pd.msg);
      console.log('    ' + detail);
    }
    ok(!rg.ok, st + '：纠正作废的 X 带旧记录走重申应拒「这个微信不能注册，请找运维」', '重申放行；' + detail + (leak ? '（拿回误绑期间的单）' : ''));
  }
  for (const st of ['rejected', 'removed']) {
    console.log('\n== 退役（self）：P 名下另有一条 ' + st + ' 的申请记录（绑老账号前申请过）；s1 本人换手机 P→P2 后 P 走重申 ==');
    base([{ _id: 's1', _openid: P, name: '李业务', role: 'sales', orgUnit: '仓储物流分公司', status: 'active', phone: '13900000061', phoneVerified: true },
          { _id: 'pr', _openid: P, name: '另一人', role: 'sales', orgUnit: '仓储物流分公司', status: st, phone: '13900000888', phoneVerified: true }]);
    let r = await call(ADM, { action: 'adminBindUser', id: 's1', code: await tk(P2), basis: '当面核对', rebind: true, rebindKind: 'self' });
    ok(r.ok, '（前提）self 换绑：' + (r.msg || 'ok'));
    S.plans = [plan('pL', 'JH0L01', P)];
    const rg = await call(P, { action: 'register', name: '另一人', role: 'sales', orgUnit: '仓储物流分公司', phone: '13900000888', _fv: 2 });
    console.log('    P 重申：' + (rg.ok ? 'ok' : rg.msg));
    let detail = '';
    if (rg.ok) {
      const ap = await call(ADM, { action: 'reviewUser', id: 'pr', pass: true });
      const mp = await call(P, { action: 'myPlans' }), pd = await call(P, { action: 'qPlanDoc', id: 'pL' });
      S.plans.push(Object.assign(plan('pN', 'JH0N01', P), {}));
      const lm = await call(P2, { action: 'myPlans' });
      detail = '批准=' + (ap.ok ? 'ok' : ap.msg) + ' 新账号 myPlans含李业务旧单=' + /JH0L01/.test(J(mp)) + ' qPlanDoc=' + (pd.ok ? 'ok' : pd.msg) + '；李业务(P2) 含新账号的单=' + /JH0N01/.test(J(lm));
      console.log('    ' + detail);
    }
    ok(!rg.ok, st + '：退役微信 P 带旧记录走重申应拒', '重申放行；' + detail);
  }
  H.end('k01');
})().catch(e => { console.error(e); process.exit(2); });
