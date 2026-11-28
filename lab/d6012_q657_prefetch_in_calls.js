// -*- coding: utf-8 -*-
// d6012 · 问657：preroute 预取的工具调用和模型调用一样记进留痕 calls（名称 tool、参数 args、耗时 ms、来源 source=prefetch、ok）。
//   1 「本月销售情况」（领导，走 bizFlow 预取 getBizSummary＋getSales）：留痕 calls 里有两条 prefetch，名称对、参数带期间、ms 为数
//   2 预取记录不带 model／tokens／error（不影响额度结算、失败判断）；模型调用那条照旧只有 1 条
//   3 不是常问整句（不预取）：calls 里没有 prefetch 条
// 反证 D6012_MUT=nopush（撤掉预取记 calls）→ 1、1b 红。末行「共 N 项，通过 M，失败 K」。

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
hook(process.env.D6012_MUT || '', { nopush: ['index.js', "source: 'prefetch', ok: okp", "source: 'x', ok: okp"] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const PR = require(path.join(AI, 'preroute.js'));
const orig = A.answer; let Q = [];
A.answer = async function (me, intent, args) { Q.push(intent); return orig.apply(this, arguments); };
let ML = [];
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  ML.push((p.tools || []).length);
  if (p.tools && p.tools.length && !(last && last.role === 'tool')) return call(msgs, [['getBizSummary', { start: '2026-09-01', end: '2026-09-20' }]], 'x');
  return say(msgs, strip(lt)); };
const run = async (id, who, q) => { Q = []; ML = []; H.S.ailogs = []; await H.runOnce({ id, who, q, history: [], seed: [] }, model); const lg = [].concat(H.S.ailogs || []).filter(x => x && x.action === 'assistant').pop(); return { q: Q.slice(), ml: ML.slice(), calls: (lg && lg.calls) || [] }; };
(async () => {
  const a = await run('d6012a', 'o-bT', '本月销售情况');
  const pf = a.calls.filter(c => c.source === 'prefetch');
  ok(pf.length === 2 && pf.map(c => c.tool).sort().join(',') === 'getBizSummary,getSales' && pf.every(c => typeof c.ms === 'number' && c.ok === true), '1 预取两条进 calls（' + pf.map(c => c.tool + ':' + c.ms + 'ms').join(',') + '）');
  const bz = pf.filter(c => c.tool === 'getBizSummary')[0];
  ok(!!bz && !!bz.args && /^\d{4}-\d{2}-\d{2}$/.test(String(bz.args.start)) && /^\d{4}-\d{2}-\d{2}$/.test(String(bz.args.end)), '1b getBizSummary 参数带期间（' + JSON.stringify(bz && bz.args) + '）');
  ok(pf.every(c => !c.model && !c.tokens && !c.error) && a.calls.filter(c => c.model).length === 1, '2 预取条不带 model／tokens／error，模型调用仍 1 条（共 ' + a.calls.length + ' 条）');
  const b = await run('d6012b', 'o-bT', '帮我看看本月销售情况');
  ok(b.calls.filter(c => c.source === 'prefetch').length === 0, '3 非常问整句不预取，calls 无 prefetch 条');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
