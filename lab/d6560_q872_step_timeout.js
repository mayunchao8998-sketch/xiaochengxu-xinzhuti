// -*- coding: utf-8 -*-
// d6560 · 问872 治慢：按步分级超时（选工具步 12 秒、成文步 15 秒；演练里缩成 0.3／0.6 秒，机制相同）。线上 11-11 hy4 成文步 15～23 秒、挂住的整份等满 40 秒总预算。
//   1 成文步挂住（已取到数）：窗口到点就走数据兜底，用已取数作答；模型只调 2 次（不补发、不重试）；耗时远小于总预算
//   2 选工具步首发挂住：窗口到点补发一次，补发正常回来后照常成文，模型 3 次，回答是模型成文的话
//   3 正常快速返回不被误切：两步各 0.1 秒，回答是模型的话，模型 2 次
//   4 选工具步两份都挂住：补发一次后不再等（模型 2 次），不等满总预算
//   5 常量：窗口 12／15 秒，都不超过 SDK 单次超时 38 秒；重写门槛 REVISE_MIN_MS ＝ 成文窗口
//   6 成文步提前兜底：已取到数、总预算剩不到 MIN_CALL_MS，不开成文调用，直接按步超时抛（模型只调 1 次）；预算够时照常成文（模型 2 次）
// 反证 D6560_MUT=a：撤掉分级窗口（窗口放到 1e9）→ 1／4 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const fs = require('fs');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D6560_MUT || '';
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const SEL = 300, WR = 600;
const setWin = () => (MUT === 'a' ? llm._setStepMs(1e9, 1e9) : llm._setStepMs(SEL, WR));
llm._setBudgetMs(10000);
let SEEN = 0, MODE = '';
const toolMsg = p => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] });
llm._setModel(async p => {
  SEEN++;
  const hasTool = p.messages.some(m => m.role === 'tool');
  const uq = String(p.messages.filter(m => m.role === 'user').pop().content || '');
  if (/记住我常问/.test(uq)) return { text: '好的。', messages: (p.messages || []).concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 1 } };
  const sel = !hasTool;
  if (MODE === 'writeHang' && !sel) await new Promise(() => {});
  if (MODE === 'firstHang' && sel && SEEN === 1) await new Promise(() => {});
  if (MODE === 'selHang' && sel) await new Promise(() => {});
  if (MODE === 'fast') await new Promise(r => setTimeout(r, 100));
  const msg = sel ? toolMsg(p) : { role: 'assistant', content: '批次明细已按库存列出。' };
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async mode => {
  MODE = mode; SEEN = 0; S.ailogs = [];
  const t0 = Date.now();
  const r = await ai.main({ action: 'assistant', question: '螺纹钢的批次明细' }); const d = (r && r.data) || r || {};
  return { ms: Date.now() - t0, n: SEEN, text: String(d.text || ''), calls: (S.ailogs || []).reduce((a, l) => a.concat(l.calls || []), []) };
};
(async () => {
  seed(S); S.ai_memory = []; S.ailogs = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; });
  as('o-sA'); MODE = ''; await ai.main({ action: 'assistant', question: '记住我常问 Φ18×9000' });
  setWin();
  let x = await ask('writeHang');
  ok(x.n === 2 && x.ms < 4000 && x.text.length > 0 && !/连不上/.test(x.text) && /\d/.test(x.text), '1 成文步挂住：窗口到点走数据兜底并用已取数作答（模型 ' + x.n + ' 次，' + x.ms + 'ms，' + x.text.slice(0, 30).replace(/\n/g, '/') + '）');
  ok(x.calls.some(c => c.model === 'data-fallback') && x.calls.some(c => c.stepTimeout === true && Array.isArray(c.segs) && c.segs.some(g => g.k === '工具')), '1b 留痕里有 data-fallback 和 stepTimeout 标记，且错误那条带分段耗时');
  x = await ask('firstHang');
  ok(x.n === 3 && x.ms < 4000 && /批次明细已按库存列出/.test(x.text), '2 选工具步首发挂住：到点补发一次，补发正常后成文（模型 ' + x.n + ' 次，' + x.ms + 'ms）');
  x = await ask('fast');
  ok(x.n === 2 && /批次明细已按库存列出/.test(x.text) && !x.calls.some(c => c.stepTimeout), '3 正常快速返回不被误切（模型 ' + x.n + ' 次，' + x.ms + 'ms）');
  x = await ask('selHang');
  ok(x.n === 2 && x.ms < 4000, '4 选工具步两份都挂住：补发一次后不再等，不等满总预算（模型 ' + x.n + ' 次，' + x.ms + 'ms）');
  const src = fs.readFileSync(path.join(AI, 'llm.js'), 'utf8'), idx = fs.readFileSync(path.join(AI, 'index.js'), 'utf8');
  const sdk = Number((/timeout:\s*(\d+)\s*\}\)/.exec(idx) || [])[1]);
  ok(llm.STEP_SELECT_MS === 20000 && llm.STEP_WRITE_MS === 15000 && sdk >= llm.STEP_WRITE_MS && llm.REVISE_MIN_MS === llm.STEP_WRITE_MS && /HEDGE_MAX\)/.test(src), '5 常量：窗口 20／15 秒（问881 选工具 12→20） ≤ SDK ' + sdk + 'ms，重写门槛＝成文窗口，对冲接线仍在');
  // 6 成文步提前兜底：直接走 llm.chatTools，窗口复原为线上值，只缩总预算
  llm._setStepMs(20000, 15000);
  const tc = { id: 't1', type: 'function', function: { name: 'getX', arguments: '{}' } };
  const run6 = async budget => {
    let n = 0; llm._setBudgetMs(budget);
    llm._setModel(async p => { n++; const m = p.messages.some(q => q.role === 'tool') ? { role: 'assistant', content: '好。' } : { role: 'assistant', content: '', tool_calls: [tc] }; return { text: m.content, messages: p.messages.concat([m]), usage: { total_tokens: 1 } }; });
    let err = null, res = null;
    try { res = await llm.chatTools({ system: 's', user: 'q', tools: [{ name: 'getX', description: 'x', parameters: { type: 'object', properties: {} } }], runTool: async () => ({ ok: true, rows: [1] }), maxSteps: 4 }); } catch (e) { err = e; }
    return { n, err, res };
  };
  let y = await run6(4000);
  ok(y.n === 1 && y.err && y.err.code === 'LLM_BUDGET' && y.err.stepTimeout === true, '6a 预算剩不到 5 秒：选工具取数后不开成文调用，按步超时抛（模型 ' + y.n + ' 次）');
  y = await run6(10000);
  ok(y.n === 2 && y.res && /好/.test(y.res.text), '6b 预算够：照常成文（模型 ' + y.n + ' 次）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
