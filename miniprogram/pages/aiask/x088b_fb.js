'use strict';
// 2026-10-25 问088补 L316：点踩后的补充在原回答下继续追加，不新开一条（纯函数）
const MAX_ROWS = 6, MAX_LEN = 60;
const hm = t => { const d = new Date(Number(t) + 8 * 3600000); return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); };

// why：原因数组；fix：正确值字符串（吨，3 位小数）；返回「我的反馈」块
function mk(why, fix, now) {
  const tag = (Array.isArray(why) && why[0]) || (fix ? '数不对' : '');
  if (!tag) return null;
  const rows = [];
  if (fix) rows.push({ t: hm(now), k: '正确值（吨）', v: Number(fix).toFixed(3) });
  else rows.push({ t: hm(now), k: '原因', v: String(why.join('、')).slice(0, MAX_LEN) });
  return { tag: String(tag).slice(0, 8), rows: rows, open: false, draft: '' };
}
// 追加一行；空文本、满了都原样返回
function add(fb, text, now) {
  const s = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
  if (!fb || !s || (fb.rows || []).length >= MAX_ROWS) return fb;
  return Object.assign({}, fb, { rows: fb.rows.concat([{ t: hm(now), k: '补充', v: s }]), open: false, draft: '' });
}
module.exports = { mk, add, hm, MAX_ROWS, MAX_LEN };
