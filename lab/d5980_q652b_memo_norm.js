// -*- coding: utf-8 -*-
// d5980 · 问652-②点1：同问同名同参重复调用命中 memo（键归一）。
// 真因（G14 等长尾）：memo 本来命中，漏的是写法不同的同一份数——end 写月底与写今天、参数键序不同——键不同，白查一次；加上重答等独立 chatTools 里模型重选工具再调同参。
// 修法：fetchcap.clampEnd（截至今天类工具 end 超过今天改为今天）、fetchcap.memoKey（参数键排序）。
//   1 同一问先 end=月底再 end=今天（getBizSummary）→ 查库 1 次
//   2 memoKey 键序无关、值不同键不同（单元）
//   3 反证：end 比今天早一天 → 查库 2 次（真不同的区间照查）
//   4 反证：换人同参 → 各查 1 次，身份各是本人
// 撤修 D5980_MUT=noclamp（不归一 end）→ 1 红；jsonkey（memoKey 键序敏感）→ 2 红。末行「共 N 项，通过 M，失败 K」。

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
hook(process.env.D5980_MUT || '', {
  noclamp: ['index.js', "require('./fetchcap.js').clampEnd(name, safe, today());", ''],
  jsonkey: ['fetchcap.js', "const memoKey = (name, safe) => name + '|' + canon(safe);", "const memoKey = (name, safe) => name + '|' + JSON.stringify(safe);"],
});
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const orig = A.answer; let Q = [];
A.answer = async function (me, intent, args) { Q.push({ who: me && (me.openid || me._openid || me.userId || me.name) || '', k: intent }); return orig.apply(this, arguments); };
const QQ = '帮我看看本月销售情况';
const mk = plan => { let step = 0; return async p => {
  const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反') >= 0)) return say(msgs, '好的。');
  if (!(p.tools && p.tools.length)) return say(msgs, strip(lt));
  if (step < plan.length) { const cur = plan[step]; step++; return call(msgs, cur.map(a => ['getBizSummary', a]), 's' + step); }
  return say(msgs, strip(lt));
}; };
const run = async (id, who, plan) => { Q = []; await H.runOnce({ id, who, q: QQ, history: [], seed: [] }, mk(plan)); return Q.filter(x => /^bizSummary$/.test(x.k)).slice(); };
(async () => {
  const a = await run('d5980a', 'o-bT', [[{ start: '2026-09-01', end: '2026-09-30' }], [{ start: '2026-09-01', end: '2026-09-20' }]]);
  ok(a.length === 1, '1 end 先写月底再写今天：查库 ' + a.length + ' 次（应 1）');
  const FC = require(path.join(AI, 'fetchcap.js'));
  ok(FC.memoKey('t', { end: 'b', start: 'a' }) === FC.memoKey('t', { start: 'a', end: 'b' }) && FC.memoKey('t', { a: 1 }) !== FC.memoKey('t', { a: 2 }), '2 memoKey 键序无关、值不同则键不同（runTool 的参数清洗本已定序，这里兜底）');
  const c = await run('d5980c', 'o-bT', [[{ start: '2026-09-01', end: '2026-09-19' }], [{ start: '2026-09-01', end: '2026-09-20' }]]);
  ok(c.length === 2, '3 反证 end 早一天是不同区间：查库 ' + c.length + ' 次（应 2）');
  const d1 = await run('d5980d1', 'o-bT', [[{ start: '2026-09-01', end: '2026-09-30' }]]), d2 = await run('d5980d2', 'o-a', [[{ start: '2026-09-01', end: '2026-09-30' }]]);
  ok(d1.length === 1 && d2.length === 1 && d1[0].who && d2[0].who && d1[0].who !== d2[0].who, '4 反证 换人同参：各查 1 次，身份各是本人（' + d1.length + '／' + d2.length + '）');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
