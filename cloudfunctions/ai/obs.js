// -*- coding: utf-8 -*-
// 问151-04／问197-8／问151-19／问151-28～32：线上提问观测。全是纯函数，输入是 ailogs 记录（已脱敏）和可选的外部记录，不读库、不连线上。
//  caseOf／casesFromLogs：失败记录（错误编号 E-xxxx、点踩、核数拦截、护栏拦截）→ 去敏题库草稿，等人补「期望」
//  digest：当天观测日报
//  rates：月报／周报用的比率（快路径命中率、耗时、token、核数拦截、重试点击、采纳率、答成率）
//  remindAdoption／draftToSubmit：需要推送记录、计划单据的两项，输入由调用方给，缺输入返回 null（不编数）
'use strict';
const { maskText } = require('./aimask.js');
const AQ = require('./aiqc.js');

const EID = /^E-[0-9A-Z]{4}$/;
const R1 = v => Math.round(v * 10) / 10;
const pct = (a, b) => (b > 0 ? R1(a / b * 100) : null);   // 分母为 0＝没有样本，不写成 0%
const dayOf = l => { const t = l && l.at; const d = t instanceof Date ? t : new Date(t); return Number.isFinite(+d) ? d.toISOString().slice(0, 10) : ''; };
const qOf = l => String((l && (l.q || l.question)) || '');
const usable = l => !!l && l.incog !== true && (l.action === undefined || l.action === 'assistant');
const modelCalls = l => (Array.isArray(l.calls) ? l.calls : []).filter(c => c && c.model);
const isFail = l => l.ok !== true || !!(l.err);
const isGuard = l => !!l.guard;
const isFast = l => l.ok === true && !isGuard(l) && !l.refused && modelCalls(l).length === 0;   // 没调模型就答出来＝走了快路径
const wasBlocked = l => Array.isArray(l.unverified) && l.unverified.length > 0;

// 失败记录 → 题库草稿（去敏：问句再过一遍脱敏；不带 openid、姓名、金额明细；expect 留空等人补）
const caseOf = l => {
  if (!usable(l)) return null;
  const why = [];
  if (l.eid && EID.test(String(l.eid))) why.push('错误编号');
  if (l.bad) why.push('点踩');
  if (wasBlocked(l)) why.push('核数拦截');
  if (isGuard(l)) why.push('护栏拦截');
  if (isFail(l) && !why.length) why.push('失败');
  if (!why.length) return null;
  const q = maskText(qOf(l)).slice(0, 80);
  if (!q) return null;
  return {
    id: l.eid && EID.test(String(l.eid)) ? String(l.eid) : String(l._id || '').slice(0, 12),
    role: String(l.role || ''), q, intent: String(l.intent || ''),
    tools: (Array.isArray(l.toolArgs) ? l.toolArgs : []).map(t => String((t && (t.name || t.tool)) || t).slice(0, 30)).filter(Boolean).slice(0, 6),
    why, queue: AQ.classify(l), expect: '', status: '待补期望'
  };
};
// 同编号同问法只收一条；已有题库里问句相同的不重复收
const casesFromLogs = (logs, existingQs) => {
  const seen = {}; (existingQs || []).forEach(q => { seen[maskText(String(q)).slice(0, 80)] = 1; });
  const out = [];
  (logs || []).forEach(l => {
    const c = caseOf(l); if (!c) return;
    const k = c.role + '|' + c.q; if (seen[k] || seen[c.q]) return;
    seen[k] = 1; out.push(c);
  });
  return out.slice(0, 100);
};

const pctile = (arr, p) => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.ceil(p * a.length) - 1))]; };

// 比率：日报、周报、月报共用。logs 是同一统计期内的 ailogs
const rates = logs => {
  const L = (logs || []).filter(usable);
  const n = L.length, okN = L.filter(l => !isFail(l)).length;
  const ms = L.filter(l => Number(l.ms) > 0).map(l => Number(l.ms));
  const tk = L.map(l => Number(l.tokens) || 0);
  const fast = L.filter(isFast).length, model = L.filter(l => modelCalls(l).length > 0).length;
  const retry = L.filter(l => l.retryOf).length;
  const ad = AQ.adoptStats(logs || [], 'draft').concat(AQ.adoptStats(logs || [], 'price'));
  const give = ad.reduce((a, x) => a + x.give, 0), adopt = ad.reduce((a, x) => a + x.adopt, 0);
  return {
    n, okN, failN: n - okN,
    okRate: pct(okN, n), failRate: pct(n - okN, n),
    fastN: fast, fastRate: pct(fast, n),                       // 问151-19／28：快路径命中率
    msAvg: ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : null, msP95: pctile(ms, 0.95),
    tokenAvg: n ? Math.round(tk.reduce((a, b) => a + b, 0) / n) : null, tokenSum: tk.reduce((a, b) => a + b, 0), modelN: model,
    blockN: L.filter(wasBlocked).length, blockRate: pct(L.filter(wasBlocked).length, n),   // 问151-29：核数拦下
    guardN: L.filter(isGuard).length,
    retryN: retry, retryRate: pct(retry, n),                   // 问197-8：重试点击
    adoptGive: give, adoptN: adopt, adoptRate: pct(adopt, give)   // 问197-8：建议采纳率
  };
};

// 当天日报：当天的比率＋失败分诊分布＋错误编号前五
const digest = (logs, day) => {
  const L = (logs || []).filter(l => dayOf(l) === day);
  const r = rates(L);
  const cases = L.map(caseOf).filter(Boolean);
  const queue = {}; AQ.QUEUES.forEach(k => { queue[k] = cases.filter(c => c.queue === k).length; });
  const eids = {}; L.forEach(l => { if (l.eid && EID.test(String(l.eid))) eids[l.eid] = (eids[l.eid] || 0) + 1; });
  const topEid = Object.keys(eids).sort((a, b) => eids[b] - eids[a] || (a < b ? -1 : 1)).slice(0, 5).map(k => ({ eid: k, n: eids[k] }));
  return { day, rates: r, caseN: cases.length, queue, topEid };
};

// 提醒采纳率（问151-30）：pushes＝[{day, uid, kind}]，done＝[{day, uid, kind}]（当天办了对应的事）。缺任一输入＝null
const remindAdoption = (pushes, done) => {
  if (!Array.isArray(pushes) || !Array.isArray(done)) return null;
  const key = x => [x.day, x.uid, x.kind].join('|');
  const dm = {}; done.forEach(x => { dm[key(x)] = 1; });
  const hit = pushes.filter(x => dm[key(x)]).length;
  return { pushN: pushes.length, doneN: hit, rate: pct(hit, pushes.length) };
};
// 草稿转提交率（问151-31）：drafts＝[{id, edits}]，submits＝[{draftId}]；edits＝改了几处
const draftToSubmit = (drafts, submits) => {
  if (!Array.isArray(drafts) || !Array.isArray(submits)) return null;
  const sm = {}; submits.forEach(x => { sm[x.draftId] = 1; });
  const sub = drafts.filter(d => sm[d.id]);
  const edits = sub.reduce((a, d) => a + (Number(d.edits) || 0), 0);
  return { draftN: drafts.length, submitN: sub.length, rate: pct(sub.length, drafts.length), editAvg: sub.length ? R1(edits / sub.length) : null };
};

module.exports = { caseOf, casesFromLogs, rates, digest, remindAdoption, draftToSubmit, isFast, EID };
