// -*- coding: utf-8 -*-
// 问650 演练公用：加载 ai 云函数（本机桩，不连线上、不调真模型）、按需撤修补丁、问一问并取 ailogs／ai_traces 行。
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const R = path.join(__dirname, '..'), AI = path.join(R, 'cloudfunctions/ai');
let _ps = []; try { _ps = JSON.parse(process.env.Q677_PATCH || '[]').filter(x => x.file === 'cloudfunctions/ai/index.js').map(x => ({ from: x.from, to: x.to })); } catch (x) { _ps = []; }   // index.js 走 load，补丁用 load 的 replace 注入
const ai = load('cloudfunctions/ai/index.js', _ps.length ? { replace: _ps } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const PRE = /系统已按当前身份查好/;
const all = p => p.messages.map(m => String(m.content || '')).join('\n');
const lastUser = p => { const us = p.messages.filter(m => m.role === 'user'); return String((us[us.length - 1] || {}).content || ''); };
llm._setModel(async p => {
  const txt = all(p), uq = lastUser(p), toolsOn = (p.tools || []).length > 0;
  const hasData = PRE.test(uq) || p.messages.some(m => m.role === 'tool');
  let msg;
  if (!hasData && toolsOn) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getOutbound', arguments: '{}' } }] };
  else { const lead = (txt.match(/【口径】回答第一句要写明：([^\n]*)/) || [])[1] || ''; msg = { role: 'assistant', content: (lead ? lead + '\n' : '') + '共发货 102.000 吨。' }; }
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '❌ 失败 ') + m); };
function reset(cfg) { seed(S); S.ai_memory = []; S.ailogs = []; S.ai_traces = []; S.ai_sessions = []; S.aiconfig = [Object.assign({ _id: 'CONFIG' }, cfg || {})]; S.__missing = []; }
async function ask(q, openid, extra) { as(openid || 'o-a'); let r; try { r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); } catch (x) { r = { thrown: x }; } return r; }
const logs = () => (S.ailogs || []).filter(l => l && l.action === 'assistant');
const traces = () => (S.ai_traces || []);
// 父进程：做撤修补丁重跑本演练，必须红
function proof(selfFile, patches, tag) {
  const p = BASE.patchProof(patches, selfFile);
  ok(p.red, '撤修反证 ' + tag + '：补丁后本演练变红（' + p.fails + ' 条红）');
}
function finish() { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); }
module.exports = { ai, S, as, ok, reset, ask, logs, traces, proof, finish, isRevert, R, AI, count: () => ({ N, M, K }) };
// 造一行（走正式 build，盐固定）：mk({role,book,openid,q,final,day,ts,flags,...覆盖})
const T0 = require(path.join(AI, 'trace.js'));
let SEQ = 0;
function mk(o) {
  o = o || {}; const me = { role: o.role || 'sales', _openid: o.openid || 'o-u' + (SEQ++), companyKey: o.co || '', company: o.co || '' };
  const row = T0.build({ me, e: { question: o.q || '最近出了多少货', sid: o.sid || '', history: [] }, ctx: { trace: o.trace || { tools: [{ id: 't1', name: 'getOutbound', args: {} }], facts: [{ id: 't1', ok: true, denied: false, text: '共发货 102.000 吨。', nums: { 吨: 102 } }] } }, rec: Object.assign({ ms: 900 }, o.rec || {}), r: { ok: true, data: { text: o.final || '共发货 102.000 吨。', fups: o.fups || [] } }, salt: 'abcdef0123456789abcdef', now: o.ts || Date.now(), book: o.book || '山晋' });
  row._id = o.id || ('L' + (SEQ++));
  if (o.flags) Object.assign(row.flags, o.flags);
  if (o.humanAnswer) row.humanAnswer = o.humanAnswer;
  return row;
}
module.exports.mk = mk;
