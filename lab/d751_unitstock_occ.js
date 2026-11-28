'use strict';
// d751 · 单位寄存货占用：同时批不超占、驳回不占、撤销当场放、导出占用不变、部分发与关闭放回、写一半失败不留占用（wkc 2026-10-05）
// 身份、车、司机全是人工 fixture
const MUT = require('./d750_mut').arm({
  noAvailCheck: [['cloudfunctions/api/unitstock.js', "if(av.availablePieces<a.pieces||Math.round(av.available*1000)<a.milli)fail('可用不足');", "if(false)fail('可用不足');"]],   // 批出库不核可用
  cancelNoRelease: [['cloudfunctions/api/unitstock.js', "for(const [k,a]of gs){const b=bs.get(k);move(b,'reserved',-a.pieces,-a.milli);await saveBalance(tx,b,id,me);}}transition(j,me,'canceled');", "}transition(j,me,'canceled');"]],   // 撤销不放占用
  noTx: [['cloudfunctions/api/unitstock.js', "return await d.db.runTransaction(fn);", "return await fn(d.db);"]]   // 不走事务
});
const { env, roles } = require('./d670-unitstock-partial');
let bad = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) bad++; };
const bal = x => Object.values(x.db.dump()).find(v => v.book !== undefined);
const av = b => ({ pcs: b.bookPieces - b.reservedPieces - b.inTransitPieces - b.frozenPieces, t: Number((b.book - b.reserved - b.inTransit - b.frozen).toFixed(3)) });
const show = b => '账面 ' + b.bookPieces + '件/' + b.book + '吨 占 ' + b.reservedPieces + '/' + b.reserved + ' 在途 ' + b.inTransitPieces + '/' + b.inTransit + ' 可用 ' + av(b).pcs + '/' + av(b).t;
async function base() {
  const x = env(); const call = (a, r, e) => x.svc.execute(a, roles[r], e);
  // 云库事务冲突时一方重试——内存桩按串行执行模拟（真库并发语义未验）
  const rt = x.db.runTransaction; let q = Promise.resolve();
  x.db.runTransaction = fn => { const p = q.then(() => rt(fn)); q = p.catch(() => {}); return p; };
  const f = await call('proposeUnitOpening', 'keeper', { reqId: 'fixture-open', unit: '贸易分公司', spec: 'Φ50×6', after: { pieces: 100, weight: 20 }, reason: '人工期初' });
  await call('reviewUnitFix', 'boss', { fixId: f.fixId, rev: 0, approve: true });
  const out = async (req, p, w) => (await call('submitUnitOut', 'sales', { reqId: req, unit: '贸易分公司', truck: '人工车牌', driver: '人工司机', driverPhone: '人工手机号', rows: [{ spec: 'Φ50×6', pieces: p, weight: w }] })).id;
  return { x, call, out };
}
const tryIt = async f => { try { return { ok: true, v: await f() }; } catch (e) { return { ok: false, msg: String((e && (e.message || e.errMsg)) || e) }; } };
async function run() {
  // a 两人同时批（60 件 12 吨 + 50 件 10 吨，账面 100 件 20 吨）
  { const { x, call, out } = await base(); const A = await out('fixture-a', 60, 12), B = await out('fixture-b', 50, 10);
    const [r1, r2] = await Promise.all([tryIt(() => call('reviewUnitOut', 'boss', { id: A, rev: 0, approve: true })), tryIt(() => call('reviewUnitOut', 'boss', { id: B, rev: 0, approve: true }))]);
    const b = bal(x); console.log('  【a 同时批】' + (r1.ok ? '批' : r1.msg) + ' / ' + (r2.ok ? '批' : r2.msg) + '｜' + show(b));
    ok(!(r1.ok && r2.ok) && av(b).pcs >= 0 && av(b).t >= 0, 'a 同时批不两张都过、可用不为负'); }
  // b 驳回不占；c 批后撤销当场放回；d 导出占用转在途、可用不变
  { const { x, call, out } = await base(); const A = await out('fixture-a', 30, 6);
    await call('reviewUnitOut', 'boss', { id: A, rev: 0, approve: false, reviewNote: '人工驳回' }); const b1 = bal(x);
    console.log('  【b 驳回】' + show(b1)); ok(b1.reserved === 0 && av(b1).t === 20, 'b 驳回不占，可用仍 20 吨'); }
  { const { x, call, out } = await base(); const A = await out('fixture-a', 30, 6);
    await call('reviewUnitOut', 'boss', { id: A, rev: 0, approve: true }); const b1 = bal(x);
    await call('cancelUnitOut', 'sales', { id: A, rev: 1 }); const b2 = bal(x);
    console.log('  【c 批后撤销】' + show(b1) + ' → ' + show(b2)); ok(av(b1).t === 14 && b2.reserved === 0 && b2.reservedPieces === 0 && av(b2).t === 20, 'c 批后撤销：可用 14→20 当场放回'); }
  { const { x, call, out } = await base(); const A = await out('fixture-a', 30, 6);
    await call('reviewUnitOut', 'boss', { id: A, rev: 0, approve: true }); await call('exportUnitOut', 'keeper', { id: A, rev: 1 }); const b = bal(x);
    console.log('  【d 导出】' + show(b)); ok(b.reserved === 0 && b.inTransit === 6 && av(b).t === 14, 'd 导出：占用转在途，可用仍 14'); }
  // e 写一半失败：批准时账写上了、后一步报错——整笔不落
  { const { x, call, out } = await base(); const A = await out('fixture-a', 30, 6);
    x.db.inject({ errCode: -1, errMsg: 'fixture write fail' });
    const r = await tryIt(() => call('reviewUnitOut', 'boss', { id: A, rev: 0, approve: true })); const b = bal(x); const j = x.db.dump()['unit_stock_jobs/' + A];
    console.log('  【e 写一半失败】' + (r.ok ? '回成功' : r.msg) + '｜单 ' + j.status + '｜' + show(b));
    ok(!r.ok && j.status === 'pending_approval' && b.reserved === 0 && av(b).t === 20, 'e 写一半失败：单仍待审批、占用为 0'); }
  console.log(bad ? '\nd751 有 ' + bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd751 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exitCode = bad ? 1 : 0;
}
run().catch(e => { console.error(e); process.exitCode = 2; });
