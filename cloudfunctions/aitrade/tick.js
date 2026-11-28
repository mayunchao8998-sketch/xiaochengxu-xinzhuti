// AI 贸易 · 后台 tick（01 T09；02 §8）：定时 aiTradeTick 每 5 分钟技术 tick，配置决定这轮做不做；关着就零副作用（不写库、不调模型、不发）。
// 扫描、发送分 kind 各自一份 ai_trade_runs（RUN_<kind>），lease 120 秒、30 秒续、fence 递增；旧 worker 持旧 fence 写进度一律拒。
// 45 秒到点停止领新作业，进度存 cursor 下次续；完整扫完且无错才推进水位、才撤掉本轮没再出现的机会；某 kind 失败不把别的标成功。
// 规则函数（T04）未接上前 rules 为空：扫描如实记 RULES_NOT_READY，不建机会、不撤旧机会。
'use strict';
const store = require('./store');
const notify = require('./notify');
const cfgMod = require('./config');

const LEASE_MS = 120000, RENEW_MS = 30000;
// 资源保护上限（不是经营政策）：配置 worker.* 只能调小
const CAP = { budgetMs: 45000, maxCases: 50, maxSends: 50 };
function limitsOf(cfg) {
  const w = (cfg && cfg.worker) || {};
  const pick = (k) => (Number.isInteger(w[k]) && w[k] > 0 ? Math.min(w[k], CAP[k]) : CAP[k]);
  return { budgetMs: pick('budgetMs'), maxCases: pick('maxCases'), maxSends: pick('maxSends') };
}
const runId = kind => 'RUN_' + kind;
const sortKey = c => [c.type, c.scopeKey, c.specKey || '', c.primaryBusinessRef || ''].join('|');

// 领本 kind 的 run：没有就建；别人 lease 未过期就不领；过期接手 fence+1
async function acquire(kind, owner) {
  return store.txRetry(async t => {
    const R = t.trade('ai_trade_runs');
    const d = await store.getDoc(R, runId(kind));
    const now = Date.now();
    if (d && d.lease && d.lease.until >= now) return null;
    const fence = ((d && d.fence) || 0) + 1;
    const patch = { kind: kind, lease: { owner: owner, until: now + LEASE_MS }, fence: fence, state: 'running', updatedAt: store.iso() };
    if (kind === 'reconcile') patch.lastStartedAt = store.iso();   // 10-04 审核补：回核领到租约就写开始时刻，中途崩了也受手动 60 秒间隔约束（scan 自己在跑的过程中写，不能在这里写，否则 due 判断恒为否）
    if (d) await R.doc(runId(kind)).update({ data: store.whole(patch) });
    else await R.doc(runId(kind)).set({ data: Object.assign({ cursor: null, watermark: null, lastStartedAt: null, lastCompletedAt: null, counts: {}, errorCodes: [] }, patch) });
    return Object.assign({}, d ? store.strip(d) : { cursor: null, watermark: null, lastStartedAt: null, lastCompletedAt: null }, patch);
  });
}
// 带 fence 写进度；release 时放掉 lease
async function save(kind, owner, fence, patch, release) {
  return store.txRetry(async t => {
    const R = t.trade('ai_trade_runs');
    const d = await store.getDoc(R, runId(kind));
    if (!d || d.fence !== fence || !d.lease || d.lease.owner !== owner) { const e = new Error('FENCE_STALE'); e.code = 'FENCE_STALE'; throw e; }
    const lease = release ? null : { owner: owner, until: Date.now() + LEASE_MS };
    await R.doc(runId(kind)).update({ data: store.whole(Object.assign({ updatedAt: store.iso(), lease: lease }, release ? { state: 'idle' } : {}, patch)) });
    return true;
  });
}
function renewer(kind, owner, fence) {
  let last = Date.now();
  return async (patch) => { if (Date.now() - last >= RENEW_MS || patch) { await save(kind, owner, fence, patch || {}); last = Date.now(); } };
}

async function activeUsers() {
  const out = []; let after = null;
  for (let i = 0; i < 50; i++) {
    const rows = await store.biz.page('users', { status: 'active' }, after, 100);
    out.push.apply(out, rows.filter(u => u && u.demo !== true));   // 问1332：演示号不进
    if (rows.length < 100) return out;
    after = rows[rows.length - 1]._id;
  }
  throw new Error('USERS_OVER_LIMIT');
}

