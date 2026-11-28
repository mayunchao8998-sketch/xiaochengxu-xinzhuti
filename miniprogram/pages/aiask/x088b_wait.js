'use strict';
// 2026-10-25 问088补 B 组：L337 二十秒等待态、L344 压缩提示、L317 错误编号（纯函数，页面只挂最小钩子）
const WAIT_MS = 20000;            // L337：等了 20 秒仍无数据，换成「仍在等待回复」，出停止＋重试
// L344：与服务端压缩同一条件（cloudfunctions/ai/compact.js need／compact）：上文超过 6 条或超过 1600 字、且多于保留的最近 4 条，服务端就会压缩，等待行先写「正在整理上文」
// 问205-53：原先写 4800 字、没有出处，客户端最多带 10 条×800 字，上文已被服务端压缩时提示还不出
const CMP_CHARS = 1600, CMP_MSGS = 6, CMP_TAIL = 4;
const EID_CH = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'.replace(/[IO]/g, '');   // 0-9A-HJ-NP-Z（去掉 I、O）
const EID_RE = /^E-[0-9A-HJ-NP-Z]{4}$/;

function newEid(rnd) {
  const f = typeof rnd === 'function' ? rnd : Math.random;
  let s = '';
  for (let i = 0; i < 4; i++) s += EID_CH.charAt(Math.min(EID_CH.length - 1, Math.floor(f() * EID_CH.length)));
  return 'E-' + s;
}
const isEid = s => EID_RE.test(String(s || '').trim().toUpperCase());
const normEid = s => (isEid(s) ? String(s).trim().toUpperCase() : '');
// 响应带 eid 以响应为准；格式不对不信
const eidOf = (r, mine) => normEid(r && r.eid) || normEid(mine);

function histChars(history) {
  return (Array.isArray(history) ? history : []).reduce((n, h) => n + String((h && h.content) || '').length, 0);
}
// 返回等待行覆盖文案：上文很长＝「正在整理上文」，否则 ''（沿用原来的「正在查…」）
function compactWait(history) {
  const n = Array.isArray(history) ? history.length : 0;
  return (n > CMP_MSGS || histChars(history) > CMP_CHARS) && n > CMP_TAIL ? '正在整理上文' : '';
}
// 回答 data.compacted === true 才出分隔线
const compacted = d => !!(d && d.compacted === true);
const SLOW_TEXT = '仍在等待回复';

module.exports = { WAIT_MS, CMP_CHARS, CMP_MSGS, CMP_TAIL, SLOW_TEXT, newEid, isEid, normEid, eidOf, histChars, compactWait, compacted };
