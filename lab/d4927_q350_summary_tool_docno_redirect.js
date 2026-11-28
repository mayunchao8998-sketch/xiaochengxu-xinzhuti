// -*- coding: utf-8 -*-
// d4927 · 问350 模型选了没有单号参数的汇总工具（getMyPlans/getPlanProgress/getApprovals）：程序按问句单号改查 getDocStatus，只在本人有权看的单里找；查得到报状态、查不到整句说没查到、越权的单不泄露。
// 反证：D4927_MUT=noscope 撤掉岗位范围限制（越权单变可查）、D4927_MUT=notfound 撤掉「没查到」整句，必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D4927_MUT || '';
process.env.AI_PREROUTE = '0';   // 问313-4：带单号默认由程序直接查（d4941）；本演练测的是「模型选错工具时的改查兜底」，所以关预取让模型来选
const rep = MUT === 'noscope' ? [{ from: '(all || own(me, o)));\n      const pl', to: 'true);\n      const pl' }, { from: "const os = (me.role === 'sales' || me.role === 'boss') ? await ownOrdersOf(env, me) : await env.orders(), pls", to: 'const os = await env.orders(), pls' }] : MUT === 'notfound' ? [{ from: "return { text: '没查到单号 ' + dn + '（只能查你有权看的单）。', table: [] };", to: "return { text: '该单已处理。', table: [] };" }] : [];
const asstPath = path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js');
if (rep.length) { const mm = load('cloudfunctions/ai/assistant.js', { replace: rep }); require.cache[asstPath] = { id: asstPath, filename: asstPath, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
let NO = '', CALLS = 0, TOOL = 'getMyPlans';
llm._setModel(async p => { CALLS++; const msgs = p.messages || []; if (CALLS <= 1) { const tc = { id: '1', type: 'function', function: { name: TOOL, arguments: JSON.stringify({}) } }; return { text: '', tool_calls: [{ id: '1', name: TOOL, arguments: tc.function.arguments }], messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [tc] }]), usage: { total_tokens: 1 } }; } return { text: '好', messages: msgs, usage: { total_tokens: 1 } }; });
const ask = async (who, no) => { NO = no; CALLS = 0; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: '查一下 ' + no + ' 这张单' }); const d = (r && r.data) || r || {}; return (d.steps || []).map(s => JSON.stringify(s.result || s.out || '')).join('') + ' ' + JSON.stringify(d); };
(async () => {
  const has = (t, re) => re.test(t);
  for (const tl of ['getMyPlans', 'getPlanProgress', 'getApprovals']) {
    TOOL = tl;
    let t = await ask('o-bT', 'SJTH-202609-011'); ok(has(t, /已结算，待开票/), tl + '：领导问有权看的单，改查单号报状态');
    t = await ask('o-bT', 'SJTH-202609-900'); ok(has(t, /没查到单号/), tl + '：不存在的单号，整句没查到，不拿汇总顶替');
    t = await ask('o-sB', 'SJTH-202609-011'); ok(has(t, /没查到单号/) && !has(t, /已结算/) && !has(t, /甲家客户/), tl + '：别人的单，没查到且不泄露');
  }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
