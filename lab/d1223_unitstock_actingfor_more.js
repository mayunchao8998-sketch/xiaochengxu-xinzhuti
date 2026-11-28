'use strict';
// d1223 · 10-10 U路 Codex 0003 U-2；问349／问353／问492 按「运维全功能」改口径（只更严，两头都断言）
//   运维（admin）：不指名、指名非候选、指名不存在、候选已变、自审同身份都放行，且留痕——actingFor 只记名单里现任审批人，其余记空；reviewRole 记 admin
//   非 admin：非候选（外单位领导、公司领导）、申请人本人当了领导后审自己的单，仍一律服务端拒，单不改
//   A 真 api（v15chain 内存库）：出库单 reviewUnitOut、更正 reviewUnitFix　　B 单位寄存服务直调（d670 夹具）：关闭请求 reviewUnitClose
const C = require('./v15chain');
const { S, ok, call, seed, finish, UNIT } = C;
const OTHER = '物资贸易总部', SPEC = 'Φ20×9000';
let n = 0; const rq = () => 'FAKE-d1223-' + (++n) + '-000000000000000000';
const base = { unit: UNIT, date: '2026-10-04', driver: 'FAKE_司机', driverPhone: '', truck: 'FAKE_车A' };
const U = oid => S.users.find(u => u._openid === oid);
const rev = async (who, id) => { const r = await call(who, { action: 'qUnitStockDoc', id }); return r.ok ? r.data.rev : null; };
const rejBy = async (who, id, actingFor, extra) => call(who, Object.assign({ action: 'reviewUnitOut', reqId: rq(), id, rev: await rev('FAKE_admin', id), approve: false, reviewNote: 'FAKE_代审退回', actingFor }, extra || {}));
const rej = (id, actingFor, extra) => rejBy('FAKE_admin', id, actingFor, extra);
const tmp = async (oid, patch, fn) => { const u = U(oid), was = JSON.stringify(u); Object.assign(u, patch); try { return await fn(); } finally { Object.keys(u).forEach(k => delete u[k]); Object.assign(u, JSON.parse(was)); } };
const out = async () => { const r = await call('FAKE_sales', Object.assign({ action: 'submitUnitOut', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base)); if (!r.ok) throw new Error('出库单没提交上：' + r.msg); return r.data.id; };
const said = r => r.ok ? '放行' : r.msg;
const job = id => S.unit_stock_jobs.find(j => j._id === id);
// 运维放行且留痕：reviewBy＝运维本人、actingFor 记名单里的人（want）或记空
const passed = (r, id, want) => r.ok && job(id).status !== 'pending_approval' && (job(id).actingFor || '') === want && job(id).reviewBy === 'FAKE_admin';
(async () => {
  console.log('\n【d1223】运维代审 actingFor（问349 口径：admin 放行留痕，非 admin 仍拒）');
  seed(s => { s.unit_stock_bal = []; s.unit_stock_ledger = []; s.notices = []; s.switches = [{ _id: 'newGate', open: true }]; });

  console.log('\nA① 出库单：候选名单读得到；非 admin 非候选仍拒');
  let id = await out();
  const d0 = await call('FAKE_admin', { action: 'qUnitStockDoc', id });
  ok(d0.ok && JSON.stringify((d0.data.actFor || []).map(x => x.id)) === JSON.stringify(['FAKE_bossU']), '运维读单：候选＝本单位领导 FAKE_bossU');
  let r = await rejBy('FAKE_bossX', id, ''); ok(!r.ok && job(id).status === 'pending_approval', '非 admin：外单位领导审 → 拒，单不改：' + said(r));
  r = await rejBy('FAKE_boss', id, ''); ok(!r.ok && job(id).status === 'pending_approval', '非 admin：公司领导（非本单位候选）审 → 拒，单不改：' + said(r));
  r = await rejBy('FAKE_keeper', id, ''); ok(!r.ok && job(id).status === 'pending_approval', '非 admin：库管审 → 拒，单不改：' + said(r));

  console.log('\nA② 运维：指名非候选／不存在／不指名 → 放行，actingFor 记空');
  r = await rej(id, 'FAKE_bossX'); ok(passed(r, id, ''), '运维指名外单位领导 → 放行，actingFor 记空，reviewBy＝运维：' + said(r));
  id = await out(); r = await rej(id, 'FAKE_nobody'); ok(passed(r, id, ''), '运维指名不存在的 id → 放行，记空：' + said(r));
  id = await out(); r = await rej(id, undefined); ok(passed(r, id, ''), '运维不指名（直办）→ 放行，记空：' + said(r));
  id = await out(); r = await rej(id, 'FAKE_bossU'); ok(passed(r, id, 'FAKE_bossU'), '运维指名现任候选 → 放行，actingFor 记 FAKE_bossU：' + said(r));

  console.log('\nA③ 候选在读单之后变了：运维仍放行，记空；换成新人则记新人');
  id = await out(); r = await tmp('FAKE_bossU', { orgUnit: OTHER }, () => rej(id, 'FAKE_bossU')); ok(passed(r, id, ''), '候选改了单位、运维仍指他 → 放行，记空：' + said(r));
  id = await out(); r = await tmp('FAKE_bossU', { status: 'disabled' }, () => rej(id, 'FAKE_bossU')); ok(passed(r, id, ''), '候选停用 → 放行，记空：' + said(r));
  id = await out(); r = await tmp('FAKE_bossU', { loggedOut: true }, () => rej(id, 'FAKE_bossU')); ok(passed(r, id, ''), '候选退出登录 → 放行，记空：' + said(r));
  S.users.push(Object.assign({}, U('FAKE_bossU'), { _id: 'U_FAKE_bossU2', _openid: 'FAKE_bossU2', name: 'FAKE_人新' }));
  id = await out(); r = await tmp('FAKE_bossU', { orgUnit: OTHER }, () => rej(id, 'FAKE_bossU')); ok(passed(r, id, ''), '原应审批人换成新人后仍指旧人 → 放行，记空：' + said(r));
  id = await out(); r = await tmp('FAKE_bossU', { orgUnit: OTHER }, () => rej(id, 'FAKE_bossU2')); ok(passed(r, id, 'FAKE_bossU2'), '指名新任审批人 → 放行，记 FAKE_bossU2：' + said(r));
  S.users = S.users.filter(u => u._openid !== 'FAKE_bossU2');

  console.log('\nA④ 申请人与被代审批人同一身份');
  id = await out();
  r = await tmp('FAKE_sales', { role: 'boss' }, () => rejBy('FAKE_sales', id, ''));
  ok(!r.ok && job(id).status === 'pending_approval', '非 admin：申请人后来当了本单位领导、自己审自己的单 → 拒，单不改：' + said(r));
  r = await tmp('FAKE_sales', { role: 'boss' }, () => rej(id, 'FAKE_sales'));
  ok(passed(r, id, 'FAKE_sales'), '运维代他审（他此刻在本单位领导名单里）→ 放行，留痕 actingFor＝FAKE_sales（运维全功能，不挡自审，问349）：' + said(r));
  id = await out(); r = await tmp('FAKE_sales', { role: 'boss' }, () => rej(id, 'FAKE_bossU'));
  ok(passed(r, id, 'FAKE_bossU'), '运维代另一位本单位领导 → 放行，记 FAKE_bossU：' + said(r));

  console.log('\nA⑤ 更正：提议人后来当了公司领导');
  const f = await call('FAKE_keeper', { action: 'proposeUnitOpening', reqId: rq(), unit: UNIT, spec: SPEC, after: { pieces: 10, weight: 5 }, reason: 'FAKE_期初' });
  const fid = f.data && f.data.fixId, fx = () => S.unit_stock_fixes.find(x => x._id === fid);
  const fixBy = (who, af) => call(who, { action: 'reviewUnitFix', reqId: rq(), fixId: fid, rev: fx().rev, approve: false, reviewNote: 'FAKE_退', actingFor: af });
  r = await tmp('FAKE_keeper', { role: 'boss', orgUnit: '公司领导' }, () => fixBy('FAKE_keeper', ''));
  ok(f.ok && !r.ok && fx().status === 'proposed', '非 admin：提议人自己当了公司领导审自己的更正 → 拒，单不改：' + said(r));
  r = await tmp('FAKE_keeper', { role: 'boss', orgUnit: '公司领导' }, () => fixBy('FAKE_admin', 'FAKE_keeper'));
  ok(r.ok && fx().status !== 'proposed' && fx().reviewBy === 'FAKE_admin' && fx().actingFor === 'FAKE_keeper', '运维代他审 → 放行并留痕 reviewBy＝运维、actingFor 记名单里的他：' + said(r) + ' actingFor=' + JSON.stringify(fx().actingFor));

  console.log('\nB 关闭请求（approveActor）');
  const { env, prepared, upload } = require('./d670-unitstock-partial');
  const admin = { role: 'admin', _openid: 'fixture-admin', name: '运维甲' };
  const closing = async () => {
    const x = env({ reviewersForUnit: async () => ['fixture-boss', 'fixture-keeper'], reviewerNames: async ids => Object.fromEntries(ids.map(i => [i, i])) });
    const p = await prepared(x); await upload(x, p.id, [{ spec: 'Φ50×6', pieces: 4, weight: 2 }]); await p.call('confirmUnitOut', 'keeper', { id: p.id, rev: 3 });
    await p.call('proposeUnitClose', 'keeper', { id: p.id, rev: 4, reqId: 'fixture-close', reason: '人工停用', stopConfirmed: true, evidence: ['cloud://fixture/stopped'] });
    return { x, id: p.id };
  };
  const cr = c => c.x.db.dump()['unit_stock_jobs/' + c.id].closeReq;
  const run = async (c, me, af) => { const dd = await c.x.svc.execute('qUnitStockDoc', admin, { id: c.id }); try { await c.x.svc.execute('reviewUnitClose', me, { id: c.id, rev: dd.rev, approve: true, actingFor: af }); return ''; } catch (e) { return e.message || 'err'; } };
  let c = await closing(), err = await run(c, { role: 'keeper', _openid: 'fixture-keeper', name: '库管' }, undefined);
  ok(!!err && cr(c).status === 'proposed', '非 admin：提议人（库管）自己审自己的关闭请求 → 拒，单不改：' + (err || '放行'));
  err = await run(c, { role: 'sales', _openid: 'fixture-sales', name: '业务' }, undefined);
  ok(!!err && cr(c).status === 'proposed', '非 admin：非审批人审关闭请求 → 拒，单不改：' + (err || '放行'));
  err = await run(c, admin, 'fixture-keeper');
  ok(!err && cr(c).status !== 'proposed' && cr(c).reviewRole === 'admin' && cr(c).actingFor === 'fixture-keeper', '运维代名单里的库管审 → 放行，记 actingFor＝fixture-keeper、reviewRole＝admin' + (err ? '：' + err : ''));
  c = await closing(); err = await run(c, admin, 'fixture-nobody');
  ok(!err && cr(c).reviewRole === 'admin' && cr(c).actingFor === '', '运维指名非名单的人 → 放行，actingFor 记空' + (err ? '：' + err : ''));
  c = await closing(); err = await run(c, admin, 'fixture-boss');
  ok(!err && cr(c).actingFor === 'fixture-boss' && cr(c).reviewRole === 'admin', '运维代另一位审批人 → 放行，记 fixture-boss' + (err ? '：' + err : ''));
  finish('d1223');
})().catch(e => { console.error(e); process.exit(1); });
