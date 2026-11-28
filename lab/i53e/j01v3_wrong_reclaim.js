// j01 纠正错绑（wrong）/ 解除后的那台微信 X：换编号、换设备、要码、bindPhone、新注册 —— 能否拿回身份或看到单
const path0 = require('path');
process.env.NODE_PATH = [path0.join(__dirname, '..', 'node_modules'), path0.join(__dirname, '..', 'vendor/node_modules')].join(path0.delimiter);
require('module').Module._initPaths();
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM, BOSS, BB, PHONE, load, as } = H;
const ex = load('cloudfunctions/export/index.js');
const X = oid('wrongX'), P = oid('ownerP'), P3 = oid('ownerP3');
// v3（53d）：revokedOpenids 改成 { oid, from, at }；解除（unbind）的微信能要码、只能绑回原账号（5dp ③、5dq 存疑 3）
const revFrom = (u, o) => { const x = (u.revokedOpenids || []).find(y => y === o || (y && y.oid === o)); return x === undefined ? null : (typeof x === 'string' ? 'wrong(老格式)' : x.from); };
const tk = async o => { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; };
const plan = (id, code, o, unit) => ({ _id: id, schemeCode: code, status: 'pending', orgUnit: unit || '仓储物流分公司', customerName: '丁钢铁有限公司', _openid: o, salesOpenid: o, byRole: 'sales', companyKey: '#internal', rows: [{ spec: 'Φ20×12000', weight: 10, price: 4100 }], totalWeight: 10, createTime: new Date() });
async function probe(o, tag) {
  const me = await call(o, { action: 'me' }), mp = await call(o, { action: 'myPlans' }), pd = await call(o, { action: 'qPlanDoc', id: 'pX' }), od = await call(o, { action: 'qOrderDoc', id: 'oX' });
  as(o); const e1 = await ex.main({ type: 'flow' }).catch(e => ({ ok: false, msg: e.message }));
  const leak = /JH0X01/.test(J(mp)) || pd.ok || od.ok || (e1.ok && /CK0X01|JH0X01/.test(J(e1)));
  console.log('    [' + tag + '] me.status=' + ((me.data && me.data.user && me.data.user.status) || '无') + ' myPlans含=' + /JH0X01/.test(J(mp)) + ' qPlanDoc=' + (pd.ok ? 'ok' : pd.msg) + ' qOrderDoc=' + (od.ok ? 'ok' : od.msg) + ' export=' + (e1.ok ? 'ok' : e1.msg));
  return leak;
}
(async () => {
  for (const how of ['wrong', 'unbind']) {
    console.log('\n== ' + how + '：业务经理账号 s1（本人 P）被误绑给 X，X 在误绑期间提了计划 / 挂名出库单，随后运维纠正 ==');
    base([{ _id: 's1', _openid: P, name: '钱业务', role: 'sales', orgUnit: '仓储物流分公司', status: 'active', phone: '13900000051', phoneVerified: true }]);
    let r = await call(ADM, { action: 'adminBindUser', id: 's1', code: await tk(X), basis: '电话核对', rebind: true, rebindKind: 'self' });
    ok(r.ok, '（前提）误换绑 P→X');
    S.plans = [plan('pX', 'JH0X01', X)];
    S.orders = [{ _id: 'oX', code: 'CK0X01', mode: 'out', orgUnit: '仓储物流分公司', date: '2026-09-20', customerName: '丁钢铁有限公司', salesOpenid: X, _openid: oid('keeper'), totalWeight: 10, items: [{ spec: 'Φ20×12000', weight: 10, price: 4100 }], status: 'completed', createTime: new Date() }];
    if (how === 'wrong') r = await call(ADM, { action: 'adminBindUser', id: 's1', code: await tk(P3), basis: '当面核对', rebind: true, rebindKind: 'wrong' });
    else r = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 's1', basis: '绑错人' });
    ok(r.ok && revFrom(U('s1'), X) === how && !(U('s1').retiredOpenids || []).includes(X), '【v3 改期望：对象格式】（前提）纠正：X 进 revokedOpenids 且 from=' + how + '：' + (r.msg || 'ok') + ' 实得 from=' + revFrom(U('s1'), X));
    ok(!(await probe(X, how + ' 纠正后 X')), how + '：X 纠正后直接读不到任何单');
    // 换编号：带别人 id / openid 参数
    const r1 = await call(X, { action: 'qTodo', id: 's1', openid: P3, _openid: P3, uid: P3 });
    ok(!r1.ok, how + '：X 带 id/openid 参数调 qTodo 拒：' + r1.msg);
    // 要码
    const t = await call(X, { action: 'bindTicket' });
    if (how === 'wrong') ok(!t.ok && t.msg === '这个微信不能再绑定，请找运维', how + '：X 要码被拒（5dq 补 ① 话术）：' + t.msg);
    else {
      // 【v3 改期望】5dp ③ / 5dq 存疑 3：解除的能要码；但只能绑回 s1——绑到别的账号必须拒（不放宽：拿到码后真去绑别人）
      ok(t.ok, how + '：【v3 改期望】X 解除后能要码（只能绑回原账号）：' + (t.msg || 'ok'));
      S.users.push(MIG('m2', { name: '别的待认领', role: 'sales', orgUnit: '仓储物流分公司', phone: '13900000052' }));
      const b2 = t.ok ? await call(ADM, { action: 'adminBindUser', id: 'm2', code: t.data.code, basis: '当面核对' }) : { ok: false, msg: '无码' };
      ok(!b2.ok && b2.msg === '这个微信已被解除，只能绑回原账号' && !U('m2')._openid, how + '：X 绑到别的待认领账号被拒：' + (b2.msg || 'ok 绑上了'));
      const b3 = t.ok ? await call(ADM, { action: 'adminBindUser', id: 'bb', code: t.data.code, basis: '当面核对', rebind: true, rebindKind: 'self' }) : { ok: false, msg: '无码' };
      ok(!b3.ok && U('bb')._openid === BB, how + '：X 换绑到别的在职账号被拒：' + (b3.msg || 'ok 绑上了'));
      S.users = S.users.filter(u => u._id !== 'm2');
    }
    // bindPhone 用 s1 的手机号
    PHONE.k1 = '13900000051'; PHONE.kX = '13900000777';
    const bp = await call(X, { action: 'bindPhone', code: 'k1' });
    ok(!bp.ok && !/钱业务|业务经理/.test(J(bp)), how + '：X 用原账号手机号 bindPhone 拒且不带名字：' + bp.msg);
    // 新注册：内部业务经理（本单位 / 别单位）
    const keepU = JSON.parse(JSON.stringify(S.users)), keepP = S.plans, keepO = S.orders;
    for (const unit of ['仓储物流分公司', '山西建投智慧物联科技有限公司']) {
      base([]); S.users = JSON.parse(JSON.stringify(keepU)); S.plans = JSON.parse(JSON.stringify(keepP)); S.orders = JSON.parse(JSON.stringify(keepO));
      const sp = await call(X, { action: 'bindPhone', code: 'kX' });
      const rg = await call(X, { action: 'register', name: '冒名人', role: 'sales', orgUnit: unit, phone: '13900000777', phoneSig: sp.data && sp.data.phoneSig, _fv: 2 });
      console.log('    X 注册业务经理@' + unit + '：' + (rg.ok ? 'ok status=' + (rg.data && rg.data.user && rg.data.user.status) : rg.msg));
      const xn = S.users.find(u => u._openid === X && u._id !== 's1');
      if (rg.ok && xn) {
        xn._id = 'xn';
        const approver = ADM;
        const ap = await call(approver, { action: 'reviewUser', id: 'xn', pass: true });
        console.log('    领导批准：' + (ap.ok ? 'ok' : ap.msg));
        ok(!(await probe(X, how + ' 新注册@' + unit + ' 批准后')), how + '：【原来那台微信永久失效】X 新注册（' + unit + '）批准后仍看不到误绑期间的单', 'X 以新账号拿回了 JH0X01 / CK0X01');
      } else ok(true, how + '：X 新注册@' + unit + ' 被拒：' + rg.msg);
    }
  }
  H.end('j01v3');
})().catch(e => { console.error(e); process.exit(2); });