// ---------- 发送 kind ----------
async function runSend(cfg, owner, deps, deadline, lim) {
  const a = await acquire('send', owner);
  if (!a) return { kind: 'send', state: 'skipped', reason: 'LEASED' };
  const keep = renewer('send', owner, a.fence);
  const counts = {};
  let n = 0;
  try {
    while (Date.now() < deadline && n < lim.maxSends) {
      const jobs = await notify.claim(owner, Math.min(10, lim.maxSends - n));
      if (!jobs.length) break;
      for (const j of jobs) {
        let r;
        try { r = await notify.processOne(j, owner, { cfg: cfg, send: deps.send, appid: deps.appid, detailPage: deps.detailPage }); }
        catch (e) { r = { state: (e && e.code) === 'FENCE_STALE' ? 'stale' : 'error' }; }
        counts[r.state] = (counts[r.state] || 0) + 1; n++;
        await keep();
      }
    }
    await save('send', owner, a.fence, { counts: counts, errorCodes: [], lastCompletedAt: store.iso() }, true);
    return { kind: 'send', state: 'done', processed: n, counts: counts };
  } catch (e) {
    const code = (e && e.code) || 'SEND_KIND_FAILED';
    if (code !== 'FENCE_STALE') await save('send', owner, a.fence, { counts: counts, errorCodes: [code] }, true).catch(x => { console.error('[aitrade] send 收尾失败', code, x && x.message); });
    return { kind: 'send', state: code === 'FENCE_STALE' ? 'stale' : 'failed', reason: code, processed: n };
  }
}

// ---------- 提醒 kind（2026-10-16 G15～G20 盈利主动提醒）----------
// 同样自己一份 RUN_remind（lease/fence）；每 30 分钟最多算一次（出口去重在 enqueueRemind：同人同 key 同天一条；每人每天 ≤3 条在 remind_scan 补足计数）。
const REMIND_EVERY_MS = 30 * 60000;
async function runRemind(cfg, owner, deps, deadline) {
  const a = await acquire('remind', owner);
  if (!a) return { kind: 'remind', state: 'skipped', reason: 'LEASED' };
  let kicked = false;   // 问774a G30：指导价导入／更新后 api 留的触发标记（aiconfig/REMIND_KICK）比上次扫描新，就跳过 30 分钟间隔先扫一次；读不到当没有
  if (!deps.force && a.lastStartedAt) { try { const k = await store.biz.findOne('aiconfig', { _id: 'REMIND_KICK' }); kicked = !!(k && Number(k.at) > Date.parse(a.lastStartedAt)); } catch (e) { kicked = false; } }
  const due = deps.force || kicked || !a.lastStartedAt || Date.now() - Date.parse(a.lastStartedAt) >= REMIND_EVERY_MS;
  if (!due) { await save('remind', owner, a.fence, {}, true); return { kind: 'remind', state: 'skipped', reason: 'NOT_DUE' }; }
  if (Date.now() >= deadline) { await save('remind', owner, a.fence, {}, true); return { kind: 'remind', state: 'skipped', reason: 'BUDGET_SPENT' }; }
  try {
    const startedAt = store.iso();   // 问092-2 #12：不再先写 lastStartedAt，中途崩溃不用等 30 分钟；跑完才记
    await save('remind', owner, a.fence, {});
    const r = await require('./remind_scan').produce({ cfg: cfg, appid: deps.appid, users: activeUsers, now: deps.now, scanApi: deps.scanApi, trend: deps.remind });   // scanApi＝api.scanRemind 的接入点（审核裁定 c）；没传就只推 G15～G20
    if (r.code) { await save('remind', owner, a.fence, { errorCodes: [r.code] }, true); return { kind: 'remind', state: 'failed', reason: r.code }; }
    await save('remind', owner, a.fence, { errorCodes: [], lastStartedAt: startedAt, lastCompletedAt: store.iso(), counts: { planned: r.planned, queued: r.queued } }, true);
    return { kind: 'remind', state: 'done', planned: r.planned, queued: r.queued };
  } catch (e) {
    const code = (e && e.code) || 'REMIND_KIND_FAILED';
    if (code !== 'FENCE_STALE') await save('remind', owner, a.fence, { errorCodes: [code] }, true).catch(x => { console.error('[aitrade] remind 收尾失败', code, x && x.message); });
    return { kind: 'remind', state: code === 'FENCE_STALE' ? 'stale' : 'failed', reason: code };
  }
}

