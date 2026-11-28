// -*- coding: utf-8 -*-
// d7602 · 问1053-07（问313-4）：「最近销售情况」这一类泛指近况的问法走固定流程（preroute.recentFlow）：程序并行取 getSales＋getOutbound（窗口近 7 天），模型只一轮不带工具成文。
//   1 「最近销售情况」（领导）：模型 1 次且不带工具；查库 sales、outbound 各 1 次
//   2 同类问法（近期出货情况、这几天发货怎么样、最近销售）一并走 recentFlow，窗口同为近 7 天
//   3 点了具体期间（本月、上周）不走 recentFlow；带人名、对比词不走；客户岗不走；帮我看看…（非整句）不预取
//   4 本岗位只有其中一个工具：只取那一个
// 撤修 D7602_MUT=norecent（不走固定流程）→ 1、2 红。末行「共 N 项，通过 M，失败 K」。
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
const strip = lt => { const x = lt.match(/【口径】回答第一句要写明：([^\n]*)/); return (x ? x[1] + '\n' : '') + (lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。'); };
hook(process.env.D7602_MUT || '', { norecent: ['preroute.js', 'if (RECENT_FLOW.test(', 'if (false && RECENT_FLOW.test('] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const PR = require(path.join(AI, 'preroute.js'));
const orig = A.answer; let Q = [];
A.answer = async function (me, intent, args) { Q.push(intent); return orig.apply(this, arguments); };
let ML = [];
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  ML.push((p.tools || []).length);
  if (p.tools && p.tools.length && !(last && last.role === 'tool')) return call(msgs, [['getBizSummary', { start: '2026-09-01', end: '2026-09-20' }]], 'x');
  return say(msgs, strip(String((last && last.content) || ''))); };
const run = async (id, who, q) => { Q = []; ML = []; await H.runOnce({ id, who, q, history: [], seed: [] }, model); return { q: Q.slice(), ml: ML.slice() }; };
(async () => {
  const a = await run('d7602a', 'o-bT', '最近销售情况');
  ok(a.ml.length === 1 && a.ml[0] === 0, '1 整句常问：模型 ' + a.ml.length + ' 次、带工具数 ' + a.ml.join(','));
  ok(a.q.filter(x => /^sales$/.test(x)).length === 1 && a.q.filter(x => /^outbound$/.test(x)).length === 1 && !a.q.some(x => /^bizSummary$/.test(x)), '1b 查库 sales／outbound 各 1 次、没查 bizSummary（' + a.q.join(',') + '）');
  const base = { role: 'boss', today: '2026-09-20', asst: A, staff: [{ name: '李杰' }] };
  const all = A.toolsFor('boss', { role: 'boss' }).map(t => t.name);
  const gr = (q, o) => PR.pick(q, Object.assign({}, base, { allowed: all }, o));
  const g = (q, o) => { const r = gr(q, o); return r && r.id; };
  ['最近销售情况', '近期出货情况', '这几天发货怎么样', '最近销售', '近期的销售概况', '咱们最近销售怎么样'].forEach(q => {
    const r = gr(q); const c = r && r.calls || [];
    ok(r && r.id === 'recentFlow' && c.length === 2 && c.every(x => x.args.from === '2026-09-14' && x.args.to === '2026-09-20') && c.map(x => x.tool).sort().join() === 'getOutbound,getSales', '2 ' + q + ' → recentFlow 近 7 天 getSales＋getOutbound');
  });
  ['本月销售情况', '上周出货情况'].forEach(q => ok(g(q) !== 'recentFlow', '3a 点了期间不走 recentFlow：' + q));
  ok(g('李杰最近销售情况') !== 'recentFlow' && g('最近销售情况和上月比') !== 'recentFlow', '3b 带人名／对比词不走');
  ok(g('最近销售情况', { role: 'guest' }) == null, '3c 客户岗不预取');
  ok(g('帮我看看最近销售情况') !== 'recentFlow', '3d 非整句不预取');
  { const r = gr('最近销售情况', { allowed: all.filter(n => n !== 'getOutbound') }); ok(r && r.id === 'recentFlow' && r.calls.length === 1 && r.calls[0].tool === 'getSales', '4 只有 getSales 时只取它'); }
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
