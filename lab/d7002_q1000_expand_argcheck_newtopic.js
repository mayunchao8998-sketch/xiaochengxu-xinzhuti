// -*- coding: utf-8 -*-
// d7002 · 问1000-6／7：
//  6 已撤（11-12）：恢复未展开不执行原闸
//  7 前端点了「新话题」（带 newTopic）——服务端不取存档回填旧上文；没点的、同一会话的续问照旧回填。
// REVERT=1：内存里撤掉两处修复，对应断言必须红。
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.AI_HIST_KEY = process.env.AI_HIST_KEY || 'drill-only-d7002';   // 演练用占位串，不是密钥
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const llm = require(path.join(AI, 'llm.js'));
const R = !!process.env.REVERT;
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ FAIL ') + m); if (!c) bad++; };
let FIRST = null, TOOLMSGS = [], PROMPTS = [], N = 0;
llm._setModel(async p => {
  const msgs = p.messages || [], tm = msgs.filter(m => m.role === 'tool');
  N++; PROMPTS.push(JSON.stringify(p));
  TOOLMSGS = tm.map(m => String(m.content || ''));
  let msg;
  if (FIRST && (p.tools || []).length && !tm.length) msg = { role: 'assistant', content: '', tool_calls: [tc('c0', FIRST.name, FIRST.args)] };
  else if (FIRST && (p.tools || []).length && tm.length === 1 && /参数不符合/.test(TOOLMSGS[0])) msg = { role: 'assistant', content: '', tool_calls: [tc('c1', FIRST.name, FIRST.fixed || {})] };
  else msg = { role: 'assistant', content: '已按数据回答。' };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const DBG = process.env.DBG ? [{ from: 'const raw0 = ', to: "console.log('[DBG] sid', e.sid, 'newTopic', e.newTopic, 'hist', JSON.stringify(e.history).slice(0,80)); const raw0 = " }, { from: 'if (h2.length) { e.history = h2;', to: "console.log('[DBG] h2', h2.length, typeof xs, xs && xs.turns && xs.turns.length); if (h2.length) { e.history = h2;" }] : [];
const rep = DBG.concat(R ? [{ from: "if (e.newTopic === true || e.newTopic === 1 || e.newTopic === '1') {", to: "if (false) {" }, { from: "!ctx.sidGone && !ctx.newTopic)", to: "!ctx.sidGone)" }] : []);
const ai0 = load('cloudfunctions/ai/index.js', rep.length ? { replace: rep } : undefined);
const call = async (e, first) => { FIRST = first || null; TOOLMSGS = []; PROMPTS = []; N = 0; as('o-bT'); if (!e.keep) seed(S); delete e.keep; return (await ai0.main(Object.assign({ action: 'assistant' }, e))) || {}; };
(async () => {
  console.log('\n【d7002】问1000-6／7' + (R ? '（REVERT）' : ''));
  // 6 已撤（11-12 审查裁定）：恢复「没展开说明的工具不执行」原闸，不再有补展开后执行的路径，参数形状核对随之无对象
  // 7：先造一段存档（同一 sid），再分别带／不带 newTopic、空上文发问
  const sid = 'sidTopic0001', BADH = [{ role: 'user', content: '页面带来的旧句，没有签名' }];   // 上文验不过 → 走存档回填
  await call({ question: '螺纹钢Φ12还剩多少', sid, history: [] }, null);
  await new Promise(x => setTimeout(x, 50));
  await call({ question: '那Φ14呢', sid, history: BADH, keep: 1 }, null);
  const withOld = PROMPTS.join('\n').indexOf('螺纹钢Φ12还剩多少') >= 0;
  await call({ question: '那Φ16呢', sid, history: BADH, newTopic: true, keep: 1 }, null);
  const withNew = PROMPTS.join('\n').indexOf('螺纹钢Φ12还剩多少') >= 0;
  ok(withOld === true, '7a 同一会话、页面没带上文：服务端取存档回填，模型看得到上一问（对照组）');
  ok(withNew === false, '7b 点了新话题（newTopic）：不回填，模型看不到旧问');
  console.log('d7002：' + (bad ? '有红 ' + bad : '全绿')); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('  ❌ FAIL 脚本中途抛错：' + String(e && e.message || e)); process.exit(1); });
