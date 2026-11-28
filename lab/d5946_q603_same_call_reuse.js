// -*- coding: utf-8 -*-
// d5946 · 问603：同一问里同名同参的工具调用复用结果（照问197「先治慢」），只在同一问内、参数严格相等，不跨问、不跨人。
// 复用落在 index.js 每问一份的 memo（键＝工具名＋归一后参数）；llm.js 同一工具的多个调用按先后串行，所以同一步并行发出的同参调用也命中。
// 判据：数 assistant.answer（真正查库）次数。
//   1  同一问「本月销售情况」：同一步并行两次＋下一步再一次 getBizSummary 同参 → 模型侧 3 次调用，查库只 1 次
//   2  反证：同一步两次 getBizSummary，参数差一个字（end 2026-09-20／2026-09-19）→ 查库 2 次
//   3  反证：换人（公司领导、运维）同问同参 → 各查 1 次，查库时用的都是本人身份
//   4  反证：同一人连问两问同参 → 第二问照样查库（不跨问）
// 撤修反证 D5946_MUT=nomemo（不走 memo）→ 1 红；loosekey（键不含参数）→ 2 红；global（memo 挪到模块级）→ 2、3、4 红（跨问命中上一问的缓存）。末行「共 N 项，通过 M，失败 K」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const MUT = process.env.D5946_MUT || '';
const P = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js');
const F_MEMO = 'try { r = memo[mk] || (memo[mk] = await askOnce()); }';
const F_KEY = "const mk = require('./fetchcap.js').memoKey(name, safe);";
const F_DECL = 'const memo = Object.create(null);';
if (MUT) {
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r);
    if (String(f) !== P || typeof t !== 'string') return t;
    if (t.indexOf(F_MEMO) < 0 || t.indexOf(F_KEY) < 0 || t.indexOf(F_DECL) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true;
    if (MUT === 'nomemo') return t.replace(F_MEMO, 'try { r = await askOnce(); }');
    if (MUT === 'loosekey') return t.replace(F_KEY, 'const mk = name;');
    if (MUT === 'global') return t.replace(F_DECL, 'const memo = (global.__d5946memo = global.__d5946memo || Object.create(null));');
    console.log('未知撤修 ' + MUT); process.exit(3);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 index.js'); });
}
const H = require('./aieval/harness.js');
const A = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'assistant.js'));
const orig = A.answer; let Q = [];
A.answer = async function (me, intent, args) { Q.push({ who: me && (me.openid || me._openid || me.userId || me.name) || '', k: intent + JSON.stringify(args) }); return orig.apply(this, arguments); };
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 「本月销售情况」整句问问652-②起走程序预取固定流程（模型不调工具）；本演练要测模型自己调工具时的复用，所以换成带「帮我看看」的问法，不命中预取，由模型自己调 getBizSummary
const QQ = '帮我看看本月销售情况', ARGS = { start: '2026-09-01', end: '2026-09-20' }, ARGS1 = { start: '2026-09-01', end: '2026-09-19' };
const tc = (id, a) => ({ id, type: 'function', function: { name: 'getBizSummary', arguments: JSON.stringify(a) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list, tag) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc(tag + i, a)) }]), usage: { total_tokens: 1 } });
// 脚本模型：plan 每一步是一组同步并行发出的参数；工具说明没展开时照提示原样重发本步；重写轮只回「好的。」；最后照抄最后一条工具结果
const mk = plan => { let step = 0, cur = null; return async p => {
  const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反') >= 0)) return say(msgs, '好的。');
  if (!(p.tools && p.tools.length)) return say(msgs, lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。');
  if (cur && /重新调用/.test(lt)) return call(msgs, cur, 'r' + step);
  if (step < plan.length) { cur = plan[step]; step++; return call(msgs, cur, 's' + step); }
  return say(msgs, lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。');
}; };
const run = async (id, who, plan) => { Q = []; const r = await H.runOnce({ id, who, q: QQ, history: [], seed: [] }, mk(plan)); return { r, q: Q.slice(), calls: (r.calls || []).filter(c => c.name === 'getBizSummary').length, out: JSON.stringify(r.toolOut || []) }; };
(async () => {
  const a = await run('d5946a', 'o-bT', [[ARGS, ARGS], [ARGS]]);
  ok(a.calls >= 3 && a.q.length === 1, '1 同一问同参三次（同步并行两次＋下一步一次）：模型调用 ' + a.calls + ' 次，查库 ' + a.q.length + ' 次（应 3／1）');
  const b = await run('d5946b', 'o-bT', [[ARGS, ARGS1]]);
  ok(b.calls >= 2 && b.q.length === 2, '2 参数差一个字：查库 ' + b.q.length + ' 次（应 2）');
  const c1 = await run('d5946c1', 'o-bT', [[ARGS]]), c2 = await run('d5946c2', 'o-a', [[ARGS]]);
  const w1 = c1.q.map(x => x.who).join(','), w2 = c2.q.map(x => x.who).join(',');
  ok(c1.q.length === 1 && c2.q.length === 1 && w1 && w2 && w1 !== w2, '3 换人同参：领导查库 ' + c1.q.length + ' 次、运维 ' + c2.q.length + ' 次（应各 1），查库身份 ' + (w1 && w2 && w1 !== w2 ? '各是本人' : '不对（' + w1 + '／' + w2 + '）'));
  const d1 = await run('d5946d1', 'o-bT', [[ARGS]]), d2 = await run('d5946d2', 'o-bT', [[ARGS]]);
  ok(d1.q.length === 1 && d2.q.length === 1, '4 同一人连问两问同参：第一问查库 ' + d1.q.length + ' 次、第二问 ' + d2.q.length + ' 次（应各 1，不跨问）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
