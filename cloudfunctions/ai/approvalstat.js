// 2026-11-12 问953-B3 审批耗时、退回、超时未批：读计划上本来就有的 createTime／reviewTime／reviewBy／reviewNote／status，给事实，不下结论。
//   口径：已处理＝区间内（按处理时间 reviewTime）批准或驳回的计划，耗时＝处理时间－提交时间（小时，自然时间，不扣周末）；
//         待批＝还在等的计划（customer_submitted／pending／locked），按提交到现在算已等多久，超过阈值（默认 24 小时）的列出；
//         退回＝status 为 rejected 的计划（驳回后计划即作废，重提是新计划，所以不会被覆盖掉），按业务经理数，附最近几条原因。
//   范围：公司领导按本人管得到的单位（scopedPlans 已裁），运维全部；业务经理只看本人名下的计划（minePlans），不出现别人的单号和人名。
//   没处理时间或没提交时间的单不进耗时（不当 0 算）。寄存货计划（stockOwner）和入库计划不算。
'use strict';
const IN = require('./insight.js');
const T2 = require('./tools2.js');

const ROLES = ['boss', 'admin', 'sales'];
const MAX_TOPN = 50;
const PENDING = { customer_submitted: 1, pending: 1, locked: 1 };
const HOUR = 3600 * 1000;

const ms = v => { if (!v) return 0; const t = v instanceof Date ? v.getTime() : new Date(v && v.$date ? v.$date : v).getTime(); return Number.isFinite(t) ? t : 0; };
const codeOf = p => String(p.schemeCode || p.code || p._id || '');
const planTons = p => {
  const t = Number(p.totalWeight);
  if (Number.isFinite(t) && t) return t;
  return (p.rows || p.items || []).reduce((a, r) => a + (Number(r.weight) || 0), 0);
};
const h1 = h => (Math.round(h * 10) / 10).toFixed(1);
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
const bjDay = t => new Date(t + 8 * HOUR).toISOString().slice(0, 10);   // 北京日期

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '审批统计'); if (g) return g;
  args = args || {};
  const sp = T2.spanInfo(args, today, 30);
  let topN = Number(args.topN); if (!Number.isFinite(topN) || topN < 1) topN = 5; topN = Math.min(MAX_TOPN, Math.floor(topN));
  let slow = Number(args.slowHours); if (!Number.isFinite(slow) || slow <= 0) slow = 24; slow = Math.min(slow, 24 * 90);
  let ps;
  try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { return { text: '现在查不到计划，请稍后再问。', table: [] }; }
  if (me.role === 'sales') ps = require('./assistant.js').minePlans(ps, me);
  ps = (ps || []).filter(p => p && !p.stockOwner && p.mode !== 'in' && p.status !== 'canceled');
  const now = env && env.nowMs ? env.nowMs() : Date.now();
  const inSpan = t => { if (!t) return false; const d = bjDay(t); return d >= sp.a && d <= sp.b; };

  const done = [], rej = [], waiting = [];
  ps.forEach(p => {
    const c = ms(p.createTime), r = ms(p.reviewTime);
    if (p.status === 'approved' || p.status === 'rejected') {
      if (!inSpan(r)) return;
      done.push({ p, c, r, hrs: c && r >= c ? (r - c) / HOUR : null });
      if (p.status === 'rejected') rej.push({ p, c, r });
    } else if (PENDING[p.status] && c) {
      waiting.push({ p, c, hrs: (now - c) / HOUR });
    }
  });
  const timed = done.filter(x => x.hrs !== null);
  const sum = timed.reduce((a, x) => a + x.hrs, 0);
  const avg = timed.length ? sum / timed.length : null;
  const max = timed.slice().sort((a, b) => b.hrs - a.hrs)[0] || null;
  const apr = done.length - rej.length;
  const over = waiting.filter(x => x.hrs > slow).sort((a, b) => b.hrs - a.hrs);

  const byMgr = {};
  rej.forEach(x => { const k = String(x.p.byName || '未记姓名'); (byMgr[k] = byMgr[k] || []).push(x); });
  const mgrRows = Object.keys(byMgr).map(k => ({ k, n: byMgr[k].length, t: byMgr[k].reduce((a, x) => a + planTons(x.p), 0) }))
    .sort((a, b) => b.n - a.n || b.t - a.t || a.k.localeCompare(b.k)).slice(0, topN);
  const reasons = rej.slice().sort((a, b) => b.r - a.r).slice(0, topN)
    .map(x => ({ code: codeOf(x.p), by: String(x.p.byName || ''), note: cut(x.p.reviewNote, 40) || '未写原因', who: String(x.p.reviewBy || '') }));

  const rows = [];
  rows.push({ 项目: '已批准', 结果: String(apr) });
  rows.push({ 项目: '已驳回', 结果: String(rej.length) });
  rows.push({ 项目: '平均审批耗时', 结果: avg === null ? '无可算的单' : h1(avg) + ' 小时（' + timed.length + ' 单）' });
  rows.push({ 项目: '最久一单', 结果: max ? h1(max.hrs) + ' 小时（' + codeOf(max.p) + '）' : '无' });
  rows.push({ 项目: '超过 ' + slow + ' 小时未批', 结果: String(over.length) });
  over.slice(0, topN).forEach(x => rows.push({ 项目: '未批 ' + codeOf(x.p), 结果: h1(x.hrs) + ' 小时', 提交人: String(x.p.byName || ''), '吨数（吨）': IN.t3(planTons(x.p)) }));
  mgrRows.forEach(x => rows.push({ 项目: '被驳回 ' + x.k, 结果: String(x.n), '吨数（吨）': IN.t3(x.t) }));

  const text = sp.a + ' 到 ' + sp.b + ' 处理的计划：批准 ' + apr + ' 单，驳回 ' + rej.length + ' 单。'
    + (avg === null ? '没有同时记了提交和处理时间的单，算不出审批耗时。' : '平均审批耗时 ' + h1(avg) + ' 小时（' + timed.length + ' 单，自然时间，不扣周末）' + (max ? '，最久 ' + h1(max.hrs) + ' 小时（' + codeOf(max.p) + '）' : '') + '。')
    + '\n还在等批的 ' + waiting.length + ' 单，其中超过 ' + slow + ' 小时的 ' + over.length + ' 单' + (over.length ? '：' + over.slice(0, topN).map(x => codeOf(x.p) + '（' + h1(x.hrs) + ' 小时）').join('、') + (over.length > topN ? ' 等' : '') : '') + '。'
    + (rej.length ? '\n被驳回的按提交人：' + mgrRows.map(x => x.k + ' ' + x.n + ' 单').join('、') + '。\n最近的驳回原因：' + reasons.map(x => x.code + '（' + x.note + '）').join('；') + '。' : '\n这段时间没有被驳回的计划。')
    + '\n只统计计划（自营、不含寄存货），驳回后的计划即作废，重提算新计划；时间按北京日期。'
    + (sp.notes.length ? '（' + sp.notes.join('；') + '）' : '');
  return { text, table: rows, data: { from: sp.a, to: sp.b, approved: apr, rejected: rej.length, avgHours: avg === null ? null : Number(avg.toFixed(1)), timedCount: timed.length, waiting: waiting.length, overdue: over.map(x => codeOf(x.p)), slowHours: slow, rejectedBy: mgrRows, reasons } };
}
module.exports = { answer, ROLES, MAX_TOPN };
