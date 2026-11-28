// -*- coding: utf-8 -*-
// 演练 d5904（问499-F3）：AI 读上一完整自然周快照，没封存就走 api 的按需封存路径（qUnitWeek→ucWeekSeal），当场取数，不答「待周结」
//   ① 没快照：调 api 封存一次，重读拿到数 ② 已封存：不再调 api（不重封）③ 没给 apiCall 或 api 失败仍是待周结（AI 自己不写库）
//   反证：撤掉按需封存 → ① 变红；撤掉「已有就不调」→ ② 变红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { ok, fails, fresh, S } = F;
const E = '电商分公司', ME = { _id: 'bE', role: 'boss', status: 'active', orgUnit: E, name: '电商领导' };
const TODAY = '2026-11-03';   // 周二 → 上一完整周 10-26～11-01
const WEEK = ['2026-10-26', '2026-11-01'];
const snap = { _id: 'uw_' + E + '_' + WEEK[0] + '_v1', unit: E, weekFrom: WEEK[0], weekTo: WEEK[1], ver: 1, fifo: { okSale: 1000, cogs: 800 } };
(async () => {
  const mk = mods => fresh('cloudfunctions/ai/data.js', mods);
  const run = async (D, withApi, sealed) => {
    S.uc_week_snap = sealed ? [Object.assign({}, snap)] : [];
    let calls = 0;
    const api = async a => { calls++; if (a.action === 'qUnitWeek' && !S.uc_week_snap.length) S.uc_week_snap.push(Object.assign({}, snap)); return { result: {} }; };
    const r = await D.ucWeekSnap(ME, TODAY, withApi ? api : undefined);
    return { r, calls };
  };
  const D = mk();
  console.log('── ① 没快照：当场封存并取数 ──');
  let x = await run(D, true, false);
  ok(x.calls === 1 && x.r.doc && x.r.doc.fifo.okSale === 1000 && x.r.week.join() === WEEK.join(), '没封存：调 api 一次，拿到快照（调用 ' + x.calls + ' 次）');
  console.log('── ② 已封存：不再调 api ──');
  x = await run(D, true, true);
  ok(x.calls === 0 && x.r.doc && x.r.doc.ver === 1, '已封存：0 次调用，直接读');
  console.log('── ③ 没有 apiCall／api 失败：仍是待周结，AI 不自己写库 ──');
  x = await run(D, false, false);
  ok(!x.r.doc && S.uc_week_snap.length === 0, '无 apiCall：doc 为空、库里没有被写');
  S.uc_week_snap = [];
  const bad = await D.ucWeekSnap(ME, TODAY, async () => { throw new Error('x'); });
  ok(!bad.doc && S.uc_week_snap.length === 0, 'api 抛错：待周结、不抛');
  console.log('── ④ 反证 ──');
  const D1 = mk({ 'cloudfunctions/ai/data.js': { replace: [{ from: "if (!doc && typeof apiCall === 'function')", to: 'if (false)' }] } });
  x = await run(D1, true, false);
  ok(!x.r.doc && x.calls === 0, '撤按需封存：没快照时仍待周结（反证变红）');
  const D2 = mk({ 'cloudfunctions/ai/data.js': { replace: [{ from: "if (!doc && typeof apiCall === 'function')", to: "if (typeof apiCall === 'function')" }] } });
  x = await run(D2, true, true);
  ok(x.calls === 1, '撤「已有就不调」：已封存也会多调一次（反证变红）');
  console.log(fails() ? '❌ d5904 有 ' + fails() + ' 处不对' : '✅ d5904 全过');
  process.exit(fails() ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5904 异常'); process.exit(1); });
