// -*- coding: utf-8 -*-
// d6006 · 问650 · 保留 365 天，dailyJob 清（审核裁定①）
//   1 RETAIN_DAYS＝365
//   2 retire：只清 365 天前的行，之内的（含 364 天前）都留
//   3 集合不存在时 retire 不抛
//   4 dailyJob 真的调了 retire（经 runDaily 跑一次，老行没了、新行在）
// 反证：①保留期改 30 天 → 2 红；②dailyJob 撤掉 retire 调用 → 4 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6006_q650_trace_retire.js
const H = require('./_q650');
const T = require(require('path').join(H.AI, 'trace.js'));
const DAY = 86400000;
const as = H.as;
(async () => {
  H.ok(T.RETAIN_DAYS === 365, '1 保留期 365 天');
  const seen = [];
  const coll = n => ({ where: c => ({ remove: async () => { seen.push({ n, c }); } }) });
  const cmd = { lt: v => ({ lt: v }) };
  const t0 = 1700000000000;
  await T.retire(coll, cmd, t0);
  H.ok(seen.length === 1 && seen[0].n === 'ai_traces' && seen[0].c.ts && seen[0].c.ts.lt === t0 - 365 * DAY, '2 retire 只删 ts 早于「现在减 365 天」的行');
  let thrown = null; try { await T.retire(() => { throw new Error('没集合'); }, cmd); } catch (x) { thrown = x; }
  H.ok(!thrown, '3 集合不存在时 retire 不抛');
  H.reset({ traceOn: true });
  const now = Date.now();
  H.S.ai_traces = [H.mk({ id: 'old', ts: now - 366 * DAY }), H.mk({ id: 'edge', ts: now - 364 * DAY }), H.mk({ id: 'new', ts: now - DAY })];
  as('o-a'); await H.ai.main({ action: 'runDaily' });
  const ids = H.traces().map(t => t._id).sort().join(',');
  H.ok(ids === 'edge,new', '4 经 runDaily 跑一次：超 365 天的没了，之内的在（剩 ' + ids + '）');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: 'const RETAIN_DAYS = 365;', to: 'const RETAIN_DAYS = 30;' }], '①保留期缩短');
    H.proof(__filename, [{ file: 'cloudfunctions/ai/index.js', from: 'await TR.retire(aiColl, db().command);', to: '' }], '②dailyJob 不调 retire');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
