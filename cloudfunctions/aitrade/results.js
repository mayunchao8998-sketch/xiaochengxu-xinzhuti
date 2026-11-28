// AI 贸易 · 结果与进度（2026-10-04 待办：T08；02 §4 tradeResults）：按 caseId 给「我自己的任务＋我自己的反馈」；领导另给权限范围内的任务状态汇总（只有计数）。
// 先按本人＋岗位＋范围筛可见任务，再翻页；读失败明说，不回空列表 / 0；不收任意 where / 排序。
'use strict';
const cloud = require('wx-server-sdk');
const store = require('./store');
const { rejected } = require('./errors');
const view = require('./view');
const _ = cloud.database().command;

const CASE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CUR_U = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const STATES = ['open', 'read', 'waiting', 'decided', 'done', 'transferred', 'superseded', 'invalid'];
const OWN_CAP = 100;
const RES_BATCH = 20, SUM_CAP = 500;   // 2026-10-04 待办：T08 领导汇总的读上限；超限该部分置 unavailable，不返回少算的数
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function dec(s) {
  try { const o = JSON.parse(Buffer.from(String(s), 'base64url').toString('utf8')); return o && typeof o.u === 'string' && CUR_U.test(o.u) && typeof o.i === 'string' && o.i.length > 0 && o.i.length <= 128 ? o : null; } catch (e) { return null; }
}
const NOT_FOUND = () => rejected('CASE_NOT_FOUND', '没有找到这件事');

// 2026-10-04 待办：T07 执行结果块（22 §8）：不传 caseId ＝ 按岗位整表取（本人任务的最新结果；领导另给范围内汇总）。传了 caseId 走下面老路径，一字不动。
// 案例归属照老规矩按每个任务的案例校验，不过的丢掉不报错；本人超限报 LIST_READ_FAILED，领导汇总超限／读失败只置 unavailable，不给少算的数。
async function rollup(actor) {
  const K = store.trade('ai_trade_tasks'), RS = store.trade('ai_trade_results'), C = store.trade('ai_trade_cases');
  const scope = { recipientScope: actor.scopeKey, recipientOrgUnit: actor.orgUnit || '' };
  const casesOf = async rows => {
    const cids = rows.map(r => r.caseId).filter((x, i, a) => typeof x === 'string' && x && a.indexOf(x) === i), by = {};
    for (let i = 0; i < cids.length; i += RES_BATCH) ((await C.where({ _id: _.in(cids.slice(i, i + RES_BATCH)) }).get()).data || []).forEach(c => { by[c._id] = c; });
    return by;
  };
  try {
    const own = ((await K.where(Object.assign({ userId: actor.userId, role: actor.role }, scope)).limit(OWN_CAP + 1).get()).data || []);
    if (own.length > OWN_CAP) return { ok: false, code: 'LIST_READ_FAILED', msg: '内容过多，暂时无法读取', completion: 'unknown' };
    const byCase = await casesOf(own);
    const mine = own.filter(t => byCase[t.caseId] && store.scopeOk(t, byCase[t.caseId], actor));
    const myResults = [];
    for (let i = 0; i < mine.length; i += RES_BATCH) {   // 每批 20 个、按批串行；某个任务查询失败只把这一条标为不可用
      const got = await Promise.all(mine.slice(i, i + RES_BATCH).map(t => RS.where({ taskId: t._id }).orderBy('resultVer', 'desc').limit(1).get().then(x => ({ t: t, r: (x.data || [])[0] || null }), () => ({ t: t, r: { unavailable: true } }))));
      got.forEach(g => {
        if (!g.r) return;
        const base = { taskId: g.t._id, caseId: g.t.caseId, title: view.TYPE_LABEL[byCase[g.t.caseId].type] || '山晋智能体建议' };
        myResults.push(g.r.unavailable ? Object.assign(base, { unavailable: true }) : Object.assign(base, { resultVer: g.r.resultVer, asOf: g.r.asOf, quantityMilli: g.r.quantityMilli, pendingMilli: g.r.pendingMilli, partial: g.r.pendingMilli !== 0, paymentStage: g.r.paymentStage, at: g.r.createdAt }));
      });
    }
    let summary = null;
    if (actor.role === 'boss') {
      summary = {};
      let raw = null;
      try { raw = (await RS.where(scope).orderBy('resultVer', 'desc').limit(SUM_CAP + 1).get()).data || []; } catch (e) { console.error('[aitrade] results rollup summary', e && e.message); }
      if (raw === null || raw.length > SUM_CAP) summary.results = { unavailable: true };
      else {
        let ok = null;
        try { const bc = await casesOf(raw); ok = raw.filter(r => bc[r.caseId] && store.scopeOk(r, bc[r.caseId], actor)); } catch (e) { console.error('[aitrade] results rollup cases', e && e.message); }
        if (ok === null) summary.results = { unavailable: true };
        else {
          const m = {}; ok.forEach(r => { if (!m[r.taskId] || m[r.taskId].resultVer < r.resultVer) m[r.taskId] = r; });
          const all = Object.keys(m).map(k => m[k]);
          if (all.length) summary.results = { tasks: all.length, quantityMilli: all.reduce((a, r) => a + r.quantityMilli, 0), pendingMilli: all.reduce((a, r) => a + r.pendingMilli, 0),
            grossFen: all.some(r => !Number.isSafeInteger(r.grossFen)) ? null : all.reduce((a, r) => a + r.grossFen, 0), paymentStage: 'unknown' };
        }
      }
    }
    return { ok: true, data: { myResults: myResults, summary: summary } };
  } catch (e) {
    console.error('[aitrade] results rollup', e && e.message);
    return { ok: false, code: 'LIST_READ_FAILED', msg: '读取失败，请稍后再试', completion: 'unknown' };
  }
}

