'use strict';
// 2026-10-19 问088 L410 疑似重复计划：把服务端的近似回包（nearDup + similar{id,no,tons,at}）整理成半屏／草稿条要显示的数。
// 只提示、由人决定；判据在服务端（同客户可见范围、同规格同吨数、30 分钟内），这里不另判。
const H8 = 8 * 3600e3;
function hm(v) { const t = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(String(v || '')); return isFinite(t) && t > 0 ? new Date(t + H8).toISOString().slice(11, 16) : ''; }
function t3(v) { const n = Number(v); return isFinite(n) && n > 0 ? n.toFixed(3) : ''; }
function specsOf(trucks) {
  const seen = [];
  (trucks || []).forEach(t => ((t && t.rows) || []).forEach(r => { const s = String((r && r.spec) || '').trim(); if (s && seen.indexOf(s) < 0) seen.push(s); }));
  return seen;
}
function tonsOf(trucks) { let m = 0; (trucks || []).forEach(t => ((t && t.rows) || []).forEach(r => { m += Math.round(Number((r && r.weight) || 0) * 1000); })); return m / 1000; }
// sim：服务端 similar；cur：{ customer, trucks }；now：本次点提交的时刻
function planDup(sim, cur, now) {
  const s = sim || {}, c = cur || {}, specs = specsOf(c.trucks), no = String(s.no || '');
  const sub = [String(c.customer || '').trim(), specs.length > 2 ? specs.slice(0, 2).join('、') + ' 等 ' + specs.length + ' 种' : specs.join('、')].filter(Boolean).join('　');
  return { no: no, title: '疑似与 ' + (no || '那一张') + ' 重复', sub: sub,
    nowTons: t3(tonsOf(c.trucks)) || t3(s.tons), nowAt: hm(now), thenTons: t3(s.tons), thenAt: hm(s.at), id: String(s.id || '') };
}
module.exports = { planDup, hm, t3 };