// ---------- 扫描 kind ----------
// rules：[{ key, types:[...], produce({cfg}) → { candidates:[...] } 或 { code } }]
async function runScan(cfg, owner, deps, deadline, lim) {
  const rules = deps.rules || [];
  const a = await acquire('scan', owner);
  if (!a) return { kind: 'scan', state: 'skipped', reason: 'LEASED' };
  const interval = (Number(cfg.scanIntervalMinutes) || 5) * 60000;
  const due = deps.force || a.cursor || !a.lastStartedAt || Date.now() - Date.parse(a.lastStartedAt) >= interval;
  if (!due) { await save('scan', owner, a.fence, {}, true); return { kind: 'scan', state: 'skipped', reason: 'NOT_DUE' }; }
  if (!rules.length) {
    await save('scan', owner, a.fence, { errorCodes: ['RULES_NOT_READY'], lastStartedAt: store.iso() }, true);
    return { kind: 'scan', state: 'blocked', reason: 'RULES_NOT_READY' };
  }
  // 配置版本变了就从头扫（旧游标按旧口径产生）
  let cur = a.cursor && a.cursor.configRev === cfg.rev ? a.cursor
    : { rule: 0, after: null, seen: [], errors: [], startedAt: store.iso(), configRev: cfg.rev, testRunId: deps.testRunId || null };
  const keep = renewer('scan', owner, a.fence);
  let n = 0;
  try {
    const users = await activeUsers();
    while (cur.rule < rules.length) {
      if (Date.now() >= deadline || n >= lim.maxCases) {
        await save('scan', owner, a.fence, { cursor: cur, lastStartedAt: cur.startedAt }, true);
        return { kind: 'scan', state: 'partial', processed: n };
      }
      const r = rules[cur.rule];
      let p;
      let thrown = null;
      try { p = await r.produce({ cfg: cfg }); } catch (e) { thrown = e; p = { code: (e && typeof e.code === 'string' && e.code) || 'RULE_FAILED' }; }   // 2026-10-15 审核 8：抛错的原因码（e.code，没有就 RULE_FAILED）和错误类名写进运行记录，不再吞成同一个 RULE_FAILED
      if (!p || p.code || !Array.isArray(p.candidates)) {
        const code = (p && p.code) || 'RULE_BAD_OUTPUT';
        cur.errors.push(r.key + ':' + code);
        // 失败规则管的类型记进游标：收尾时这些类型的旧机会保持不动，其余规则的旧机会照常撤
        cur = Object.assign({}, cur, { rule: cur.rule + 1, after: null, failedTypes: (cur.failedTypes || []).concat(r.types || []),
          errorDetail: (cur.errorDetail || []).concat([{ rule: String(r.key), code: String(code), errName: thrown && thrown.name ? String(thrown.name) : null }]) });
        await keep({ cursor: cur });
        continue;
      }
      const list = p.candidates.slice().sort((x, y) => (sortKey(x) < sortKey(y) ? -1 : sortKey(x) > sortKey(y) ? 1 : 0)).filter(c => cur.after === null || sortKey(c) > cur.after);
      let i = 0;
      for (; i < list.length; i++) {
        if (Date.now() >= deadline || n >= lim.maxCases) break;
        const c = list[i];
        const u = await store.upsertCase(c, { cfg: cfg, users: users });
        if (u.taskIds && u.taskIds.length) await notify.enqueue(u.taskIds, cfg, { appid: deps.appid });
        cur = Object.assign({}, cur, { after: sortKey(c), seen: cur.seen.concat([u.caseId]) });
        n++;
        await keep(n % 10 === 0 ? { cursor: cur } : null);
      }
      if (i >= list.length) cur = Object.assign({}, cur, { rule: cur.rule + 1, after: null });
      await keep({ cursor: cur });
    }
    // 扫完：撤掉本轮没再出现的同类机会——只撤「本轮读成功的规则」管的类型；失败规则管的类型旧机会不动（2026-10-15 审核 8）。
    // 有错：不推水位、不写完成，记错并回 failed；没错：推水位。
    const failed = cur.failedTypes || [];
    const types = [].concat.apply([], rules.map(r => r.types || [])).filter((t, i, arr) => arr.indexOf(t) === i && failed.indexOf(t) < 0);
    let gone = 0;
    if (types.length) {
      const open = await openCases(types);
      for (const c of open) if (cur.seen.indexOf(c._id) < 0) { await store.expireCase(c._id, 'SCAN_GONE'); gone++; }
    }
    if (cur.errors.length) {
      await save('scan', owner, a.fence, { cursor: null, errorCodes: cur.errors, errorDetail: cur.errorDetail || [], lastStartedAt: cur.startedAt, counts: { cases: cur.seen.length, expired: gone } }, true);
      return { kind: 'scan', state: 'failed', reason: cur.errors[0], processed: n, expired: gone };
    }
    await save('scan', owner, a.fence, { cursor: null, errorCodes: [], watermark: cur.startedAt, lastStartedAt: cur.startedAt, lastCompletedAt: store.iso(),
      counts: { cases: cur.seen.length, expired: gone }, testRunId: cur.testRunId }, true);
    return { kind: 'scan', state: 'completed', processed: n, expired: gone };
  } catch (e) {
    const code = (e && e.code) || 'SCAN_KIND_FAILED';
    if (code !== 'FENCE_STALE') await save('scan', owner, a.fence, { cursor: cur, errorCodes: [code], lastStartedAt: cur.startedAt }, true).catch(x => { console.error('[aitrade] scan 收尾失败', code, x && x.message); });
    return { kind: 'scan', state: code === 'FENCE_STALE' ? 'stale' : 'failed', reason: code, processed: n };
  }
}
async function openCases(types) {
  const C = store.trade('ai_trade_cases'), _ = require('wx-server-sdk').database().command;
  const out = []; let after = '';
  for (let i = 0; i < 100; i++) {
    const rows = (await C.where({ type: _.in(types), state: _.in(['open', 'deferred']), _id: _.gt(after) }).orderBy('_id', 'asc').limit(100).get()).data || [];
    out.push.apply(out, rows);
    if (rows.length < 100) return out;
    after = rows[rows.length - 1]._id;
  }
  throw new Error('CASES_OVER_LIMIT');
}

