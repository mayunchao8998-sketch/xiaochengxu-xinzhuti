// d971 · 2026-10-05 §八-53 返修（隔离审查）：resolveBiz 的 user 分支——同一领导有权审的范围内已审过的（active / rejected 且有审批记录）回 ok:true
// （审批页据此说「这件事已办理」）；范围外、不存在、停用、员工加入、没审过的非待审，照旧与「不存在」逐字同形。
// 判据：同一调用者，resolveBiz(user, id) 回 ok ⇔ id 在他 pendingUsers ∪（qReviewedUsers 里现为 active / rejected 的）名单里——已处理列表也列审过后停用的，任务定停用一律同形拒。
// 真服务端（h83 的 api.main），名字一律 FAKE_，不造手机号。
const H = require('./h83_common');
const { S, call } = H;
const ok = H.mkOk();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const RH = (pass) => ({ reviewHistory: [{ at: new Date('2026-10-01T08:00:00Z'), by: 'FAKE_领导', pass: pass, note: '' }] });
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const BR = '集采分公司', TOP = '公司领导';
function seed() {
  H.seed();
  S.users = [
    U('a', 'admin'), U('bt', 'boss', { orgUnit: TOP }), U('bx', 'boss', { orgUnit: BR }),
    U('p1', 'sales', { status: 'pending', orgUnit: BR }),
    // 本分公司：审过通过、审过驳回、审过后停用、审过的员工加入、没审过的 active
    U('r1', 'sales', Object.assign({ orgUnit: BR }, RH(true))),
    U('r2', 'keeper', Object.assign({ status: 'rejected', orgUnit: BR }, RH(false))),
    U('r3', 'purchase', Object.assign({ status: 'disabled', orgUnit: BR }, RH(true))),
    U('r4', 'guest', Object.assign({ orgUnit: BR, company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', companyRole: 'staff' }, RH(true))),
    U('r5', 'sales', { orgUnit: BR }),
    // 公司领导单位：审过通过、审过驳回
    U('t1', 'sales', Object.assign({ orgUnit: TOP }, RH(true))),
    U('t2', 'sales', Object.assign({ status: 'rejected', orgUnit: TOP }, RH(false)))
  ];
}
const resolve = (who, id) => call(who, { action: 'resolveBiz', bizType: 'user', bizId: id, _fv: 2 });
const ids = async (who, action) => { const r = await call(who, { action: action, _fv: 2 }); return r.ok ? (r.data || []).map(u => String(u._id)) : null; };
const ALL = ['u-a', 'u-bt', 'u-bx', 'u-p1', 'u-r1', 'u-r2', 'u-r3', 'u-r4', 'u-r5', 'u-t1', 'u-t2'];

(async () => {
  console.log('\n【d971】resolveBiz user：范围内已审过 → ok（已办理）；其余与不存在同形');
  seed();
  const none = await resolve('o-bx', 'u-FAKE_none');
  ok(none.ok && none.data && none.data.ok === false && none.data.reason, '971-0 基准：不存在的 id 回 ok:false（' + JSON.stringify(none) + '）');

  console.log('\n① 分公司领导：本单位已审过（通过 / 驳回）→ ok:true，形同原来');
  for (const id of ['u-r1', 'u-r2']) {
    const r = await resolve('o-bx', id);
    ok(r.ok && r.data && r.data.ok === true && r.data.currentId === id && r.data.reason === '' && same(Object.keys(r.data).sort(), ['currentId', 'ok', 'parent', 'reason']),
      '★ 971-1 分公司领导查本单位已审过 ' + id + ' → ok（' + JSON.stringify(r.data) + '）');
  }
  const p = await resolve('o-bx', 'u-p1');
  ok(p.ok && p.data && p.data.ok === true, '971-1b 本单位待审照旧 ok（' + JSON.stringify(p.data) + '）');

  console.log('\n② 本单位：审过后停用、员工加入、没审过的 active、领导自己 → 与不存在逐字同形');
  for (const id of ['u-r3', 'u-r4', 'u-r5', 'u-bx']) {
    const r = await resolve('o-bx', id);
    ok(same(r, none), '★ 971-2 ' + id + ' → 与不存在同形（' + JSON.stringify(r) + '）');
  }

  console.log('\n③ 外单位已审过 → 与不存在逐字同形');
  for (const id of ['u-t1', 'u-t2', 'u-bt', 'u-a']) {
    const r = await resolve('o-bx', id);
    ok(same(r, none), '★ 971-3 分公司领导查外单位 ' + id + ' → 与不存在同形（' + JSON.stringify(r) + '）');
  }

  console.log('\n④ 公司领导、运维：外单位（对他们是全范围）的已审过 → ok');
  for (const who of ['o-bt', 'o-a']) {
    for (const id of ['u-t1', 'u-t2', 'u-r1', 'u-r2']) {
      const r = await resolve(who, id);
      ok(r.ok && r.data && r.data.ok === true && r.data.currentId === id, '★ 971-4 ' + who + ' 查已审过 ' + id + ' → ok');
    }
  }

  console.log('\n⑤ 非领导（业务经理）查已审过 → 与不存在同形');
  S.users.push(U('s9', 'sales', { orgUnit: BR }));
  const ns = await resolve('o-s9', 'u-FAKE_none'), rs = await resolve('o-s9', 'u-r1');
  ok(same(rs, ns), '971-5 业务经理查 u-r1 → 与不存在同形（' + JSON.stringify(rs) + '）');
  S.users.pop();

  console.log('\n⑥ 总判据：resolveBiz ok ⇔ 在 pendingUsers ∪ qReviewedUsers（去掉停用）名单里');
  for (const who of ['o-a', 'o-bt', 'o-bx']) {
    const pl = await ids(who, 'pendingUsers'), rl = await ids(who, 'qReviewedUsers');
    const live = id => { const u = S.users.filter(x => x._id === id)[0]; return !!u && (u.status === 'active' || u.status === 'rejected'); };
    const want = (pl || []).concat((rl || []).filter(live)).sort();
    const hit = [];
    for (const id of ALL) { const r = await resolve(who, id); if (r.ok && r.data && r.data.ok) hit.push(id); }
    hit.sort();
    ok(pl && rl && same(hit, want), '★ 971-6 ' + who + '：resolveBiz 放行 ' + JSON.stringify(hit) + ' ＝ 名单 ' + JSON.stringify(want));
  }

  ok.end('d971');
})().catch(e => { console.error(e); process.exit(1); });
