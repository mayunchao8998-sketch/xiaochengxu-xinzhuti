// -*- coding: utf-8 -*-
// 问088 L170：同一个问题的多步工具往返里，旧的工具结果清掉，只留最近 3 次（问句、模型自己的话、调用记录都留）。
// 清掉的换成一行固定占位，要用就让模型重新查；steps 里留的原值不动，核数照旧。
// 开关 m23.clearTools，默认关。
const KEEP = 3;
// 问088 L171：能省 2 千 token（约 3000 字）以上才清——清了会让前缀缓存失效，省得少就不值；阈值用估算，未实测
const AT_LEAST = 3000;
const STUB = JSON.stringify({ ok: true, cleared: true, note: '旧结果已清，要用请重新查' });
// 就地改 msgs；返回被清掉的条数
function clear(msgs, opt) {
  const keep = opt && opt.keep >= 0 ? opt.keep : KEEP;
  const idx = [];
  (msgs || []).forEach((m, i) => { if (m && m.role === 'tool' && m.content !== STUB) idx.push(i); });
  const old = idx.slice(0, Math.max(0, idx.length - keep));
  if (!old.length) return 0;
  const atLeast = opt && opt.atLeast >= 0 ? opt.atLeast : AT_LEAST;
  const saved = old.reduce((a, i) => a + Math.max(0, String(msgs[i].content || '').length - STUB.length), 0);
  if (saved < atLeast) return 0;
  old.forEach(i => { msgs[i] = Object.assign({}, msgs[i], { content: STUB }); });
  return old.length;
}
module.exports = { clear, KEEP, STUB, AT_LEAST };
