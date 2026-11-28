// -*- coding: utf-8 -*-
// d6001 · 问650 · 写 trace 失败／卡住不影响回答
//   1 ai_traces 写不进去（集合缺失）：回答照出，ailogs 照写，ai_traces 没行
//   2 写入卡住不返回：save 在限时内（≤ 约 1.5 秒，这里把限时压到 200ms 验）返回 failed，不抛错
//   3 写入直接抛错：save 不抛、返回 failed
// 反证：撤掉 withTimeout 里「错误吞成结果」→ 3 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6001_q650_trace_fail_safe.js
const H = require('./_q650');
const TR = require('path').join(H.AI, 'trace.js');
const T = require(TR);
const keep = setInterval(() => {}, 100);   // 桩里卡住的写入不占事件循环，演练自己撑住
(async () => {
  H.reset({ traceOn: true, traceSalt: 'abcdef0123456789abcdef' });
  H.S.__missing = ['ai_traces'];
  const r = await H.ask('最近出了多少货');
  H.ok(r && r.ok && /102/.test(JSON.stringify(r.data)) && H.logs().length === 1 && H.traces().length === 0, '1 集合写不进：回答照出、ailogs 有 1 条、ai_traces 没行');
  const me = { role: 'admin', _openid: 'o-x' };
  const base = { cfg: { traceOn: true, traceSalt: 'abcdef0123456789abcdef' }, me, e: { question: '问' }, ctx: {}, r: { ok: true, data: { text: 'x' } }, rec: {}, id: 'L1', assistant: true, incog: false, stepOnly: false, book: '山晋', cmd: { push: x => x } };
  const hang = { coll: () => ({ add: () => new Promise(() => {}), doc: () => ({}) }) };
  const t0 = Date.now(); const a = await T.save(Object.assign({}, base, hang, { ms: 200 }));
  H.ok(a && a.wrote === false && a.failed === true && Date.now() - t0 < 1200, '2 写入卡住：限时内返回 failed（' + (Date.now() - t0) + 'ms）');
  let thrown = null, b;
  try { b = await T.save(Object.assign({}, base, { coll: () => ({ add: async () => { throw new Error('boom'); }, doc: () => ({}) }) })); } catch (x) { thrown = x; }
  H.ok(!thrown && b && b.wrote === false && b.failed === true, '3 写入抛错：save 不抛、返回 failed');
  if (!H.isRevert) H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "resolve({ error: x })", to: "resolve(Promise.reject(x))" }], '①错误不再吞成结果');
  clearInterval(keep);
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
