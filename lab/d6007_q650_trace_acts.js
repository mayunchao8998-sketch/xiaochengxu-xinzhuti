// -*- coding: utf-8 -*-
// d6007 · 问650 · 用户后续动作回写到上一行
//   1 同一会话连问两次：第一行 act 里多一条 next，第二行 act 为空（动作只往上一行写）
//   2 actsFor：下一问正好是上一轮追问胶囊 → fup；本轮判了改口 → corr；判了改写重问 → rephrase
//   3 点踩（markBad）：开关开着，对应行 act 多一条 bad（原因经脱敏）；开关关着，不建不改
//   4 回写的上一行不存在（当时没开）→ 静默，不抛
// 反证：①撤掉点踩回写 → 3 红；②撤掉 next 回写（actsFor 不产出）→ 1 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6007_q650_trace_acts.js
const H = require('./_q650');
const T = require(require('path').join(H.AI, 'trace.js'));
(async () => {
  H.reset({ traceOn: true });
  await H.ask('最近出了多少货', 'o-a', { sid: 's1' });
  await H.ask('本月毛利是多少', 'o-a', { sid: 's1' });
  const [a, b] = H.traces().sort((x, y) => x.ts - y.ts);
  H.ok(H.traces().length === 2 && a && b && a.act.length === 1 && a.act[0].k === 'next' && b.act.length === 0, '1 第一行多一条 next，第二行 act 为空（' + JSON.stringify((a || {}).act) + '）');
  const prev = { fups: ['看分月明细'], sid: '', ts: 1000 };
  const A = (o) => T.actsFor(prev, Object.assign({ e: { question: '' }, ctx: {}, rec: {}, now: 5000 }, o)).map(x => x.k).join(',');
  H.ok(A({ e: { question: '看分月明细' } }) === 'fup' && A({ ctx: { corr: true } }) === 'corr' && A({ rec: { rephrase: true } }) === 'rephrase' && T.actsFor(null, { e: { question: 'x' } }).length === 0, '2 fup／corr／rephrase 各记各的；没有上一行不记');
  H.reset({ traceOn: true });
  const r = await H.ask('最近出了多少货', 'o-a', { sid: 's2' });
  const lg = H.logs()[0];
  await H.ai.main({ action: 'markBad', logId: lg._id, why: [] });
  const tr = H.traces()[0];
  H.ok(tr && tr.act.some(x => x.k === 'bad'), '3 开着：点踩写进 act');
  H.reset({}); await H.ask('最近出了多少货', 'o-a', { sid: 's3' });
  await H.ai.main({ action: 'markBad', logId: H.logs()[0]._id, why: [] });
  H.ok(H.traces().length === 0, '3 关着：不建不改');
  const quiet = await T.act({ coll: () => ({ doc: () => ({ update: async () => { throw new Error('没这行'); } }) }), cmd: { push: x => x }, cfg: { traceOn: true }, id: 'nope', a: { k: 'bad', at: 1 } });
  H.ok(quiet && quiet.wrote === false, '4 回写的行不在：静默不抛');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'cloudfunctions/ai/index.js', from: "await TR.act({ coll: aiColl, cmd: db().command, cfg: cfgT,", to: "await (async () => ({}))({ coll: aiColl, cfg: cfgT," }], '①撤点踩回写');
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (!acts.length && o.e && o.e.sid", to: "if (false && o.e && o.e.sid" }], '②撤 next');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
