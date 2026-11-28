// -*- coding: utf-8 -*-
// d5944 · 问599-④ T2e：查的工具全被拒（没有权限）时，工具结果不再附【口径】行、校对不再要首句口径，回答照实说看不了，不出校对失败一行。
// 对照：有权限的岗位同一问照样带【口径】行（只对全拒豁免，不放宽有数的回答）。
// 反证 D5944_MUT=nolead（撤回 leadNeeds 的全拒豁免）→ 第 2、3 项变红；D5944_MUT=noerr（撤回 tv 报错不附口径篇幅）→ 第 1b 项变红；both 两处都撤 → 第 1、1b、2、3 项变红。末行「共 N 项，通过 M，失败 K」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const MUT = process.env.D5944_MUT || '';
const P = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js');
const FIXED2 = "const tv = (r, c, n) => toolView(r, c, n, me.role) + (deniedRes(r) ? '' : needNote(n));";
const FIXED = "const leadNeeds = () => (outs.length && outs.every(o => o.denied) ? [] : leadWords(ctx, me.role));";
if (MUT === 'nolead' || MUT === 'noerr' || MUT === 'both') {
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (String(f) === P && typeof t === 'string') { if (t.indexOf(FIXED) < 0 || t.indexOf(FIXED2) < 0) { console.log('撤修没生效'); process.exit(3); } hit = true; let u = t; if (MUT !== 'noerr') u = u.replace(FIXED, 'const leadNeeds = () => leadWords(ctx, me.role);'); if (MUT !== 'nolead') u = u.replace(FIXED2, 'const tv = (r, c, n) => toolView(r, c, n, me.role) + needNote(n);'); return u; } return t; };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 index.js'); });
}
const H = require('./aieval/harness.js'), Mo = require('./aieval/model.js');
const { FAIL_LINE } = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'revise.js'));
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 脚本模型：先调 getOutbound，拿到结果后照【口径】行写首句再照结果说；重写轮交诚实桩
const mk = log => async p => {
  const msgs = p.messages, tools = msgs.filter(m => m.role === 'tool');
  if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反了下面的原则') >= 0)) return Mo.stub(() => ({ stub: {} }), false)(p);
  if (!tools.length && p.tools && p.tools.length) return { text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getOutbound', arguments: JSON.stringify({ from: '2026-09-14', to: '2026-09-20' }) } }] }]), usage: { total_tokens: 1 } };
  msgs.forEach(m => { if (m.role !== 'assistant' && m.role !== 'system') log.push(String(m.content || '')); });
  let t = tools.length ? Mo.render(tools[tools.length - 1].content) : '没查到。';
  const lead = ((msgs.map(m => (m.role === 'tool' ? String(m.content || '') : '')).join('\n').match(/【口径】回答第一句要写明：([^\n]*)/) || [])[1] || '').trim();
  if (lead && t.indexOf(lead) < 0) t = lead + '\n' + t;
  return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } };
};
(async () => {
  const L1 = [];
  const r1 = await H.runOnce({ id: 'd5944a', who: 'o-p', q: '最近出了多少货', history: [], seed: [] }, mk(L1));
  const t1 = String(r1.text || '');
  ok(L1.some(c => c.indexOf('没有权限') >= 0) && L1.every(c => c.indexOf('【口径】') < 0), '1 物采查出库被拒：交给模型的消息里没有【口径】行');
  ok(L1.filter(c => c.indexOf('没有权限') >= 0).every(c => c.indexOf('【篇幅】') < 0 && !/\d/.test(c.replace(/"[a-z]+"/g, ''))), '1b 拒的返回不附【篇幅】行、不带数');
  ok(t1.indexOf(FAIL_LINE) < 0, '2 物采「最近出了多少货」不出校对失败一行：「' + t1.slice(0, 60) + '」');
  ok(/没有权限|看不了|查不了/.test(t1) && !/\d/.test(t1), '3 回答照实说看不了、不报数');
  const L2 = [];
  const r2 = await H.runOnce({ id: 'd5944b', who: 'o-bT', q: '最近出了多少货', history: [], seed: [] }, mk(L2));
  const t2 = String(r2.text || '');
  ok(L2.some(c => c.indexOf('【口径】回答第一句要写明：按近 7 天') >= 0), '4 对照：领导有权限，交给模型的消息照样附【口径】行');
  ok(/^按近 ?7 ?天/.test(t2) && t2.indexOf(FAIL_LINE) < 0, '5 对照：领导回答首句仍写口径、不出失败行：「' + t2.slice(0, 60) + '」');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
