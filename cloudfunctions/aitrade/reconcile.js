// AI 贸易 · 结果回核（2026-10-04 待办：T08；02 §4 tradeRunScan mode:'reconcile'，03 Actual 结果）：
// 对已关联原出库单的任务，用 profit.actual（已定 FIFO 引擎）核净有效出库／实际毛利／资金成本／已知费用，追加写入 ai_trade_results。
// 只读业务数据；只写 ai_trade_results（只追加，同 sourceHash 重放不出新版本）和案例的 nextReviewAt；单个任务失败不拖累整批；读失败不写假 0。
// 回款阶段本版一律 unknown（没有统一回款事实源；不把出库当回款，D14/S06）。每次最多 50 个任务，进度存 RUN_reconcile 的 cursor。
'use strict';
const cloud = require('wx-server-sdk');
const store = require('./store');
const tick = require('./tick');
const source = require('./source');
const profit = require('./profit');
const ids = require('./ids');
const { bjDay } = require('./runtime/bjday.js');
const _ = cloud.database().command;

const MAX_SRC_FAILS = 2;     // 读源连续失败几次熔断
const BATCH = 50;            // 每次最多处理的任务数
const PAGE = 100, MAX_PAGES = 20;
const REVIEW_MS = 24 * 3600e3;
const ORDER_ID = /^[A-Za-z0-9_-]{1,64}$/;

const orderRefs = t => {
  const out = [];
  (Array.isArray(t.linkedBusinessRefs) ? t.linkedBusinessRefs : []).forEach(r => { if (r && r.kind === 'order' && typeof r.id === 'string' && ORDER_ID.test(r.id) && out.indexOf(r.id) < 0) out.push(r.id); });
  return out.sort();
};

// 一个任务的回核：返回 { kind: 'written'|'unchanged'|'no_outbound'|'failed', code? }
async function one(task, deps, asOf) {
  const refs = orderRefs(task);
  const r = await profit.actual({ businessRefs: refs, asOf: asOf, scope: 'role:admin' }, deps);
  if (!r.ready) return r.code === 'REF_NOT_FOUND' ? { kind: 'no_outbound' } : { kind: 'failed', code: r.code || 'ACTUAL_NOT_READY' };
  const R = store.trade('ai_trade_results');
  const prev = ((await R.where({ taskId: task._id }).orderBy('resultVer', 'desc').limit(1).get()).data || [])[0] || null;
  const refKey = refs.join(',');
  // 判重用本任务的结果指纹（不含 asOf；sourceHash 只作溯源）。资金成本只算到出库日（okFundFen），不随 asOf 按天涨，所以进指纹
  const resultHash = ids.sha('result-fp', refKey, r.quantityMilli, r.pendingMilli, r.saleFen, r.cogsFen, r.fundingFen, r.knownOtherCostFen, r.costStatus, r.calculationVersion, r.amountQuality, JSON.stringify(r.missing || []));
  if (prev && prev.resultHash === resultHash) return { kind: 'unchanged', partial: r.pendingMilli !== 0, caseId: task.caseId };
  const resultVer = prev ? prev.resultVer + 1 : 1;
  const now = store.iso();
  await R.doc(ids.sha('result', task._id, resultVer)).set({ data: {
    taskId: task._id, caseId: task.caseId, userId: task.userId, role: task.role, recipientScope: task.recipientScope, recipientOrgUnit: task.recipientOrgUnit || '',
    resultVer: resultVer, refs: refs, refKey: refKey, resultHash: resultHash, asOf: asOf, sourceHash: r.sourceHash, calculationVersion: r.calculationVersion,
    quantityMilli: r.quantityMilli, pendingMilli: r.pendingMilli, saleFen: r.saleFen, cogsFen: r.cogsFen, grossFen: r.grossFen, fundingFen: r.fundingFen,
    knownOtherCostFen: r.knownOtherCostFen, contributionFen: r.contributionFen, costStatus: r.costStatus, amountQuality: r.amountQuality, missing: r.missing || [],
    paymentStage: 'unknown', createdAt: now } });
  return { kind: 'written', partial: r.pendingMilli !== 0, caseId: task.caseId };
}

// 未全部出库／未定价（待核）→ 24 小时后再看；只动 nextReviewAt，不动 rev、状态
async function schedule(caseId) {
  const C = store.trade('ai_trade_cases');
  const cs = await store.getDoc(C, caseId);
  if (!cs || cs.state !== 'open') return;
  const at = new Date(Date.now() + REVIEW_MS).toISOString();
  if (typeof cs.nextReviewAt === 'string' && cs.nextReviewAt >= at.slice(0, 10)) return;
  await C.doc(caseId).update({ data: { nextReviewAt: at, updatedAt: store.iso() } });
}

