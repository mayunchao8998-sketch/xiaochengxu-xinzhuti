// -*- coding: utf-8 -*-
// d5981 · 问652-②点2：经营类常问题固定流程（preroute.bizFlow）：程序并行取 getBizSummary＋getSales(brief)，模型只一轮不带工具成文。
//   1 「本月销售情况」（领导）：模型调用 1 次且不带工具；查库 getBizSummary、getSales 各 1 次
//   2 「帮我看看本月销售情况」（不是整句常问法）：不预取，模型带工具选工具
//   3 本岗位没有 getBizSummary：pick 不走 bizFlow
//   4 客户岗：pick 不走（NO_ROLES）
//   5 带人名／对比词：pick 不走 bizFlow
// 撤修 D5981_MUT=nobiz（不走固定流程）→ 1 红。末行「共 N 项，通过 M，失败 K」。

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
hook(process.env.D5981_MUT || '', { nobiz: ['preroute.js', 'if (BIZ_FLOW.test(', 'if (false && BIZ_FLOW.test('] });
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
const run = async (id, who, q) => { Q = []; ML = []; await H.runOnce({ id, who, q, history: [], seed: [] }, model); return { q: Q.slice(), ml: ML.slice() }; };
(async () => {
  const a = await run('d5981a', 'o-bT', '本月销售情况');
  ok(a.ml.length === 1 && a.ml[0] === 0, '1 整句常问：模型 ' + a.ml.length + ' 次、带工具数 ' + a.ml.join(','));
  ok(a.q.filter(x => /^bizSummary$/.test(x)).length === 1 && a.q.filter(x => /^sales$/.test(x)).length === 1, '1b 查库 getBizSummary／getSales 各 1 次（' + a.q.join(',') + '）');
  const b = await run('d5981b', 'o-bT', '帮我看看本月销售情况');
  ok(b.ml.length >= 1 && b.ml[0] > 0, '2 不是整句常问法不预取：首轮带工具数 ' + b.ml[0]);
  const base = { role: 'boss', today: '2026-09-20', asst: A, staff: [{ name: '李杰' }] };
  const all = A.toolsFor('boss', { role: 'boss' }).map(t => t.name);
  const g = (q, o) => { const r = PR.pick(q, Object.assign({}, base, { allowed: all }, o)); return r && r.id; };
  ok(g('本月销售情况') === 'bizFlow', '3a pick 本月销售情况 → bizFlow');
  ok(g('本月销售情况', { allowed: all.filter(n => n !== 'getBizSummary') }) !== 'bizFlow', '3 无 getBizSummary 不走 bizFlow');
  ok(g('本月销售情况', { role: 'guest' }) == null, '4 客户岗不预取');
  ok(g('李杰本月销售情况') !== 'bizFlow' && g('本月销售情况和上月比') !== 'bizFlow', '5 带人名／对比词不走 bizFlow');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
