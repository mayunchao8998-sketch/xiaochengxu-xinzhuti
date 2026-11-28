// 问151-34 评测硬约束（设计报告第八节；问151-18 复现要求固定随机种子、并发不超过 5）：
//   ① 对话最多 40 条消息：超出时截掉最前面（system 消息保留），并计数；截完若开头是孤立的工具结果／助手调用，继续往后截到第一条用户消息
//   ② 并发 5 路：同时在途的评测请求超过 5 路直接报错；pool() 的并发参数超过 5 报错
//   ③ 输出默认上限 4096：没给 max_tokens 时按 4096，给大了压回 4096 并计数
//   ④ 评测请求固定随机种子：每个请求都盖上 LIMITS.seed（不给调用方改）
// 只收紧：要放宽只能改这里的常量，d4620 会把常量改松后判红。
'use strict';
const LIMITS = Object.freeze({ maxMessages: 40, concurrency: 5, maxOutputTokens: 4096, seed: 151034 });
const STATS = { requests: 0, truncated: 0, droppedMsgs: 0, tokClamped: 0, seeded: 0, inflight: 0, peak: 0 };
const resetStats = () => { Object.keys(STATS).forEach(k => { STATS[k] = 0; }); };

// 截掉最前面：system 全留，其余只留最后 max 条；开头孤立的 tool／assistant 再往后截到 user
function clampMessages(messages, max) {
  const lim = max === undefined ? LIMITS.maxMessages : max;
  const all = Array.isArray(messages) ? messages : [];
  const sys = all.filter(m => m && m.role === 'system'), rest = all.filter(m => !(m && m.role === 'system'));
  if (rest.length <= lim) return { messages: all, dropped: 0 };
  let keep = rest.slice(rest.length - lim);
  const firstUser = keep.findIndex(m => m && m.role === 'user');
  if (firstUser > 0) keep = keep.slice(firstUser);
  const dropped = rest.length - keep.length;
  return { messages: sys.concat(keep), dropped };
}
const outTokens = v => {
  const n = Number(v);
  if (!(n > 0)) return LIMITS.maxOutputTokens;
  if (n > LIMITS.maxOutputTokens) { STATS.tokClamped++; return LIMITS.maxOutputTokens; }
  return n;
};
const assertConcurrency = n => {
  if (!(Number(n) >= 1) || Number(n) > LIMITS.concurrency) throw new Error('评测并发 ' + n + ' 路，超过硬约束 ' + LIMITS.concurrency + ' 路（问151-34）');
  return Number(n);
};
// 包一层模型函数：截消息、压输出上限、盖种子、数在途并发
function limited(inner) {
  return async p => {
    STATS.requests++;
    const c = clampMessages(p && p.messages);
    if (c.dropped) { STATS.truncated++; STATS.droppedMsgs += c.dropped; }
    const q = Object.assign({}, p, { messages: c.messages, max_tokens: outTokens(p && p.max_tokens), seed: LIMITS.seed });
    STATS.seeded++;
    STATS.inflight++; STATS.peak = Math.max(STATS.peak, STATS.inflight);
    try {
      if (STATS.inflight > LIMITS.concurrency) throw new Error('评测在途请求 ' + STATS.inflight + ' 路，超过硬约束 ' + LIMITS.concurrency + ' 路（问151-34）');
      return await inner(q);
    } finally { STATS.inflight--; }
  };
}
// 并发池：n 超过 5 报错；返回按输入顺序的结果
async function pool(items, worker, n) {
  const w = assertConcurrency(n === undefined ? LIMITS.concurrency : n);
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(w, items.length) }, async () => {
    while (i < items.length) { const k = i++; STATS.inflight++; STATS.peak = Math.max(STATS.peak, STATS.inflight); try { out[k] = await worker(items[k], k); } finally { STATS.inflight--; } }
  }));
  return out;
}
const report = () => Object.assign({ limits: { maxMessages: LIMITS.maxMessages, concurrency: LIMITS.concurrency, maxOutputTokens: LIMITS.maxOutputTokens, seed: LIMITS.seed } }, STATS);
const line = () => '评测硬约束（问151-34）：消息≤' + LIMITS.maxMessages + '、并发≤' + LIMITS.concurrency + '（峰值 ' + STATS.peak + '）、输出≤' + LIMITS.maxOutputTokens + '、种子 ' + LIMITS.seed + '；截断 ' + STATS.truncated + ' 次（丢 ' + STATS.droppedMsgs + ' 条）、压输出 ' + STATS.tokClamped + ' 次';
module.exports = { LIMITS, STATS, resetStats, clampMessages, outTokens, assertConcurrency, limited, pool, report, line };
