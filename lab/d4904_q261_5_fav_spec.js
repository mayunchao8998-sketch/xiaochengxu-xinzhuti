// -*- coding: utf-8 -*-
// d4904 · 问261-5：常看规格——问句没点规格、本来要反问时，用本人记忆里的常看规格代替反问；合计／总量问法不收窄；无记忆照常反问；换人不串。
// 问197 纠偏 2（11-01）：「按常看的 X 算：」不再由程序加在答案前，改由工具结果末尾一行「【口径】回答第一句要写明：…」交给模型；
//   回答里没有这整句 → 递回混元重写一次（用户消息带「上一版回答违反了」）；重写后还没有 → 出 revise.FAIL_LINE。
//   断言 2／2b／2c：第一次没写重写时写＝最终首句有口径、模型调用 3 次（问587：重写带数不再取数，原 4 次）；两次都没写＝失败一行；第一次就写＝不重写（2 次）；工具结果带【口径】行。
// 反证：D4904_MUT=<k> 撤掉对应修复必须有断言变红（k：no_narrow／agg／leak／stale／nolead 撤工具结果口径行／norevise 撤递回重写／nocheck 撤口径检查）。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4904_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rep = (p, pairs) => { const mm = load('cloudfunctions/ai/' + p, { replace: pairs.map(a => ({ from: a[0], to: a[1] })) }); const f = path.join(AI, p); require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; };
if (MUT === 'no_narrow') rep('askfirst.js', [['if (cand.length >= 2 && ctx.fav && !AGG_RE.test(q)) {', 'if (false) {']]);
if (MUT === 'agg') rep('askfirst.js', [['!AGG_RE.test(q)', 'true']]);
if (MUT === 'leak') rep('memory.js', [["where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'desc').limit(MAX_KEEP).get();\n    const lu = require('./data.js').ledgerUnit(me);\n    return favSpecOf", "where({ kind: 'mem' }).orderBy('createdAt', 'desc').limit(MAX_KEEP).get();\n    const lu = require('./data.js').ledgerUnit(me);\n    return favSpecOf"]]);
if (MUT === 'stale') rep('memory.js', [["return m[0].replace", "return 'Φ99×9999'.replace"]]);
const IDXR = {
  nolead: [["return L.length ? v + '\\n【口径】", "return false ? v + '\\n【口径】"]],
  norevise: [["if (ctx.deadline - Date.now() >= 3000) {\n        try {\n          const res7", "if (false) {\n        try {\n          const res7"]],
  nocheck: [["ctx && ctx.favLead ? ctx.favLead : ''", "''"]]
}[MUT];
const ai = load('cloudfunctions/ai/index.js', IDXR ? { replace: IDXR.map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
let SEEN = [];
// 桩模型：问批次明细的先调 getInboundBatches；拿到工具结果后按 MODE 决定首句写不写口径（口径原文取自工具结果的【口径】行，不凭空写）
//   never＝从不写；first＝第一次就写；second＝只有用户消息带「上一版回答违反了」（递回重写）才写
let MODE = 'never';
const leadOf = p => { for (const m of p.messages) if (m.role === 'tool' || (m.role === 'user' && /系统已按当前身份查好/.test(String(m.content || '')))) { const x = String(m.content || '').match(/【口径】回答第一句要写明：([^\n]*)/); if (x) return x[1]; } return ''; };   // 问587：重写一次的数在用户消息的「已查好」块里
const userHas = (p, k) => p.messages.some(m => m.role === 'user' && String(m.content || '').indexOf(k) >= 0);
llm._setModel(async p => {
  SEEN.push(p);
  const us = p.messages.filter(m => m.role === 'user'), uq = String((us[us.length - 1] || {}).content || '');
  let msg;
  if (/批次/.test(uq) && !p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN.length, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] };
  else { const lead = leadOf(p), w = (MODE === 'first' || (MODE === 'second' && userHas(p, '上一版回答违反了'))) && lead; msg = { role: 'assistant', content: (w ? lead + '\n' : '') + '好的。' }; }
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const lastUser0 = () => { const p = SEEN[0]; if (!p) return ''; const us = p.messages.filter(m => m.role === 'user'); return String(us[us.length - 1].content || ''); };
const ask = async (who, q, mode) => { SEEN = []; MODE = mode || 'never'; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
const reset = () => { seed(S); S.ai_memory = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; }); };   // 2026-10-10 F3 闸：分公司业务经理问入库批次回「无权限」；本演练测的是常看规格口径，用能看批次的业务经理（贸易分公司＝公司领导单位）
const MEM = require(path.join(AI, 'memory.js'));
(async () => {
  // 1 抽取：只认「常看／常用／常查／常问」那句，取最新
  ok(MEM.favSpecOf([{ text: '我常看 Φ18' }]) === 'Φ18', '1 抽「我常看 Φ18」→ Φ18');
  ok(MEM.favSpecOf([{ text: '我常问 Φ18×9000，下次直接给我' }]) === 'Φ18×9000', '1 抽「常问 Φ18×9000」');
  ok(MEM.favSpecOf([{ text: '客户多是电商渠道' }, { text: '周五别推提醒 Φ25' }]) === '', '1 没说常看的不抽');
  ok(MEM.favSpecOf([{ text: '我常看 Φ20' }, { text: '我常看 Φ25' }]) === 'Φ20', '1 多条取最新（列表按新到旧）');
  // 2 收窄生效：全名规格
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  let d = await ask('o-sA', '螺纹钢的批次明细', 'second');
  const LEAD = '按常看的 Φ18×9000 算：', RV = require(path.join(AI, 'revise.js'));
  ok(d.intent !== 'pickask' && String(d.text).indexOf(LEAD) === 0, '2 收窄生效：不反问，模型重写后首句「' + LEAD + '」（intent ' + d.intent + '；text ' + String(d.text).slice(0, 40) + '）');
  ok(/Φ18×9000/.test(lastUser0()) || /Φ18×9000/.test(JSON.stringify((SEEN[0] || {}).messages || [])), '2 进模型的问句带上了规格');
  ok(SEEN.some(p => p.messages.some(m => m.role === 'tool' && String(m.content).indexOf('【口径】回答第一句要写明：' + LEAD) >= 0)), '2 工具结果末尾带【口径】行，内容就是「' + LEAD + '」');
  ok(SEEN.length === 3 && !(SEEN[SEEN.length - 1].tools || []).length && userHas(SEEN[SEEN.length - 1], '系统已按当前身份查好') && userHas(SEEN[SEEN.length - 1], '上一版回答违反了') && userHas(SEEN[SEEN.length - 1], '第一句要写明口径：「' + LEAD + '」'), '2 第一次没写口径→递回重写一次：模型共调用 3 次（重写带已取到的数、不带工具），重写那次带违反的原则（实际 ' + SEEN.length + ' 次）');
  // 2b 两次都不写：问666 出程序骨架答（原为失败一行）
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  d = await ask('o-sA', '螺纹钢的批次明细', 'never');
  ok(String(d.text) !== RV.FAIL_LINE && !d.revFail && SEEN.length === 3 && String(d.text).indexOf('最近 1 批 Φ18×9000：合计 200.000 吨') >= 0 && String(d.text).indexOf('好的') < 0 && String(d.text).indexOf('口径：' + LEAD) >= 0 && d.verified === false, '2b 两次都没写口径→问666 出程序骨架答（工具成品句＋数据行），不是失败一行、不标 revFail，模型残句不进正文，也不由程序代写口径句，只重写一次（调用 ' + SEEN.length + ' 次；text ' + String(d.text).slice(0, 30) + '）');
  // 2c 第一次就写：不重写
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  d = await ask('o-sA', '螺纹钢的批次明细', 'first');
  ok(String(d.text).indexOf(LEAD) === 0 && SEEN.length === 2, '2c 第一次就写口径→不触发重写（模型只调用 2 次；实际 ' + SEEN.length + '）');
  // 3 合计问法不收窄
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  d = await ask('o-sA', '螺纹钢批次明细一共多少');
  ok(d.intent === 'pickask' && !/按常看的/.test(String(d.text)), '3 问「一共」不收窄：照常反问');
  // 4 无记忆照常反问
  reset();
  d = await ask('o-sA', '螺纹钢的批次明细');
  ok(d.intent === 'pickask', '4 无记忆：照常反问');
  // 5 换人不串
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  d = await ask('o-sB', '螺纹钢的批次明细');
  ok(d.intent === 'pickask' && !/按常看的/.test(String(d.text)), '5 换人不串：B 没记忆照常反问');
  // 6 记忆清空后不收窄
  S.ai_memory = [];
  d = await ask('o-sA', '螺纹钢的批次明细');
  ok(d.intent === 'pickask', '6 记忆被清空后不收窄');
  // 7 无痕不用记忆
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  SEEN = []; as('o-sA'); const r = await ai.main({ action: 'assistant', question: '螺纹钢的批次明细', incognito: true }); d = (r && r.data) || r || {};
  ok(d.intent === 'pickask', '7 无痕提问不用记忆：照常反问');
  // 8 问句已点直径：常看规格不在该直径内就不收窄
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  d = await ask('o-sA', 'Φ20螺纹钢的批次明细');
  ok(d.intent === 'pickask', '8 问句点了 Φ20、常看是 Φ18：不收窄，照常反问');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