async function results(actor, ev) {
  ev = ev || {};
  if (ev.caseId === undefined) return rollup(actor);
  if (typeof ev.caseId !== 'string' || !CASE_RE.test(ev.caseId)) return rejected('BAD_REQUEST', '参数不完整');
  const limit = ev.limit === undefined ? 20 : ev.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) return rejected('BAD_REQUEST', '参数不完整');
  let cur = null;
  if (ev.cursor !== undefined && ev.cursor !== null) { cur = dec(ev.cursor); if (!cur) return rejected('BAD_REQUEST', '参数不完整'); }
  const K = store.trade('ai_trade_tasks');
  const F = store.trade('ai_trade_feedback');
  const scope = { caseId: ev.caseId, recipientScope: actor.scopeKey, recipientOrgUnit: actor.orgUnit || '' };
  const isBoss = actor.role === 'boss';
  try {
    const own = ((await K.where(Object.assign({ userId: actor.userId, role: actor.role }, scope)).limit(OWN_CAP + 1).get()).data || []);   // 收件范围＋单位已在 where 里按当前身份限定
    if (own.length > OWN_CAP) return { ok: false, code: 'LIST_READ_FAILED', msg: '内容过多，暂时无法读取', completion: 'unknown' };
    const cs = await store.getDoc(store.trade('ai_trade_cases'), ev.caseId);
    let summary = null;
    if (isBoss) {
      // 领导：范围内（同收件范围＋单位）所有任务只给各状态的数量，不带人、不带别人的反馈内容
      const byState = {}; let total = 0;
      for (const s of STATES) { const n = (await K.where(Object.assign({ state: s }, scope)).count()).total; if (n) byState[s] = n; total += n; }
      if (total) summary = { total: total, byState: byState };
    }
    if (!cs || (!own.length && !summary) || (own.length && !own.every(t => store.scopeOk(t, cs, actor))) || (!own.length && !store.scopeOk({ recipientScope: actor.scopeKey, recipientOrgUnit: actor.orgUnit || '' }, cs, actor))) return NOT_FOUND();
    const ids = own.map(t => t._id);
    // 2026-10-04 待办：T08 回核结果（reconcile 追加写入 ai_trade_results）：本人只拿本人任务的数量／待核／回款阶段，不带金额；领导只在汇总里拿合计，不带人
    const latest = rs => { const m = {}; rs.forEach(r => { if (!m[r.taskId] || m[r.taskId].resultVer < r.resultVer) m[r.taskId] = r; }); return Object.keys(m).map(k => m[k]); };
    const RS = store.trade('ai_trade_results');
    // 本人结果：每个任务单独取最新一版（任务数已有上限，不会因历史版本多而被截断）；领导汇总是跨人的合计，超限只把汇总结果置为 unavailable，其余字段照常返回
    let myResults = [];
    if (ids.length) {
      const got = [];
      for (let i = 0; i < ids.length; i += RES_BATCH) {   // 每批 20 个、按批串行；某个任务查询失败只把这一条标为不可用，其余照常
        got.push(...await Promise.all(ids.slice(i, i + RES_BATCH).map(id => RS.where({ taskId: id }).orderBy('resultVer', 'desc').limit(1).get().then(x => (x.data || [])[0] || null, () => ({ taskId: id, unavailable: true })))));
      }
      myResults = got.filter(Boolean).map(r => r.unavailable ? { taskId: r.taskId, unavailable: true } : ({ taskId: r.taskId, resultVer: r.resultVer, asOf: r.asOf, quantityMilli: r.quantityMilli, pendingMilli: r.pendingMilli, partial: r.pendingMilli !== 0, paymentStage: r.paymentStage, at: r.createdAt }));
    }
    if (isBoss && summary) {
      let raw = null;
      try { raw = (await RS.where(scope).orderBy('resultVer', 'desc').limit(SUM_CAP + 1).get()).data || []; } catch (e) { console.error('[aitrade] results summary', e && e.message); }   // 2026-10-04 审核：汇总查询抛错同超限，只置 unavailable，其余字段照常
      if (raw === null || raw.length > SUM_CAP) summary.results = { unavailable: true };   // 超限／读失败：不给少算的合计
      else {
        const all = latest(raw);
        if (all.length) summary.results = { tasks: all.length, quantityMilli: all.reduce((a, r) => a + r.quantityMilli, 0), pendingMilli: all.reduce((a, r) => a + r.pendingMilli, 0),
          grossFen: all.some(r => !Number.isSafeInteger(r.grossFen)) ? null : all.reduce((a, r) => a + r.grossFen, 0), paymentStage: 'unknown' };
      }
    }
    let rows = [];
    if (ids.length) {
      const base = { caseId: ev.caseId, actorUserId: actor.userId, taskId: _.in(ids) };
      const w = cur ? _.and([base, _.or([{ createdAt: _.lt(cur.u) }, { createdAt: cur.u, _id: _.lt(cur.i) }])]) : base;
      rows = (await F.where(w).orderBy('createdAt', 'desc').orderBy('_id', 'desc').limit(limit + 1).get()).data || [];
    }
    const more = rows.length > limit;
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return { ok: true, data: {
      caseId: ev.caseId, caseState: cs.state, version: cs.currentVersion,
      decision: cs.decision ? { decision: cs.decision.decision, at: cs.decision.at } : null, nextReviewAt: cs.nextReviewAt || null,
      myResults: myResults,
      myTasks: own.map(t => ({ taskId: t._id, taskKind: t.taskKind, state: t.state, version: t.version, updatedAt: t.updatedAt })),
      items: page.map(r => ({ feedbackId: r._id, taskId: r.taskId, action: r.action, decision: r.decision || null, reason: typeof r.reason === 'string' ? r.reason : null, at: r.createdAt })),
      nextCursor: more && last ? enc({ u: last.createdAt, i: last._id }) : null, summary: summary } };
  } catch (e) {
    console.error('[aitrade] results', e && e.message);
    return { ok: false, code: 'LIST_READ_FAILED', msg: '读取失败，请稍后再试', completion: 'unknown' };
  }
}
module.exports = { results: results };