async function run(opts) {
  opts = opts || {};
  const cfg = opts.cfg || {};
  const a = await tick.acquire('reconcile', opts.owner);
  if (!a) return { ok: false, code: 'RUN_BUSY', msg: '上一轮回核还在进行', completion: 'rejected' };
  const prior = Array.isArray(a.failedIds) ? a.failedIds.filter(x => typeof x === 'string').slice(0, BATCH) : [];
  const sum = { processed: 0, succeeded: 0, written: 0, unchanged: 0, noOutbound: 0, failed: 0, failedCodes: {}, more: false };
  let cursor = a.cursor || '';
  const failedIds = [], seen = new Set(), okIds = new Set();                       // 本轮失败的任务；下一轮优先重试（不必等整圈扫完），见 prior
  const fail = (c, id) => { sum.failed++; sum.failedCodes[c] = (sum.failedCodes[c] || 0) + 1; if (id && failedIds.length < BATCH) failedIds.push(id); };
  try {
    const cap = cfg.sourceMaxRows || 20000;
    let deps = null, srcFails = 0;            // 读源熔断：同一批连续读失败 2 次，剩下的任务直接记 SOURCE_INCOMPLETE，不再整读
    const ensureDeps = async () => {
      if (deps) return deps;
      if (srcFails >= MAX_SRC_FAILS) return null;
      let ok = false, sources = null;
      try {
        sources = { orders: await source.readAll('orders', {}, { maxRows: cap }), prices: await source.readAll('prices', {}, { maxRows: cap }) };
        ok = ['orders', 'prices'].every(k => sources[k] && sources[k].complete === true && sources[k].stable === true);
      } catch (e) { ok = false; }
      if (!ok) { srcFails++; return null; }
      srcFails = 0;
      deps = { sources: sources, actor: { role: 'admin' } };
      return deps;
    };
    const asOf = bjDay(Date.now());
    const K = store.trade('ai_trade_tasks');
    const handle = async (t) => {
      if (seen.has(t._id)) return;            // 同一批内同一任务只处理一次（重试和游标可能都碰到）
      seen.add(t._id);
      sum.processed++;
      try {
        const d = await ensureDeps();
        if (!d) { fail('SOURCE_INCOMPLETE', t._id); return; }
        const o = await one(t, d, asOf);
        if (o.kind === 'failed') fail(o.code, t._id);
        else {
          sum.succeeded++; okIds.add(t._id);
          if (o.kind === 'written') sum.written++; else if (o.kind === 'unchanged') sum.unchanged++; else sum.noOutbound++;
          if (o.kind === 'no_outbound' || o.partial) { try { await schedule(t.caseId); } catch (e) { /* 复看时间写不进不算回核失败 */ } }
        }
      } catch (e) { console.error('[aitrade] reconcile', t._id, e && e.message); fail('TASK_RECONCILE_FAILED', t._id); }
    };
    // 先重试上一轮失败的任务（读不到的任务不算失败，已被删了就丢掉）
    if (prior.length) {
      const back = (await K.where({ _id: _.in(prior), role: _.in(['sales', 'guest']) }).limit(BATCH).get()).data || [];
      for (const t of back) { if (sum.processed >= BATCH) break; if (orderRefs(t).length) await handle(t); }
    }
    let pages = 0, end = false;
    while (sum.processed < BATCH && !end) {
      if (pages++ >= MAX_PAGES) { sum.more = true; break; }
      const rows = (await K.where({ role: _.in(['sales', 'guest']), _id: _.gt(cursor) }).orderBy('_id', 'asc').limit(PAGE).get()).data || [];
      for (const t of rows) {
        cursor = t._id;
        if (!orderRefs(t).length || seen.has(t._id)) continue;
        await handle(t);
        if (sum.processed >= BATCH) { sum.more = true; break; }
      }
      if (rows.length < PAGE && !(sum.processed >= BATCH)) end = true;
    }
    if (end) cursor = '';
    const state = !end ? 'partial' : (sum.failed > 0 ? 'completed_with_errors' : 'completed');
    await tick.save('reconcile', opts.owner, a.fence, { cursor: cursor || null, failedIds: failedIds, counts: sum, errorCodes: Object.keys(sum.failedCodes), lastCompletedAt: state === 'completed' ? store.iso() : (a.lastCompletedAt || null), testRunId: opts.testRunId || null }, true);
    return { ok: true, data: { kind: 'reconcile', state: state, processed: sum.processed, succeeded: sum.succeeded, written: sum.written, unchanged: sum.unchanged, noOutbound: sum.noOutbound, failed: sum.failed, failedCodes: sum.failedCodes, more: !end }, completion: 'done' };
  } catch (e) {
    const code = (e && e.code) || 'RECONCILE_FAILED';
    if (code !== 'FENCE_STALE') await tick.save('reconcile', opts.owner, a.fence, { cursor: cursor || null, failedIds: failedIds.concat(prior.filter(x => !okIds.has(x))).filter((x, i, arr) => arr.indexOf(x) === i).slice(0, BATCH), errorCodes: [code] }, true).catch(() => {});
    return { ok: false, code: code === 'FENCE_STALE' ? 'RUN_BUSY' : 'RECONCILE_FAILED', msg: '回核失败，请稍后再试', completion: 'unknown', data: { processed: sum.processed, succeeded: sum.succeeded, failed: sum.failed } };
  }
}
module.exports = { run: run, BATCH: BATCH };
