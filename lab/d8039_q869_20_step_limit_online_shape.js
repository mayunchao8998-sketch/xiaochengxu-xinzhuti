// -*- coding: utf-8 -*-
// d8039 · 问869-20：真机「这次查询步数到限，没查全」——线上 ailogs（云端只读）里仅 2 条（2026-11-11），都是 getStock 同参数连调两次、两次都取到数，
//   原因＝模型重调已成功的同一调用，收尾却按「步数用完」要求声明没查全。工具侧已由问1091-11 治（重复且都成功→「已查到的就是全部」收尾），本演练把线上这个形状固定下来：
//   a 线上形状（getStock 无参成功后原样重调）：只查一次库、收尾提示不含「没有查全」、收尾不带工具
//   b 真没查全的形状（第一次成功后换参数再查，步数用完）：仍走「没有查全」声明，不装作都查了（只许更严）
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8039_q869_20_step_limit_online_shape.js
// 反证：D8039_REVERT=1 把收尾换回一律 STOP_NOTE，a 必须红。末行「共 N 项，通过 M，失败 K」。
'use strict';// -*- coding: utf-8 -*-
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
hook(process.env.D8039_REVERT === '1' ? 'always' : '', { always: ['llm.js', 'closeDone ? DONE_NOTE : STOP_NOTE', 'STOP_NOTE'] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
// 问869-20(d)：固定时间预算与步时限，免得批量跑机器忙时，墙钟超时把「重复调用收尾」换成「超时收尾」而偶发 2/4
const _llm = require(path.join(AI, 'llm.js')); _llm._setBudgetMs(600000); _llm._setStepMs(600000, 600000);
const orig = A.answer; let Q = [];
A.answer = async function (me, intent, args) { Q.push(intent); return orig.apply(this, arguments); };
let NOTE = [], NOTOOL = 0;
const mk = plan => { let step = 0; return async p => {
  if (process.env.DBG) console.log('MODEL', (p.tools && p.tools.length) || 0, JSON.stringify(p.messages.slice(-1)).slice(0, 200));
  const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反') >= 0)) return say(msgs, '好的。');
  if (last && last.role === 'user' && /直接(据此)?回答/.test(String(last.content))) NOTE.push(String(last.content));
  if (!(p.tools && p.tools.length)) { NOTOOL++; return say(msgs, strip(lt)); }
  if (step < plan.length) { const cur = plan[step]; step++; return call(msgs, cur, 's' + step); }
  return say(msgs, strip(lt));
}; };
const run = async (id, plan) => { Q = []; NOTE = []; NOTOOL = 0; await H.runOnce({ id, who: 'o-bT', q: '12×12还剩多少', history: [], seed: [] }, mk(plan)); return { q: Q.slice(), note: NOTE.slice(), notool: NOTOOL }; };
const S1 = ['getStock', {}], S2 = ['getStock', { spec: 'Φ12×9000' }];
(async () => {
  const a = await run('d8039a', [[S1], [S1]]);
  ok(a.q.length === 1, 'a1 线上形状：重调只查一次库：' + a.q.join(','));
  ok(a.note.length >= 1 && a.note.every(x => !/没有查全/.test(x) && /就是全部/.test(x)), 'a2 收尾提示是「已查到的就是全部」、不含「没有查全」：' + a.note.length + ' 条');
  ok(a.notool >= 1, 'a3 收尾不带工具');
  const b = await run('d8039b', [[S1], [S2], [['getStock', { spec: 'Φ16×9000' }]]]);
  ok(b.note.length >= 1 && b.note.some(x => /没有查全/.test(x)) && !b.note.some(x => /就是全部/.test(x)), 'b 换参数继续查、步数用完：仍声明「没有查全」，不用「就是全部」冒充：提示 ' + b.note.length + ' 条');
  console.log(' [信息] 查库 ' + b.q.join(',') + '；提示：' + b.note.map(x => x.slice(0, 20)).join(' | '));
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
