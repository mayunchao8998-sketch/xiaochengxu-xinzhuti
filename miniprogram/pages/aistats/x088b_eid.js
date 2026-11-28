'use strict';
// 2026-10-25 问088补 L317：AI 使用统计页「按编号查」——输入错误编号，直接出那一次的步骤、状态码、用时（纯函数）
const RE = /^E-[0-9A-HJ-NP-Z]{4}$/;
const norm = s => { const t = String(s || '').trim().toUpperCase(); return RE.test(t) ? t : ''; };
const TAG = { ok: '成功', timeout: '超时', limit: '次数用完', off: '未开放', fallback: '服务繁忙', net: '网络' };
// 服务端 aiErrByEid 的 data：{ at(毫秒), step, code, sec, kind }；缺字段显示 —
// 10-25 本机审查第 2 条：服务端取近 7 天同编号最多 5 条（items，时间倒序）；第一条照原样出，其余放 alts（带岗位、日期，运维自己对）
function one(d) {
  const at = Number(d.at) > 0 ? new Date(Number(d.at) + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ') : '—';
  return { tag: TAG[d.kind] || String(d.kind || '出错').slice(0, 6), at: at, role: String(d.role || '').slice(0, 12), cells: [
    { k: '步骤', v: String(d.step || '—').slice(0, 12) },
    { k: '来源', v: String(d.who || '—').slice(0, 4) },
    { k: '状态码', v: d.code === undefined || d.code === null ? '—' : String(d.code).slice(0, 6) },
    { k: '用时（秒）', v: Number.isFinite(Number(d.sec)) ? String(Math.round(Number(d.sec))) : '—' }] };
}
function view(d) {
  if (!d || typeof d !== 'object') return null;
  const v = one(d);
  if (Array.isArray(d.items) && d.items.length > 1) v.alts = d.items.slice(1, 5).map(one);
  if (Array.isArray(d.items) && d.items.length > 1) v.same = d.same === true;
  return v;
}
module.exports = { norm, view };
