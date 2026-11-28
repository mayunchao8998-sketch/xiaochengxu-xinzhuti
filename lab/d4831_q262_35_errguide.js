// -*- coding: utf-8 -*-
// d4831 · 问262-3、问262-5 errguide。
// 262-3：工具抛错时 ① 回答是指引句、不带数字；② 错误写进 ailogs（calls 里有 toolError 记录），记录与云日志都不带任何数字（报错原文里的耗时、金额、单号先脱掉）；
//   ③ errguide 自己出问题（guide 抛错）也不整句失败，回固定句 FALLBACK。
// 262-5：「不是没有数据」只在工具真的报错时说；查到为空（没抛错）一律只说「还没有。」。
// 反证：D4831_MUT=claim 让 guide 不看是否报错一律打包票 → 262-5 变红；D4831_MUT=digits 让留痕带原始报错 → 262-3 变红；③ 去掉 index.js 外层 try/catch（手工删一行）→ 最后一项变红。
// 末行「共 N 项，通过 M，失败 K」。
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const EG = require('../cloudfunctions/ai/errguide.js');
const asst = require('../cloudfunctions/ai/assistant.js');
const MUT = process.env.D4831_MUT || '';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
if (MUT === 'claim') { const g = EG.guide; EG.guide = (t, a) => g(t, a, { error: true }); }
if (MUT === 'digits') EG.logRec = (t, e) => ({ toolError: true, tool: t, why: String(e && e.message) });
const U = (id, name, role) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '公司领导' });
const noDigit = s => !/[0-9０-９]/.test(String(s));
(async () => {
  // 单元
  ok(!/不是没有数据/.test(EG.guide('getSales', {})) && /还没有。$/.test(EG.guide('getSales', {})), '5 单元：没说是报错（查到为空）→「销售还没有。」不打包票：' + EG.guide('getSales', {}));
  ok(!/不是没有数据/.test(EG.guide('getSales', {}, { error: false })) && !/不是没有数据/.test(EG.guide('getSales', {}, {})), '5 单元：error 不是 true 一律不说「不是没有数据」');
  ok(/不是没有数据/.test(EG.guide('getSales', {}, { error: true })), '5 单元：工具真报错才说「不是没有数据」');
  ok(noDigit(EG.guide('getSales', { from: '2026-09-01' }, { error: true })) && noDigit(EG.guide('x', null)), '3 单元：指引句、空句都不带数字');
  ok(EG.guide('getSales', { get from() { throw new Error('boom'); } }, { error: true }) === EG.FALLBACK && noDigit(EG.FALLBACK), '3 单元：guide 内部出错→固定句 FALLBACK（不抛、不带数字）');
  const lr = EG.logRec('getSales', new Error('读库超时 3000ms 单号 RK-20260920 吨数 123.456'));
  ok(lr.toolError === true && lr.tool === 'getSales' && noDigit(JSON.stringify(lr)) && lr.why.length > 0, '3 单元：留痕记录脱净数字且留下原因文字：' + JSON.stringify(lr));
  ok(noDigit(JSON.stringify(EG.logRec('getSales1', null))) && EG.logRec('x', { get message() { throw new Error('b'); } }).toolError === true, '3 单元：报错对象缺失／取 message 抛错也不抛');
  // 端到端
  const origAns = asst.answer;
  const errs = []; const ce = console.error; console.error = function () { errs.push(Array.prototype.join.call(arguments, ' ')); ce.apply(console, arguments); };
  seed(S2 => { S2.users.push(U('ad', '运维', 'admin')); });
  as('o-ad'); fake([{ call: 'getSales', args: {} }, { call: 'getSales', args: {} }, { say: '好的。' }], {});
  asst.answer = async (me, intent) => { if (intent === 'sales') throw new Error('读库超时 3000ms 吨数 123.456 单号 RK-20260920'); return origAns.apply(asst, arguments); };
  let t = (await ai.main({ action: 'assistant', question: '这个月业务整体情况，帮我看看有什么问题' })).data.text;
  console.error = ce;
  ok(/联系运维/.test(t) && /不是没有数据/.test(t) && noDigit(t), '3 端到端：工具抛错→指引句（报错才说「不是没有数据」）且不带数字：' + t.slice(0, 40));
  const logs = (S.ailogs || []).filter(x => x.action === 'assistant');
  const lg = logs[logs.length - 1] || {};
  const te = (lg.calls || []).filter(c => c && c.toolError);
  ok(te.length >= 1 && te.every(c => c.tool === 'getSales' && noDigit(JSON.stringify(c))), '3 端到端：错误写进 ailogs（calls 里有 toolError 记录，共 ' + te.length + ' 条），记录无数字');
  const mine = errs.filter(x => /工具出错/.test(x));
  ok(mine.length >= 1 && mine.every(noDigit), '3 端到端：云日志里没有数字（' + mine.length + ' 行）：' + (mine[0] || '').slice(0, 60));
  // 查到为空（不抛错）：回答里不出现「不是没有数据」
  asst.answer = origAns;
  as('o-ad'); fake([{ call: 'getSales', args: { party: '不存在的客户甲乙丙' } }, { say: '没有查到。' }], {});
  t = (await ai.main({ action: 'assistant', question: '不存在的客户甲乙丙本月卖了多少' })).data.text;
  ok(!/不是没有数据/.test(t), '5 端到端：工具没报错、结果为空→回答里没有「不是没有数据」：' + t.slice(0, 50));
  // ③ guide 坏了也不整句失败
  const og = EG.guide; EG.guide = () => { throw new Error('指引模块坏了'); };
  as('o-ad'); fake([{ call: 'getSales', args: {} }, { call: 'getSales', args: {} }, { say: '好的。' }], {});
  asst.answer = async (me, intent) => { if (intent === 'sales') throw new Error('读库超时'); return origAns.apply(asst, arguments); };
  let r3 = await ai.main({ action: 'assistant', question: '这个月业务整体情况，帮我看看有什么问题' });
  EG.guide = og; asst.answer = origAns;
  ok(r3 && r3.ok !== false && /联系运维/.test(String((r3.data || {}).text)) && noDigit((r3.data || {}).text), '3 端到端：指引模块自己出错→回固定句、不整句失败：' + String((r3.data || {}).text).slice(0, 40));
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
