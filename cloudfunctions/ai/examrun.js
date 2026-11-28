// 2026-10-17 Q10 混元评测入口：考试流程（建场、分批续考、错题、定时续批）。
// 只写 ai_exam_runs（考试记录）；用量由 index.js 的统一结算记在运维名下（本文件把每次模型调用推进 ctx.calls）。
// 依赖全部由 index.js 注入（deps），本文件不自己连库、不引用任何业务集合。
'use strict';
const EX = require('./exam.js');

const LEASE_MS = 55000;      // 一批的租约：页面和定时触发器不会同时续同一场
const STALE_MS = 45000;      // 超过这么久没人续（页面离开了），定时触发器接手
const MAX_KEEP_DAYS = 90;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

// deps: { coll(name), cmd, C, tokensTodayAll(), dayTokenCap, llm, now() }
async function latestRuns(d, limit) {
  const r = await d.coll(d.C.exam).orderBy('createdAt', 'desc').limit(limit || 30).field({ items: false }).get();
  return (r && r.data) || [];
}
async function getRun(d, id) {
  if (!SAFE_ID.test(String(id || ''))) return null;
  const r = await d.coll(d.C.exam).where({ _id: String(id) }).limit(1).get();
  return ((r && r.data) || [])[0] || null;
}

async function status(d) {
  const rows = await latestRuns(d, 30);
  const running = rows.find(x => x.status === 'running') || null;
  const last = rows.find(x => x.status !== 'running') || null;
  const bySplit = {};
  EX.SPLITS.forEach(s => {
    const lr = rows.find(x => x.split === s && x.status !== 'running');
    bySplit[s] = { total: EX.total(s), cap: EX.capOf(s), est: EX.estimate(s, lr ? { done: lr.done, tokens: lr.tokens } : null), last: lr ? { runId: lr._id, status: lr.status, done: lr.done || 0, passed: lr.passed || 0, wrong: (lr.done || 0) - (lr.passed || 0), tokens: lr.tokens || 0, createdAt: lr.createdAt || 0 } : null };
  });
  return { running: running ? rowView(running) : null, last: last ? rowView(last) : null, splits: bySplit, perQ: EX.PER_Q_TOKENS, batch: EX.BATCH };
}
// 列表行里不带 items，done 单独存了一份
function rowView(r) {
  return { runId: r._id, split: r.split, status: r.status, total: r.total || 0, done: r.done || 0, passed: r.passed || 0, wrong: (r.done || 0) - (r.passed || 0), tokens: r.tokens || 0, cap: r.cap || 0, stopReason: r.stopReason || '', createdAt: r.createdAt || 0, updatedAt: r.updatedAt || 0 };
}

async function start(d, me, e) {
  const split = String(e.split || '');
  if (EX.SPLITS.indexOf(split) < 0) return { ok: false, msg: '没有这个题集' };
  const rows = await latestRuns(d, 10);
  const going = rows.find(x => x.status === 'running');
  if (going) return { ok: false, msg: '已有一场在考', runId: going._id };
  const now = d.now(), id = 'x' + now.toString(36) + Math.random().toString(36).slice(2, 7);
  const doc = { _id: id, split, total: EX.total(split), cap: EX.capOf(split), status: 'running', done: 0, passed: 0, tokens: 0, items: [], stopReason: '',
    by: me._openid || '', byName: me.name || '', createdAt: now, updatedAt: now, lockUntil: 0, day: new Date(now + 8 * 3600000).toISOString().slice(0, 10) };
  await d.coll(d.C.exam).add({ data: doc });
  return { ok: true, data: rowView(doc) };
}

