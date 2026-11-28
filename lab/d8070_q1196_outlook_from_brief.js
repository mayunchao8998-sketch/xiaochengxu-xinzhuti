// -*- coding: utf-8 -*-
// d8070 · 问1196-02：走势问句的「后市看法」改读当天 market_briefs 稿，运行时不调混元（不调 llm.chat）。
//   1 有当天稿：答案＝程序走势结论＋稿里点名该规格／品种的后市句（原样），模型 0 次
//   2 稿里没点名该规格：取总述（conclusion）第一句
//   3 没有当天稿／只有昨天的稿／读稿抛错：只给程序走势结论，模型 0 次，不报错
//   4 单元：pick 只认当天、不改写句子；句子里的数原样
// 反证 D8070_MUT=llm（把混元调用加回）→ 1～3 红；D8070_MUT=anyday（不核当天）→ 3 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUT = process.env.D8070_MUT || '';
if (MUT) {
  const T = { llm: ['index.js', "if (tp.outlook) {\n", "if (tp.outlook) {\n          try { const ol = await llm.chat({ system: TQ.OUTLOOK_SYSTEM, user: q0, maxTokens: 400 }); txt += '\\n\\n' + ol.text; } catch (eL) {}\n"], anyday: ['briefoutlook.js', "doc.day !== today", "false"] }[MUT];
  if (!T) { console.log('未知撤修'); process.exit(3); }
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (String(f) !== path.join(AI, T[0]) || typeof t !== 'string') return t; if (t.indexOf(T[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); } hit = true; return t.replace(T[1], T[2]); };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + T[0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const H = require('./aieval/harness.js');
const BO = require(path.join(AI, 'briefoutlook.js'));
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), YEST = new Date(Date.now() + 8 * 3600000 - 86400000).toISOString().slice(0, 10);
let ML = 0, LLMCHAT = 0;
const model = async p => { ML++; return say(p.messages, '好的。'); };
const origChat = H.llm.chat; H.llm.chat = async function () { LLMCHAT++; return origChat.apply(this, arguments); };
const BODY = '## 螺纹钢\n螺纹钢后市预计震荡偏强，要盯下周的需求。\n## 盘螺\n盘螺库存偏高，后市可能承压。';
const brief = day => ({ _id: day, day, title: '今日行情', body: BODY, conclusion: { text: '整体后市以震荡为主，关注需求变化。其余略。', refs: [] }, view: { dir: '震荡', range: '区间' }, claims: [] });
let BR = [], THROW = null;
const run = async (id, q) => { ML = 0; LLMCHAT = 0; const r = await H.runOnce({ id, who: 'o-bT', q, history: [], seed: [], setup: S => { S.market_briefs = BR; if (THROW) S.__throwOn = { market_briefs: THROW }; } }, model); H.S.__throwOn = null; return { r, text: String((r && (r.text || r.answer || r.reply)) || JSON.stringify(r || '')), ml: ML, lc: LLMCHAT }; };
(async () => {
  const Q = '本周Φ18×9000后市怎么样';
  BR = [brief(TODAY)];
  const a = await run('d8070a', Q);
  ok(a.text.indexOf('螺纹钢后市预计震荡偏强，要盯下周的需求。') >= 0 && a.lc === 0, '1 有当天稿：答案带稿里点名螺纹钢的后市句，llm.chat 0 次（' + a.text.slice(0, 60) + '，调用 ' + a.lc + '）');
  BR = [Object.assign(brief(TODAY), { body: '## 盘螺\n盘螺库存偏高，后市可能承压。' })];
  const b = await run('d8070b', Q);
  ok(b.text.indexOf('整体后市以震荡为主，关注需求变化。') >= 0 && b.text.indexOf('盘螺库存偏高') < 0 && b.lc === 0, '2 稿里没点名该品种：取总述第一句，不取别的品种的句子');
  BR = [];
  const c = await run('d8070c', Q);
  ok(c.text.indexOf('后市预计') < 0 && c.text.indexOf('整体后市') < 0 && c.lc === 0 && c.text.length > 10, '3a 没稿：只给走势结论，llm.chat 0 次');
  BR = [brief(YEST)];
  const d = await run('d8070d', Q);
  ok(d.text.indexOf('后市预计') < 0 && d.text.indexOf('整体后市') < 0 && d.lc === 0, '3b 只有昨天的稿：不取');
  BR = [brief(TODAY)]; THROW = '读稿超时';
  const e = await run('d8070e', Q); THROW = null;
  ok(e.text.indexOf('后市预计') < 0 && e.lc === 0 && e.text.length > 10, '3c 读稿抛错：只给走势结论，不报错');
  const doc = brief('2026-11-21');
  ok(BO.pick(doc, 'Φ18×9000', '2026-11-22') === null && BO.pick(null, 'Φ18×9000', '2026-11-21') === null, '4a pick 只认当天、空稿返回 null');
  const p = BO.pick(Object.assign(brief('2026-11-21'), { body: '## 螺纹钢\n螺纹钢后市预计在 3,850 元附近震荡。' }), 'Φ18×9000', '2026-11-21');
  ok(p && p.from === 'body' && p.text === '螺纹钢后市预计在 3,850 元附近震荡。', '4b 句子原样（含稿内的数）不改写');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
