// -*- coding: utf-8 -*-
// d4922 · 问350 单号查单据状态：getDocStatus 传 docNo，只在本人有权看的单里找；查得到报状态、查不到整句说没查到、越权的单不泄露。
// 反证：D4922_MUT=noscope 撤掉岗位范围限制（越权单变可查）、D4922_MUT=notfound 撤掉「没查到」整句，必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D4922_MUT || '';
const rep = MUT === 'noscope' ? [{ from: '(all || own(me, o)));\n      const pl', to: 'true);\n      const pl' }, { from: "const os = (me.role === 'sales' || me.role === 'boss') ? await ownOrdersOf(env, me) : await env.orders(), pls", to: 'const os = await env.orders(), pls' }] : MUT === 'notfound' ? [{ from: "return { text: '没查到单号 ' + dn + '（只能查你有权看的单）。', table: [] };", to: "return { text: '该单已处理。', table: [] };" }] : [];
const asstPath = path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js');
if (rep.length) { const mm = load('cloudfunctions/ai/assistant.js', { replace: rep }); require.cache[asstPath] = { id: asstPath, filename: asstPath, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
let NO = '', CALLS = 0;
llm._setModel(async p => { CALLS++; const msgs = p.messages || []; const lu = msgs.filter(m => m.role === 'user').slice(-1)[0]; const pre = lu && /【以下是查询结果数据/.test(String(lu.content || '')) ? /"text":"([^"]*)"/.exec(String(lu.content)) : null; if (pre && CALLS === 1) return { text: pre[1], messages: msgs.concat([{ role: 'assistant', content: pre[1] }]), usage: { total_tokens: 1 } };   /* 问350 单号直达：程序预取后只请模型成文一次（问495 d4922：桩要认预取路径，不再硬发工具调用） */ if (CALLS <= 2) { const tc = { id: '1', type: 'function', function: { name: 'getDocStatus', arguments: JSON.stringify({ docNo: NO }) } }; return { text: '', tool_calls: [{ id: '1', name: 'getDocStatus', arguments: tc.function.arguments }], messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [tc] }]), usage: { total_tokens: 1 } }; } return { text: '好', messages: msgs, usage: { total_tokens: 1 } }; });
const ask = async (who, no) => { NO = no; CALLS = 0; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: '查一下 ' + no + ' 这张单' }); const d = (r && r.data) || r || {}; return (d.steps || []).map(s => JSON.stringify(s.result || s.out || '')).join('') + ' ' + JSON.stringify(d); };
(async () => {
  const has = (t, re) => re.test(t);
  let t = await ask('o-bT', 'SJTH-202609-011'); ok(has(t, /已结算，待开票/) && !has(t, /没查到单号/) && !has(t, /没取到数/) && has(t, /SJTH-202609-011/), '领导查有权看的单：报状态且带单号、不报没取到数'); ok(CALLS === 1, '领导查有权看的单：程序直取后模型只成文一次（共 ' + CALLS + ' 次模型调用）');
  t = await ask('o-sA', 'SJTH-202609-011'); ok(has(t, /已结算，待开票/), '业务经理查自己的单：报状态');
  t = await ask('o-sB', 'SJTH-202609-011'); ok(has(t, /没查到单号/) && !has(t, /已结算/) && !has(t, /甲家客户/), '别人的单：整句没查到，不泄露状态和客户');
  t = await ask('o-sA', 'SJTH-202609-088'); ok(has(t, /没查到单号/) && !has(t, /乙家独有/), '业务经理查别人名下的单：没查到，不泄露');
  t = await ask('o-bT', 'SJTH-202609-900'); ok(has(t, /没查到单号/), '不存在的单号：整句没查到，不拿汇总顶替');
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
