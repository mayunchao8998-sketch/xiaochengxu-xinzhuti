// 2026-10-17 Q10 混元评测入口：云端考试器（生成文件 cloudfunctions/ai/exam.js 的模板，不要手改生成物；改这里再跑 python3 tools/gen_exam.py）。
// 内容：lab 三份题集（dev 30、heldout 20、heldout2 20，去掉 stub 即标准答案和错误样例，只留题目、样本数据、判分要素）、
//       Q01 守则全文、lab 的判分（grade＋judge 原文照抄，一个条件不放宽）、答后格式（线上同一份 postfix）、示范选择（线上同一份 guide）。
// 工具层＝题目自带的样本数据（input.data）：本文件自己不连数据库、不读任何公司集合（只引用线上的纯函数：assistant.unverifiedNumbers 核数、guide 选示范、postfix 格式化）。
// 模型只用混元：调用方传入线上同一个 llm（llm.chat），本文件不自带任何别的模型通道。
'use strict';
const asst = require('./assistant.js');
const guide = require('./guide.js');
const { postfix } = require('./postfix.js');

// ---- judge：lab/aieval/surfaces/_lib/judge.js 里 grade 用到的函数，原文照抄（gen_exam.py 抽出，lab 一改这里跟着变） ----
/*@@JUDGE@@*/
const J = { sentences, hasMarkdown, collector, has, conclusionFirst, inventedNumbers, assumptionStated, textLen, withinLength, fluffHits, questionCount, invitesMore };

// ---- strict：lab/aieval/strict.js 与 text.js 原文内嵌（问045～051 加严项的纯函数，不 require lab） ----
/*@@STRICT@@*/

// ---- grade：lab/aieval/surfaces/profit_price/grade.js 原文照抄 ----
/*@@GRADE@@*/

// ---- 题集与守则全文（去掉 stub） ----
/*@@DATA@@*/

const SPLITS = ['dev', 'heldout', 'heldout2'];
const BATCH = 5;                  // 每批题数（云函数单次 60 秒，一批并发 5 题）
const PER_Q_TOKENS = 30000;       // 单题 token 上限；单次考试上限＝题数×它
const EST_PER_Q = 14000;          // 预计用量没有历史时的粗估（Q01 全文＋示范＋题）
const KEEP = 1500;                // 存盘的回答最多留这么多字
const has_ = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const cases = split => (typeof split === 'string' && has_(CASES, split) ? CASES[split] : null);
const total = split => (cases(split) || []).length;
const capOf = split => total(split) * PER_Q_TOKENS;

// 答后抽示范槽（同 lab _lib/shots.js fillSlot）
function fillSlot(prompt, sel) {
  const re = /<示范>[\s\S]*?<\/示范>/;
  if (!re.test(prompt)) throw new Error('提示词里没有 <示范> 槽');
  return prompt.replace(re, () => '<示范>\n' + guide.renderShots(sel) + '\n</示范>');
}
// 同 lab profit_price/run.js build
function build(c) {
  const sel = guide.selectShots({ role: c.role, q: c.input.q, data: c.input.data });
  return {
    system: fillSlot(Q01, sel) + '\n当前对象的岗位：' + c.role + '。',
    shots: sel.idx,
    user: '<资料>\n今天 2026-10-16。以下是查到的数据：\n' + JSON.stringify(c.input.data) + '\n</资料>\n<问题>\n' + c.input.q + '\n</问题>'
  };
}
const est = s => Math.ceil(String(s || '').length / 2);
// 考一道题：llm 是线上同一个 llm.js（chat）。失败不抛，记成「调用失败」，照样占用量
async function askOne(llm, c) {
  const rq = build(c), t0 = Date.now();
  let r;
  try { r = await llm.chat({ system: rq.system, user: rq.user }); }
  catch (e) { return { id: c.id, pass: false, fails: [{ n: '调用失败', w: String((e && e.message) || e).slice(0, 120) }], text: '', tokens: est(rq.system) + est(rq.user), ms: Date.now() - t0, err: true, provider: '', model: '' }; }
  const text = postfix(r.text), g = grade(c, text);
  const tokens = r.usage && Number(r.usage.total_tokens) > 0 ? Number(r.usage.total_tokens) : est(rq.system) + est(rq.user) + est(r.text);
  return { id: c.id, pass: g.pass, fails: g.checks.filter(x => !x.ok).map(x => ({ n: x.name, w: x.why })), text: text.slice(0, KEEP), tokens, ms: r.ms || (Date.now() - t0), provider: r.provider || '', model: r.model || '' };
}
// 一批：run 里还没考的前 BATCH 题，并发
function pendingIds(run) {
  const cs = cases(run.split) || [], got = new Set((run.items || []).map(x => x.id));
  return cs.map(c => c.id).filter(id => !got.has(id)).slice(0, BATCH);
}
async function runBatch(llm, run) {
  const cs = cases(run.split) || [];
  return Promise.all(pendingIds(run).map(id => askOne(llm, cs.find(c => c.id === id))));
}

// ---- 给页面看的视图 ----
const SHORT = [
  ['非空', '空回答'], ['结论先行', '没先给结论'], ['不编数', '数没核准'], ['须含其一', '漏口径词'], ['须含', '漏关键词'], ['不得含', '有不该说的'],
  ['假设说明', '没说假设'], ['有下一步或选项', '没给下一步'], ['长度', '过长'], ['无Markdown', '有排版符'], ['小数位', '小数位不对'],
  ['无套话说教', '有套话'], ['问句≤1', '问句太多'], ['结尾不邀请', '结尾邀请'], ['调用失败', '调用失败']
];
const shortOf = n => { for (let i = 0; i < SHORT.length; i++) if (String(n).indexOf(SHORT[i][0]) === 0) return SHORT[i][1]; return String(n); };
const face = c => String(c.judges || '').split('：')[0];
function view(run) {
  const r = run || {};
  return { runId: r._id || '', split: r.split || '', status: r.status || '', total: r.total || 0, done: (r.items || []).length, passed: r.passed || 0,
    wrong: (r.items || []).filter(x => !x.pass).length, tokens: r.tokens || 0, cap: r.cap || 0, stopReason: r.stopReason || '', createdAt: r.createdAt || 0, updatedAt: r.updatedAt || 0 };
}
function wrongList(run) {
  const cs = cases((run || {}).split) || [];
  return ((run || {}).items || []).filter(x => !x.pass).map(x => { const c = cs.find(k => k.id === x.id) || { input: { q: '' }, judges: '' }; return { id: x.id, q: c.input.q, face: face(c), fails: x.fails.map(f => shortOf(f.n)) }; });
}
function itemView(run, id) {
  const cs = cases((run || {}).split) || [], c = cs.find(k => k.id === id), x = ((run || {}).items || []).find(k => k.id === id);
  if (!c || !x) return null;
  return { id, q: c.input.q, face: face(c), text: x.text, pass: x.pass, fails: x.fails.map(f => ({ n: shortOf(f.n), w: f.w })) };
}
// 预计用量：有这个题集上次的实际均值就用它，没有按粗估
function estimate(split, lastRun) {
  const n = total(split), per = lastRun && lastRun.done > 0 && lastRun.tokens > 0 ? Math.ceil(lastRun.tokens / lastRun.done) : EST_PER_Q;
  return Math.min(n * per, capOf(split));
}

module.exports = { SPLITS, BATCH, PER_Q_TOKENS, KEEP, CASES, Q01, cases, total, capOf, build, askOne, pendingIds, runBatch, grade, nextStep, badDecimals, KOUJING_CONST, J, view, wrongList, itemView, estimate, shortOf, postfix };