// 续考一批。me＝记用量的人（页面调用是运维本人；定时续批是发起考试的运维）
async function step(d, me, runId, ctx) {
  const run = await getRun(d, runId);
  if (!run) return { ok: false, msg: '没有这场考试' };
  if (run.by !== (me._openid || '')) return { ok: false, msg: '只能续自己发起的考试' };
  if (run.status !== 'running') return { ok: true, data: Object.assign(rowView(run), { fresh: false }) };
  const now = d.now();
  const lk = await d.coll(d.C.exam).where({ _id: run._id, status: 'running', lockUntil: d.cmd.lt(now) }).update({ data: { lockUntil: now + LEASE_MS } });
  if (!lk || !lk.stats || !lk.stats.updated) return { ok: true, data: Object.assign(rowView(run), { busy: true }) };
  const finish = async (status, reason) => {
    await d.coll(d.C.exam).doc(run._id).update({ data: { status, stopReason: reason, lockUntil: 0, updatedAt: d.now() } });
    return { ok: true, data: Object.assign(rowView(Object.assign({}, run, { status, stopReason: reason })), { fresh: true }) };
  };
  try {
    // 全公司当天用量到熔断线：停考（运维也一样，考试不该挤掉大家的额度）
    if (await d.tokensTodayAll() >= d.dayTokenCap) return await finish('stopped', '全公司今日用量到上限');
    // 问088 L131：评测池——评测今日已用到熔断线的 15%，或再用就吃掉线上保底，停考（读不出也停，只会更严）
    if (d.poolUsed) { let g; try { g = require('./budget.js').allow('eval', await d.poolUsed(), d.dayTokenCap); } catch (e0) { g = { ok: false, why: '池用量读不出' }; } if (!g.ok) return await finish('stopped', g.why); }
    if ((run.tokens || 0) >= run.cap) return await finish('stopped', '超过单次考试上限');
    const items = await EX.runBatch(d.llm, run);
    let add = 0;
    items.forEach(x => { add += x.tokens || 0; ctx.calls.push(x.err ? { error: String((x.fails[0] || {}).w || '调用失败'), tokens: x.tokens } : { provider: x.provider, model: x.model, ms: x.ms, tokens: x.tokens }); });
    const all = (run.items || []).concat(items);
    const tokens = (run.tokens || 0) + add, passed = all.filter(x => x.pass).length;
    const over = tokens >= run.cap, fin = all.length >= run.total;
    const status = fin ? 'done' : over ? 'stopped' : 'running', reason = !fin && over ? '超过单次考试上限，已考 ' + all.length + ' 题' : '';
    await d.coll(d.C.exam).doc(run._id).update({ data: { items: all, done: all.length, passed, tokens, status, stopReason: reason, lockUntil: 0, updatedAt: d.now() } });
    return { ok: true, data: Object.assign(rowView({ _id: run._id, split: run.split, status, total: run.total, done: all.length, passed, tokens, cap: run.cap, stopReason: reason, createdAt: run.createdAt, updatedAt: d.now() }), { fresh: true }) };
  } catch (err) {
    try { await d.coll(d.C.exam).doc(run._id).update({ data: { lockUntil: 0 } }); } catch (x) { /* 租约到点自己松 */ }
    throw err;
  }
}

async function wrong(d, runId) {
  const run = await getRun(d, runId);
  if (!run) return { ok: false, msg: '没有这场考试' };
  const prev = (await latestRuns(d, 30)).find(x => x.split === run.split && x.status !== 'running' && x.createdAt < run.createdAt);
  return { ok: true, data: { runId: run._id, split: run.split, list: EX.wrongList(run), prev: prev ? { runId: prev._id, wrong: (prev.done || 0) - (prev.passed || 0) } : null } };
}
async function item(d, runId, id) {
  const run = await getRun(d, runId);
  if (!run) return { ok: false, msg: '没有这场考试' };
  const v = EX.itemView(run, String(id || ''));
  return v ? { ok: true, data: Object.assign({ split: run.split }, v) } : { ok: false, msg: '没有这道题' };
}

// 定时续批：找一场没人续了的考试，按发起人（须仍是启用的运维）续一批
async function tick(d, loadAdmin, ctxOf) {
  const rows = await latestRuns(d, 10);
  const now = d.now();
  const run = rows.find(x => x.status === 'running' && now - (x.updatedAt || 0) >= STALE_MS && !(x.lockUntil > now));
  if (!run) return { idle: true };
  const me = await loadAdmin(run.by);
  if (!me || me.role !== 'admin') {
    await d.coll(d.C.exam).doc(run._id).update({ data: { status: 'stopped', stopReason: '发起人已不是运维', lockUntil: 0, updatedAt: d.now() } });
    return { stopped: true };
  }
  const ctx = ctxOf();
  const r = await step(d, me, run._id, ctx);
  return { me, ctx, r };
}

module.exports = { status, start, step, wrong, item, tick, rowView, LEASE_MS, STALE_MS, MAX_KEEP_DAYS };
