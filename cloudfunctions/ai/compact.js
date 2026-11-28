// 2026-10-18 清单 9：长对话自动压缩。
// 历史（已验签、已中和）超过阈值时，早期轮次不再整段发给模型，压成一行「早前对话摘要」放进末尾上下文（不进守则）；最近 4 条原样保留。
// 摘要由程序做，不调模型、不带助手回答里的任何数（数一律重新查），只留用户当时问过什么（每条 ≤30 字，最多 6 条，总长 ≤260 字）。
// 只影响发给模型的那一份：导出判断、长对话提醒仍按完整 history 算（只会更严，不会更松）。
const llm = require('./llm.js');
const THRESH_CHARS = 1600, THRESH_MSGS = 6, DEF_TAIL = 4, MAX_ITEMS = 6, ITEM_LEN = 30, BLOCK_MAX = 260;
const HEAD = '【早前对话摘要】用户先后问过：';
const TAIL = '。仅作线索，数和单号都重新查。';
function need(history) {
  const h = Array.isArray(history) ? history : [];
  const chars = h.reduce((a, m) => a + String((m && m.content) || '').length, 0);
  return h.length > THRESH_MSGS || chars > THRESH_CHARS;
}
// 返回 { history: 发给模型的历史, block: 摘要行（没压缩是空串）, dropped: 被压掉的条数 }
// 问088 L184：keepTurns（2～8，m23.keepTurns 下发）= 保留最近几轮原文，一轮两条；不给就用原来的 4 条
function compact(history, keepTurns) {
  const h = Array.isArray(history) ? history : [];
  const KEEP_TAIL = keepTurns >= 2 && keepTurns <= 8 ? Math.round(keepTurns) * 2 : DEF_TAIL;
  if (!need(h) || h.length <= KEEP_TAIL) return { history: h, block: '', dropped: 0 };
  let cut = h.length - KEEP_TAIL;
  while (cut < h.length && h[cut] && h[cut].role !== 'user') cut++;   // 保留段从用户句开始，别让助手句没有上文
  if (cut >= h.length) return { history: h, block: '', dropped: 0 };
  const early = h.slice(0, cut);
  const items = early.filter(m => m && m.role === 'user').map(m => String(m.content || '').replace(/[【】\s]+/g, ' ').trim().slice(0, ITEM_LEN)).filter(Boolean).slice(-MAX_ITEMS);
  if (!items.length) return { history: h.slice(cut), block: '', dropped: cut };
  let body = items.map((t, i) => (i + 1) + ')' + t).join('；');
  const room = BLOCK_MAX - HEAD.length - TAIL.length;
  if (body.length > room) body = body.slice(0, room);
  return { history: h.slice(cut), block: llm.neutralize(HEAD + body + TAIL), dropped: cut };
}
module.exports = { compact, need, THRESH_CHARS, THRESH_MSGS, KEEP_TAIL: DEF_TAIL, MAX_ITEMS, ITEM_LEN, BLOCK_MAX };
