'use strict';
// d447 · 单位寄存货 acts 矩阵：角色 × 单据状态 × 提议人本人。
// 每格断言：acts 里有 X，当且仅当实际调用 X 不会因权限、状态、本人这几条被拒。闻喜库、采购、业务经理在任何格子都不出关闭／补拍／差异这几项。
const assert = require('node:assert/strict');
const { env, prepared, upload } = require('./d670-unitstock-partial');
let bad = 0, cells = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('  ❌ ' + m); } };
const A = { sales: { role: 'sales', orgUnit: '贸易分公司', _openid: 'fixture-sales' }, purchase: { role: 'purchase', _openid: 'fixture-purchase' },
  keeper: { role: 'keeper', _openid: 'fixture-keeper' }, boss: { role: 'boss', orgUnit: '公司领导', _openid: 'fixture-boss' },
  branch: { role: 'boss', orgUnit: '集采分公司', _openid: 'fixture-branch' }, admin: { role: 'admin', _openid: 'fixture-admin' }, wx: { role: 'wenxi', _openid: 'fixture-wx' } };
const WHO = Object.keys(A);
const REQ = ['proposeUnitClose', 'reviewUnitClose', 'proposeUnitRetake', 'reviewUnitRetake'];
const DIFF = ['resolveUnitDiff', 'reviewUnitDiff'];
const evidence = ['cloud://fixture/stopped'];

// 阶段：每次都重建一份新库，保证每格的试调用互不影响
async function stage(name, proposer) {
  const x = env(); const { call, id } = await prepared(x);
  const asUser = (a, who, e) => x.svc.execute(a, A[who], e);
  const rev = async () => (await x.svc.execute('qUnitStockDoc', A.keeper, { id })).rev;
  if (name === 'uploaded') await upload(x, id, [{ spec: 'Φ50×6', pieces: 4, weight: 2 }]);
  if (['confirmed', 'closeProposed', 'retakeProposed', 'closed'].includes(name)) {
    await upload(x, id, [{ spec: 'Φ50×6', pieces: 4, weight: 2 }]);
    await call('confirmUnitOut', 'keeper', { id, rev: await rev() });
  }
  const who = proposer || 'keeper';
  if (name === 'closeProposed' || name === 'closed') await asUser('proposeUnitClose', who, { id, rev: await rev(), reqId: 'm-close', reason: '人工停用', stopConfirmed: true, evidence });
  if (name === 'retakeProposed') await asUser('proposeUnitRetake', who, { id, rev: await rev(), reqId: 'm-retake', reason: '人工补拍' });
  if (name === 'closed') await asUser('reviewUnitClose', 'boss', { id, rev: await rev(), approve: true });
  return { x, id, asUser, rev };
}
function payload(a, id, rev) {
  if (a === 'proposeUnitClose') return { id, rev, reqId: 'm-try-c', reason: '人工停用', stopConfirmed: true, evidence };
  if (a === 'proposeUnitRetake') return { id, rev, reqId: 'm-try-r', reason: '人工补拍' };
  return { id, rev, approve: true, actingFor: 'fixture-boss' };
}

async function jobCells() {
  const plan = [['exported'], ['uploaded'], ['confirmed'], ['closeProposed', 'keeper'], ['closeProposed', 'admin'], ['retakeProposed', 'keeper'], ['retakeProposed', 'admin'], ['closed']];
  for (const [name, proposer] of plan) {
    // 读 acts：每个角色读同一份阶段库
    const base = await stage(name, proposer);
    const doc = {};
    for (const w of WHO) {
      try { doc[w] = (await base.x.svc.execute('qUnitStockDoc', A[w], { id: base.id })).acts; } catch (e) { doc[w] = null; }   // 读都被拒＝没有任何 acts
    }
    for (const w of WHO) for (const a of REQ) {
      cells++;
      const s = await stage(name, proposer);   // 新库试调用
      let allowed = true;
      try { const r = await s.asUser(a, w, payload(a, s.id, await s.rev())); if (r && r.replay) allowed = false; } catch (e) { allowed = false; }   // 已审定的重放是空操作，不算可做
      const listed = !!(doc[w] && doc[w].includes(a));
      ok(listed === allowed, `${name}${proposer ? '/提议人' + proposer : ''} × ${w} × ${a}：acts ${listed ? '有' : '无'}，实际调用${allowed ? '通过' : '被拒'}`);
      if (['wx', 'purchase', 'sales'].includes(w)) ok(!listed, `${w} 在 ${name} 不出 ${a}`);
    }
  }
}

async function diffCells() {
  for (const status of ['open', 'review', 'closed']) for (const [proposedBy, label] of [['fixture-keeper', '提议人keeper'], ['fixture-admin', '提议人admin']]) {
    const base = env();
    const seed = x => x.db.seed('unit_stock_diffs', 'usd_m1', { _id: 'usd_m1', kind: '现场异常', unit: '贸易分公司', specKey: 'k', srcId: 'j1', status, rev: 0, holds: false,
      frozen: { pieces: 0, weight: 0 }, note: '人工', by: 'fixture-keeper', byName: '人工', at: '2026-10-04T00:00:00Z', proposedIds: [proposedBy], resolveBy: proposedBy, logs: [] });
    seed(base);
    for (const w of WHO) {
      let acts = null;
      try { const r = await base.svc.execute('qUnitStockDiffs', A[w], {}); acts = r.rows[0] ? r.rows[0].acts : []; } catch (e) { acts = null; }
      for (const a of DIFF) {
        cells++;
        const s = env(); seed(s);
        let allowed = true;
        try { await s.svc.execute(a, A[w], a === 'resolveUnitDiff' ? { diffId: 'usd_m1', rev: 0, result: '人工处理完' } : { diffId: 'usd_m1', rev: 0, approve: true, reviewNote: '人工' }); } catch (e) { allowed = false; }
        const listed = !!(acts && acts.includes(a));
        ok(listed === allowed, `差异 ${status}/${label} × ${w} × ${a}：acts ${listed ? '有' : '无'}，实际调用${allowed ? '通过' : '被拒'}`);
        if (['wx', 'purchase', 'sales'].includes(w)) ok(!listed, `${w} 在差异 ${status} 不出 ${a}`);
      }
    }
  }
}

(async () => {
  console.log('【d447】单位寄存货 acts 矩阵');
  await jobCells(); await diffCells();
  // bills 凭证路径：只给 keeper／boss／admin，其余只回 hasBills
  const s = await stage('uploaded'); const seen = {};
  for (const w of ['keeper', 'boss', 'admin', 'sales']) { try { seen[w] = await s.x.svc.execute('qUnitStockDoc', A[w], { id: s.id }); } catch (e) { seen[w] = null; } }
  ok(seen.keeper && seen.keeper.bills && seen.keeper.hasBills === true, 'keeper 拿到 bills 且 hasBills');
  ok(seen.boss && seen.boss.bills, 'boss 拿到 bills'); ok(seen.admin && seen.admin.bills, 'admin 拿到 bills');
  ok(seen.sales && seen.sales.bills === undefined && seen.sales.hasBills === true, '业务经理不带 bills，只有 hasBills');
  const lst = await s.x.svc.execute('qUnitStockJobs', A.sales, {});
  ok(lst.rows.every(r => r.bills === undefined && typeof r.hasBills === 'boolean'), '列表对业务经理同样不带凭证路径');
  console.log(`共 ${cells} 格，${bad ? bad + ' 处不符' : '全部一致'}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
