'use strict';
// 问088 L336：旁问——答案不进草稿的上下文、不改草稿；客户岗位一律留痕。主包与改稿分包共用。
function aside(doc, q, answerFn, role, log) {
  const snap = JSON.stringify(doc);
  const a = answerFn ? answerFn(q) : null;
  if (role === 'guest' && typeof log === 'function') log({ q: String(q || ''), a });
  return { answer: a, draftUntouched: JSON.stringify(doc) === snap };
}
// 异步版：answerFn 返回 Promise（问 AI）；失败回 null，不动草稿
async function asideAsync(doc, q, answerFn, role, log) {
  const snap = JSON.stringify(doc);
  let a = null;
  try { a = answerFn ? await answerFn(q) : null; } catch (e) { a = null; }
  if (role === 'guest' && typeof log === 'function') log({ q: String(q || ''), a });
  return { answer: a, draftUntouched: JSON.stringify(doc) === snap };
}
module.exports = { aside, asideAsync };
