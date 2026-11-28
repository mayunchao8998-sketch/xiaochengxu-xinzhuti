// -*- coding: utf-8 -*-
// d6008 · 问650 · 假名 uk：同人稳定、异人不同、不含 openid／姓名；盐只生成一次；一问一行（重复写入无害）
//   1 同一个人两次提问 uk 相同；两个人 uk 不同
//   2 盐已存在则复用，不重新生成（换盐会让同一个人换假名）
//   3 盐存不进去（aiconfig 写失败）→ 不写 trace，不乱给假名
//   4 同一 logId 重复写入：只有一行（_id 幂等，第二次 add 失败只 warn）
// 反证：①uk 里直接放 openid 前缀 → 1 红；②盐每次重新生成 → 2 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6008_q650_trace_uk.js
const H = require('./_q650');
const T = require(require('path').join(H.AI, 'trace.js'));
(async () => {
  H.reset({ traceOn: true });
  await H.ask('最近出了多少货', 'o-a'); await H.ask('本月发了多少吨', 'o-a'); await H.ask('最近出了多少货', 'o-bT');
  const t = H.traces();
  const byRole = r => t.filter(x => x.role === r).map(x => x.uk);
  H.ok(t.length === 3 && byRole('admin').length === 2 && byRole('admin')[0] === byRole('admin')[1] && byRole('boss')[0] !== byRole('admin')[0], '1 同人同 uk、异人不同');
  H.ok(t.every(x => /^[0-9a-f]{12}$/.test(x.uk) && x.uk.indexOf('o-') < 0), '1 uk 是 12 位十六进制、不含 openid');
  const bu = salt => T.build({ me: { role: 'sales', _openid: 'o-same' }, e: { question: '问问题' }, ctx: {}, rec: {}, r: { ok: true, data: { text: 'x' } }, salt, now: 1, book: '山晋' }).uk;
  H.ok(bu('s'.repeat(20)) !== bu('t'.repeat(20)) && bu('s'.repeat(20)) === bu('s'.repeat(20)), '1 uk 由盐加 openid 哈希而来：换盐则变，同盐则稳（不可由 openid 直接推出）');
  const salt1 = H.S.aiconfig[0].traceSalt;
  await H.ask('本月出库吨数', 'o-p');
  H.ok(salt1 && H.S.aiconfig[0].traceSalt === salt1, '2 盐只生成一次、后续复用');
  H.reset({ traceOn: true });
  H.S.__missing = ['aiconfig'];
  const base = { cfg: { traceOn: true }, me: { role: 'sales', _openid: 'o-z' }, e: { question: '问' }, ctx: {}, r: { ok: true, data: { text: 'x' } }, rec: {}, id: 'L9', assistant: true, incog: false, stepOnly: false, book: '山晋', cmd: { push: x => x } };
  const adds = [];
  const coll = n => ({ add: async d => { adds.push(d); }, doc: () => ({ update: async () => { throw new Error('写不进'); }, get: async () => ({ data: {} }) }) });
  const r3 = await T.save(Object.assign({}, base, { coll }));
  H.ok(adds.length === 0 && r3.wrote === false, '3 盐存不进：一行不写');
  H.reset({ traceOn: true, traceSalt: 'abcdef0123456789abcdef' });
  const o = { cfg: { traceOn: true, traceSalt: 'abcdef0123456789abcdef' } };
  const seen = {};
  const coll2 = n => ({ add: async ({ data }) => { if (seen[data._id]) throw new Error('重复'); seen[data._id] = data; }, doc: () => ({}) });
  await T.save(Object.assign({}, base, o, { coll: coll2 })); const r4 = await T.save(Object.assign({}, base, o, { coll: coll2 }));
  H.ok(Object.keys(seen).length === 1 && r4.wrote === false, '4 重复写同一 logId：仍只有一行，第二次静默失败');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "uk: sha(salt + '|' + me._openid, 12)", to: "uk: String(me._openid).replace(/[^0-9a-f]/g, '0').padEnd(12, '0').slice(0, 12) + ''.padEnd(0)" }], '①uk 不是哈希、可逆');
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (cfg && typeof cfg.traceSalt === 'string' && cfg.traceSalt.length >= 16) { SALT = cfg.traceSalt; return SALT; }", to: "" }], '②盐不复用');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