// 一次 tick：先过开关（原 AI 总开关、新配置、enabled），关着直接回、零写入；再按 kind 依次跑，到点不再领新作业
async function run(opts) {
  opts = opts || {};
  const lg = await cfgMod.legacyGate(null);
  if (lg) return { ok: true, data: { skipped: lg, processed: 0 }, completion: 'done' };
  const g = await cfgMod.tradeGate();
  if (g.code) return { ok: true, data: { skipped: g.code, processed: 0 }, completion: 'done' };
  if (g.cfg.enabled !== true) return { ok: true, data: { skipped: 'TRADE_OFF', processed: 0 }, completion: 'done' };
  const cfg = g.cfg, lim = limitsOf(cfg);
  const deadline = Date.now() + lim.budgetMs;
  const owner = opts.owner;
  const kinds = opts.kinds || ['send', 'scan', 'remind'];
  const out = [];
  for (const k of kinds) {
    if (Date.now() >= deadline) { out.push({ kind: k, state: 'skipped', reason: 'BUDGET_SPENT' }); continue; }
    try { out.push(k === 'send' ? await runSend(cfg, owner, opts, deadline, lim) : k === 'remind' ? await runRemind(cfg, owner, opts, deadline) : await runScan(cfg, owner, opts, deadline, lim)); }
    catch (e) { console.error('[aitrade] ' + k + ' kind 抛出', (e && e.code) || '', e && e.message); out.push({ kind: k, state: 'failed', reason: 'KIND_THREW' }); }   // 一个 kind 抛错不拖死另一个（线上 2026-10-12：send 的 acquire 抛错使 scan 轮不到）
  }
  // J05：规格低于阈值提醒随每次定时扫描顺带跑（不占 kinds 名额；失败只记不拖别的）
  let watch = null;
  if (!opts.kinds && Date.now() < deadline) { try { watch = await require('./watch').scan(cfg, { users: opts.users }); } catch (e) { console.error('[aitrade] watch 抛出', e && e.message); watch = { failed: true }; } }
  return { ok: true, data: watch ? { kinds: out, watch: watch } : { kinds: out }, completion: 'done' };
}
module.exports = { run: run, acquire: acquire, save: save, limitsOf: limitsOf, runId: runId, LEASE_MS: LEASE_MS, CAP: CAP };
