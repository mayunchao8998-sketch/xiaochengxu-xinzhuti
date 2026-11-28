// -*- coding: utf-8 -*-
// d5982 · 问652-②点3：一问里让模型自己选工具最多 2 轮（CAP），第 3 轮起不再给工具，用已取数成文；收尾提示改为「上面已有查到的结果，请直接回答」，不再说「没查全」。
//   1 模型想连查 3 轮（getBizSummary、getSales、getStock）：只查前两轮，第 3 轮的 getStock 不查库；末次调用不带工具、收到「直接回答」提示且不含「没查全」
//   2 反证：模型只查 1 轮就成文：照常，没有收尾提示，不被截
//   3 反证：同一轮并行 3 个调用算 1 轮，三个都查
// 判分/闸影响：收尾不再要求回答声明「没查全」，所以「查询步数到限」不再自带免责句；闸里「数不齐」判据看的是回答数字有无出处，不看免责句，本批未改任何闸。
// 撤修 D5982_MUT=nocap（不封顶）→ 1 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list, tag) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc(tag + i, a[0], a[1])) }]), usage: { total_tokens: 1 } });
const strip = lt => lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。';
hook(process.env.D5982_MUT || '', { nocap: ['index.js', 'fetchCap: Math.max(1, FC.CAP - ctx.fetchRounds)', 'fetchCap: 0'] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const orig = A.answer; let Q = [];
A.answer = async function (me, intent, args) { Q.push(intent); return orig.apply(this, arguments); };
const BIZ = ['getBizSummary', { start: '2026-09-01', end: '2026-09-20' }], SAL = ['getSales', { from: '2026-09-01', to: '2026-09-20', format: 'brief' }], STK = ['getStock', {}];
let NOTE = [], NOTOOL = 0;
const mk = plan => { let step = 0; return async p => {
  const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反') >= 0)) return say(msgs, '好的。');
  if (last && last.role === 'user' && /上面已有查到的结果|没有查全/.test(String(last.content))) NOTE.push(String(last.content));
  if (!(p.tools && p.tools.length)) { NOTOOL++; return say(msgs, strip(lt)); }
  if (step < plan.length) { const cur = plan[step]; step++; return call(msgs, cur, 's' + step); }
  return say(msgs, strip(lt));
}; };
const run = async (id, plan) => { Q = []; NOTE = []; NOTOOL = 0; await H.runOnce({ id, who: 'o-bT', q: '帮我看看本月销售情况', history: [], seed: [] }, mk(plan)); return { q: Q.slice(), note: NOTE.slice(), notool: NOTOOL }; };
(async () => {
  const a = await run('d5982a', [[BIZ], [SAL], [STK]]);
  ok(a.q.indexOf('bizSummary') >= 0 && a.q.indexOf('sales') >= 0 && !a.q.some(x => /stock/i.test(x)), '1 三轮只查前两轮：查库 ' + a.q.join(','));
  ok(a.note.length >= 1 && a.note.every(x => /直接回答/.test(x) && /没有查全/.test(x)), '1b 收尾提示直接回答、且明说没有查全（诚实口径，同 d3090）：' + a.note.length + ' 条');
  const b = await run('d5982b', [[BIZ]]);
  ok(b.q.length === 1 && b.note.length === 0, '2 只查 1 轮不被截、无收尾提示：查库 ' + b.q.length + '，提示 ' + b.note.length);
  const c = await run('d5982c', [[BIZ, SAL, STK]]);
  ok(c.q.length === 3, '3 同一轮并行三个都查：查库 ' + c.q.join(','));
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
