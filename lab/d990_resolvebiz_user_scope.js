// d990 · 2026-10-05 隔离审查（低）：resolveBiz 的 user 分支（直达注册审批）放行范围收成与 pendingUsers 同一范围
// 原来分公司领导传本单位任意用户 _id，只要不是客户员工，不论岗位、状态都回 ok:true——可用来探测「这个 id 在不在、是不是本单位」。
// 判据：同一调用者，resolveBiz(user, id) 回 ok ⇔ id 在他调 pendingUsers 拿到的名单里；其余回包与「不存在」逐字同形。
// 真服务端（h83 的 api.main），名字一律 FAKE_，不造手机号。
const H = require('./h83_common');
const { S, call } = H;
const ok = H.mkOk();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const BR = '集采分公司', TOP = '公司领导';
function seed() {
  H.seed();
  S.users = [
    U('a', 'admin'), U('bt', 'boss', { orgUnit: TOP }), U('bx', 'boss', { orgUnit: BR }),
    // 本分公司：待审内部岗、待审客户主账号、已通过、停用、已驳回、待审员工加入（归主账号批）
    U('p1', 'sales', { status: 'pending', orgUnit: BR }),
    U('p2', 'guest', { status: 'pending', orgUnit: BR, company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', companyRole: 'owner' }),
    U('x1', 'sales', { orgUnit: BR }),
    U('x2', 'keeper', { status: 'disabled', orgUnit: BR }),
    U('x3', 'purchase', { status: 'rejected', orgUnit: BR }),
    U('x4', 'guest', { status: 'pending', orgUnit: BR, company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', companyRole: 'staff' }),
    // 公司领导单位：待审、已通过
    U('q1', 'sales', { status: 'pending', orgUnit: TOP }),
    U('y1', 'sales', { orgUnit: TOP })
  ];
}
const resolve = async (who, id) => { const r = await call(who, { action: 'resolveBiz', bizType: 'user', bizId: id, _fv: 2 }); return r; };
const pend = async who => { const r = await call(who, { action: 'pendingUsers', _fv: 2 }); return r.ok ? (r.data || []).map(u => String(u._id)).sort() : null; };
const ALL = ['u-a', 'u-bt', 'u-bx', 'u-p1', 'u-p2', 'u-x1', 'u-x2', 'u-x3', 'u-x4', 'u-q1', 'u-y1'];

(async () => {
  console.log('\n【d990】resolveBiz user 分支：放行范围＝pendingUsers 范围，其余与不存在同形');
  seed();
  const none = await resolve('o-bx', 'u-FAKE_none');
  ok(none.ok && none.data && none.data.ok === false, '990-0 基准：不存在的 id 回 ok:false（' + JSON.stringify(none) + '）');

  console.log('\n① 分公司领导查本单位待审用户 → ok');
  for (const id of ['u-p1']) {   // 2026-10-16：u-p2 是客户，不再归内部单位，移到 ③（原：与 u-p1 一起放行）
    const r = await resolve('o-bx', id);
    ok(r.ok && r.data && r.data.ok === true && r.data.currentId === id, '★ 990-1 分公司领导查本单位待审 ' + id + ' → ok（' + JSON.stringify(r.data) + '）');
  }

  console.log('\n② 本单位已通过 / 停用 / 已驳回 / 员工加入 / 领导自己 → 拒，与不存在同形');
  for (const id of ['u-x1', 'u-x2', 'u-x3', 'u-x4', 'u-bx']) {
    const r = await resolve('o-bx', id);
    ok(same(r, none), '★ 990-2 分公司领导查本单位非待审 ' + id + ' → 与不存在逐字同形（' + JSON.stringify(r) + '）');
  }

  console.log('\n③ 跨单位 → 拒，与不存在同形');
  for (const id of ['u-q1', 'u-y1', 'u-bt', 'u-a', 'u-p2']) {
    const r = await resolve('o-bx', id);
    ok(same(r, none), '★ 990-3 分公司领导查外单位 ' + id + ' → 与不存在逐字同形（' + JSON.stringify(r) + '）');
  }

  console.log('\n④ 运维、公司领导：按各自 pendingUsers 范围');
  for (const who of ['o-a', 'o-bt']) {
    const n0 = await resolve(who, 'u-FAKE_none');
    for (const id of ['u-p1', 'u-p2', 'u-q1']) {
      const r = await resolve(who, id);
      ok(r.ok && r.data && r.data.ok === true && r.data.currentId === id, '★ 990-4 ' + who + ' 查待审 ' + id + ' → ok');
    }
    for (const id of ['u-x1', 'u-x2', 'u-x3', 'u-x4', 'u-y1']) {
      const r = await resolve(who, id);
      ok(same(r, n0), '★ 990-4 ' + who + ' 查非待审 / 员工加入 ' + id + ' → 与不存在逐字同形（' + JSON.stringify(r) + '）');
    }
  }

  console.log('\n⑤ 总判据：每位调用者 × 每个 id，resolveBiz ok ⇔ 在他的 pendingUsers 名单里');
  for (const who of ['o-a', 'o-bt', 'o-bx']) {
    const list = await pend(who);
    const hit = [];
    for (const id of ALL) { const r = await resolve(who, id); if (r.ok && r.data && r.data.ok) hit.push(id); }
    hit.sort();
    ok(list && same(hit, list), '★ 990-5 ' + who + '：resolveBiz 放行 ' + JSON.stringify(hit) + ' ＝ pendingUsers ' + JSON.stringify(list));
  }

  console.log('\n⑥ 调用者本人非启用 → 一律同形拒（原有，未改）');
  S.users.filter(u => u._id === 'u-bx')[0].status = 'disabled';
  const dz = await resolve('o-bx', 'u-p1');
  ok(dz.ok && dz.data && dz.data.ok === false, '990-6 停用的分公司领导查本单位待审 → 拒（' + JSON.stringify(dz) + '）');

  ok.end('d990');
})().catch(e => { console.error(e); process.exit(1); });
