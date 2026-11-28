// -*- coding: utf-8 -*-
// d6119 · 问717 C3d99c3：按 FIFO 出数的工具（getStockValue／getMargin／getMyProfit）的结果后，统一带一行「【口径库】」，
//   原句取自 policy.js 口径库 P03、一字不另写，由 index.js needNote 这一个出口加；模型自己引用，程序不在回答后补写。
// 1 领导查库存货值：交给模型的工具消息带口径库原句  2 业务经理同  3 非 FIFO 工具（getInbound）不带
// 4 口径库没给的岗位（物采）不带  5 回答里的口径句是模型自己写的（桩模型引用），程序没补写  6 口径库原句与 policy.js P03 逐字一致
// 反证 D6119_MUT=off（撤掉 needNote 里的 toolcaliber 调用）→ 1、2、5 变红；D6119_MUT=hard（toolcaliber 里手写另一句）→ 6 变红
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const MUT = process.env.D6119_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const P = path.join(AI, 'index.js'), TC = path.join(AI, 'toolcaliber.js');
if (MUT) {
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (typeof t !== 'string') return t;
    if (MUT === 'off' && String(f) === P) { const a = " + require('./toolcaliber.js').note(n, me); };"; if (t.indexOf(a) < 0) { console.log('撤修没生效：没找到 needNote 的出口'); return t; } hit = true; return t.replace(a, "; };"); }
    if (MUT === 'hard' && String(f) === TC) { const a = "'\\n【口径库】' + e.text"; if (t.indexOf(a) < 0) { console.log('撤修没生效：没找到口径库取原文处'); return t; } hit = true; return t.replace(a, "'\\n【口径库】库存货值按移动加权平均算。'"); }
    return t; };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到目标文件'); });
}
const H = require('./aieval/harness.js'), Mo = require('./aieval/model.js'), SD = require('./aieval/seed_main200.js');
const POL = require(path.join(AI, 'policy.js'));
const SENT = POL.ENTRIES.find(x => x.id === 'P03').text;
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 脚本模型：先调 tool，拿到结果后，若工具消息里有【口径库】行就在回答里引用它（模型自己写），否则只报结果
const mk = (tool, args, log) => async p => {
  const msgs = p.messages, tools = msgs.filter(m => m.role === 'tool');
  if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反了下面的原则') >= 0)) return Mo.stub(() => ({ stub: {} }), false)(p);
  const retry = tools.length && /"retry":true/.test(String(tools[tools.length - 1].content || ''));
  if ((!tools.length || retry) && p.tools && p.tools.length) return { text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: tool, arguments: JSON.stringify(args) } }] }]), usage: { total_tokens: 1 } };
  tools.forEach(m => log.push(String(m.content || '')));
  const body = tools.length ? Mo.render(tools[tools.length - 1].content) : '没查到。';
  const cal = ((tools.map(m => String(m.content || '')).join('\n').match(/【口径库】([^\n]*)/) || [])[1] || '').trim();
  const t = (cal ? cal + '\n' : '') + body;
  return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } };
};
(async () => {
  const L1 = [], L2 = [], L3 = [], L4 = [];
  const r1 = await H.runOnce({ id: 'd6119a', who: 'o-bT', q: '库存货值怎么算的，用的什么口径', history: [], seed: [], setup: S => SD.apply(S) }, mk('getStockValue', {}, L1));
  ok(L1.some(c => c.indexOf('【口径库】' + SENT) >= 0), '1 领导查库存货值：工具消息带口径库原句');
  const r2 = await H.runOnce({ id: 'd6119b', who: 'o-jc-s', q: '库存货值怎么算的，用的什么口径', history: [], seed: [], setup: S => SD.apply(S) }, mk('getStockValue', {}, L2));
  ok(L2.some(c => c.indexOf('【口径库】' + SENT) >= 0), '2 业务经理查库存货值：同样带');
  await H.runOnce({ id: 'd6119c', who: 'o-bT', q: '这个月入库了多少', history: [], seed: [], setup: S => SD.apply(S) }, mk('getInbound', {}, L3));
  ok(L3.length > 0 && L3.every(c => c.indexOf('【口径库】') < 0), '3 非 FIFO 工具（getInbound）不带');
  await H.runOnce({ id: 'd6119d', who: 'o-p', q: '库存货值多少', history: [], seed: [], setup: S => SD.apply(S) }, mk('getStockValue', {}, L4));
  ok(L4.every(c => c.indexOf('【口径库】') < 0), '4 口径库没给的岗位（物采）不带');
  ok(String(r1.text || '').indexOf(SENT) >= 0, '5 领导回答里有口径原句（桩模型从工具结果引用，程序没补写）：「' + String(r1.text || '').slice(0, 50) + '」');
  const src = fs.readFileSync(TC, 'utf8');
  ok(L1.join('\n').split('【口径库】').slice(1).every(s => s.indexOf(SENT) === 0) && (MUT === 'hard' || !/看板毛利|库存货值一律/.test(src)), '6 口径库原句与 policy.js P03 逐字一致，toolcaliber.js 里没另写一份');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
