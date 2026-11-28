// AI 贸易 · 存储边界（手册 02 §2）：新集合只经白名单取，业务集合只读，调用方（含 event）选不了别的集合。
'use strict';
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

// 2026-10-04 待办：T08（ai_trade_results 回核结果集合）
const TRADE_COLLS = ['ai_trade_config', 'ai_trade_cases', 'ai_trade_versions', 'ai_trade_tasks', 'ai_trade_feedback', 'ai_trade_requests',
  'ai_trade_outbox', 'ai_trade_runs', 'ai_trade_audit', 'ai_trade_demand', 'ai_trade_quotes', 'ai_trade_results', 'ai_trade_watchnotes'];
const BIZ_READ = ['users', 'aiconfig', 'switches', 'orders', 'plans', 'prices', 'millstock', 'weekly_report_snap', 'cust_credit_ledger', 'ai_remind_pref'];   // 2026-10-16 后两个只给 remind.js 读（G22～G29 趋势提醒）；2026-10-18 问085 ai_remind_pref 只给 notify.processOne 读本人提醒偏好
const has = (arr, n) => typeof n === 'string' && arr.indexOf(n) >= 0;

function trade(name) {
  if (!has(TRADE_COLLS, name)) throw new Error('STORE_DENIED: ' + String(name));
  return db.collection(name);
}
function bizCol(name) {
  if (!has(BIZ_READ, name)) throw new Error('STORE_READ_DENIED: ' + String(name));
  return db.collection(name);
}
// 业务集合只暴露读：没有 add / update / set / remove / collection / db / runTransaction
// 翻页读完（_id 升序游标，每页 100）：读不完（超过 maxPages 页）返回 more:true，调用方要如实处理，不当没有
async function readAllPages(col, where, maxPages) {
  const _ = db.command, rows = [];
  let after = null, more = false;
  for (let i = 0; ; i++) {
    if (i >= (maxPages || 50)) { more = true; break; }
    const w = Object.assign({}, where || {});
    if (after) w._id = _.gt(after);
    const r = await col.where(w).orderBy('_id', 'asc').limit(100).get();
    const page = (r && r.data) || [];
    page.forEach(x => rows.push(x));
    if (page.length < 100) break;
    after = page[page.length - 1]._id;
    if (typeof after !== 'string' || !after) { more = true; break; }
  }
  return { rows: rows, more: more };
}
// 北京日 day（YYYY-MM-DD）当天 0 点对应的 ISO 串：outbox／通知的 createdAt 是 ISO（UTC），字符串比较即可
function dayStartIso(day) { return new Date(Date.parse(day + 'T00:00:00+08:00')).toISOString(); }
const biz = {
  async list(name, where, limit) {
    const r = await bizCol(name).where(where || {}).limit(Math.min(Math.max(Number(limit) || 20, 1), 100)).get();
    return (r && r.data) || [];
  },
  async findOne(name, where) { return (await biz.list(name, where, 1))[0] || null; },
  // _id 稳定游标翻页（T02）：首页不加 _id 条件（非字符串 _id 也能被读到、被拒），之后只取 _id > after，按 _id 升序
  async page(name, where, after, limit) {
    const _ = db.command;
    const w = Object.assign({}, where || {});
    if (after) w._id = _.gt(after);
    const r = await bizCol(name).where(w).orderBy('_id', 'asc').limit(Math.min(Math.max(Number(limit) || 100, 1), 100)).get();
    return (r && r.data) || [];
  },
  async count(name, where) { const r = await bizCol(name).where(where || {}).count(); return Number(r && r.total); }
};

// ───────── T03：事务、版本、个人任务、请求幂等、审计（02 §2 §5）─────────
// 真机事务里只能按 _id 读写，所以全部用确定性 ID、只走 doc()；case 上记 taskIds，事务里逐个按 _id 取，不在事务里按条件查。
const ids = require('./ids');
const recipients = require('./recipients');
const gate = require('./gate');
const { Rej, rejected, unknown } = require('./errors');
const CLOSED = ['expired', 'closed'];                 // 本轮结束：再触发才进下一轮 episode
const OPEN_TASK = ['open', 'read', 'unassigned'];
const PRIORITY = ['important', 'ordinary', 'watch'];   // 03 §2 priorityClass
const iso = () => new Date(Date.now()).toISOString();
const isMissingDoc = e => /document.*(does not exist|not exist)/i.test(String(e && (e.errMsg || e.message)));
async function getDoc(c, id) {
  try { const r = await c.doc(id).get(); return (r && r.data) || null; } catch (e) { if (isMissingDoc(e)) return null; throw e; }
}
const strip = o => { const x = Object.assign({}, o); delete x._id; return x; };
// 事务回调只拿得到新集合白名单
// 10-09 §三：另给一个只能 add、且件号必须以 rv_ai_ 开头的 reqVerify 窄口（AI 结果未明转运维核实，件与请求日志占位同一事务）
function tx(fn) {
  return db.runTransaction(async t => fn({ trade: n => { if (!has(TRADE_COLLS, n)) throw new Error('STORE_DENIED: ' + String(n)); return t.collection(n); },
    reqVerify: () => ({ add: a => { if (!a || !a.data || typeof a.data._id !== 'string' || a.data._id.indexOf('rv_ai_') !== 0) throw new Error('STORE_DENIED: reqVerify'); return t.collection('reqVerify').add(a); } }),
    // 10-10 A 路：事务里按 _id 只读业务集合（安排核实提交时重核目标人资格）；不给写
    bizDoc: async (n, id) => { if (!has(BIZ_READ, n)) throw new Error('STORE_READ_DENIED: ' + String(n)); return getDoc(t.collection(n), id); } }));
}
// 事务冲突有界重试 3 次；明确拒绝、需回放的不重试
async function txRetry(fn) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await tx(fn); } catch (e) { if (e instanceof Rej || (e && e.__replay)) throw e; last = e; }
  }
  throw last;
}

// 规则候选 → case / 不可变版本 / 每人任务。同 case 同重要事实（material）不新增；重要事实变才出新版本，旧版本不动。
// c：{ type, scopeKey, specKey, primaryBusinessRef, ownerScope, material, facts, scenarios, sourceManifest, calculationVersion, policyVersion, configRev, needs }
async function upsertCase(c, deps) {
  if (!c || typeof c.type !== 'string' || typeof c.scopeKey !== 'string' || !Array.isArray(c.needs) || PRIORITY.indexOf(c.priorityClass) < 0) throw new Error('CASE_INPUT_INVALID');
  const key = ep => ids.caseId(c.type, c.scopeKey, c.specKey || null, c.primaryBusinessRef || null, ep);
  const C0 = trade('ai_trade_cases');
  let ep = 1;
  for (; ep <= 50; ep++) { const d = await getDoc(C0, key(ep)); if (!d || CLOSED.indexOf(d.state) < 0) break; }
  if (ep > 50) throw new Error('EPISODE_OVERFLOW');
  const caseId = key(ep);
  const materialHash = ids.sha(c.material);
  const gateOn = deps && deps.gateOn !== undefined ? deps.gateOn : await gate.newGateOn(biz);   // 派发对象须过登录门槛（同 auth）；调用方没给就现读开关
  const who = recipients.resolve(c.needs, deps && deps.cfg, deps && deps.users, gateOn);
  return txRetry(async t => {
    const C = t.trade('ai_trade_cases'), K = t.trade('ai_trade_tasks');
    const cs = await getDoc(C, caseId);
    if (cs && CLOSED.indexOf(cs.state) >= 0) throw new Error('CASE_CLOSED_RACE');
    if (cs && cs.materialHash === materialHash) return { caseId: caseId, version: cs.currentVersion, unchanged: true };
    const now = iso(), version = cs ? cs.currentVersion + 1 : 1, rev = cs ? cs.rev + 1 : 1;
    await t.trade('ai_trade_versions').add({ data: { _id: ids.versionId(caseId, version), caseId: caseId, version: version, factHash: materialHash,
      calculationVersion: c.calculationVersion === undefined ? null : c.calculationVersion, policyVersion: c.policyVersion === undefined ? null : c.policyVersion,
      configRev: c.configRev === undefined ? null : c.configRev, sourceManifest: c.sourceManifest || [], facts: c.facts || null, scenarios: c.scenarios || [], createdAt: now } });
    // 转交过的沿用接手人（transfers：原任务 → 接手任务）
    const transfers = (cs && cs.transfers) || {};
    const want = who.map(w => {
      let g = { taskKind: w.taskKind, role: w.role, userId: w.userId, generation: 0 }, id = ids.taskId(caseId, g.taskKind, g.userId, 0), hop = 0;
      while (transfers[id] && hop++ < 20) { g = Object.assign({}, g, { userId: transfers[id].userId, generation: transfers[id].generation }); id = ids.taskId(caseId, g.taskKind, g.userId, g.generation); }
      const ru = (deps && deps.users || []).find(x => x && x._id === g.userId);
      return Object.assign(g, { _id: id, recipientScope: ru ? recipients.scopeOf(ru) : null, recipientOrgUnit: ru ? recipients.orgOf(ru) : null });
    });
    const prior = (cs && cs.taskIds) || [];
    const wantIds = want.map(w => w._id);
    for (const w of want) {
      const old = prior.indexOf(w._id) >= 0 ? await getDoc(K, w._id) : null;
      const st = w.userId ? 'open' : 'unassigned';
      // 审核返修二#9：收件人现在的范围/单位和任务落库时不一致 → 关掉旧任务不重开；一致则按当前身份刷新
      const moved = old && w.userId && (old.recipientScope !== w.recipientScope || (old.recipientOrgUnit || '') !== (w.recipientOrgUnit || ''));
      if (moved) { if (OPEN_TASK.indexOf(old.state) >= 0) await K.doc(w._id).update({ data: { state: 'invalid', rev: old.rev + 1, updatedAt: now } }); }
      else if (old) await K.doc(w._id).update({ data: { version: version, rev: old.rev + 1, state: st, priorityClass: c.priorityClass, readAt: null, result: null, recipientScope: w.recipientScope, recipientOrgUnit: w.recipientOrgUnit, updatedAt: now } });
      else await K.doc(w._id).set({ data: { caseId: caseId, version: version, taskKind: w.taskKind, userId: w.userId, role: w.role, scopeKey: c.scopeKey, recipientScope: w.recipientScope, recipientOrgUnit: w.recipientOrgUnit,
        type: c.type, priorityClass: c.priorityClass, generation: w.generation, rev: 1, state: st, readAt: null, result: null, linkedBusinessRefs: [], createdAt: now, updatedAt: now } });
    }
    for (const id of prior) {
      if (wantIds.indexOf(id) >= 0) continue;
      const old = await getDoc(K, id);
      if (old && OPEN_TASK.indexOf(old.state) >= 0) await K.doc(id).update({ data: { state: 'invalid', rev: old.rev + 1, updatedAt: now } });
    }
    await C.doc(caseId).set({ data: { caseKey: [c.type, c.scopeKey, c.specKey || null, c.primaryBusinessRef || null, ep], type: c.type, scopeKey: c.scopeKey,
      specKey: c.specKey || null, primaryBusinessRef: c.primaryBusinessRef || null, episode: ep, ownerScope: c.ownerScope || null,
      currentVersion: version, rev: rev, state: 'open', priorityClass: c.priorityClass, materialHash: materialHash, nextReviewAt: null, decision: null,
      taskIds: prior.concat(wantIds.filter(id => prior.indexOf(id) < 0)), transfers: transfers, assignSeq: (cs && cs.assignSeq) || 0,
      createdAt: cs ? cs.createdAt : now, updatedAt: now } });
    await t.trade('ai_trade_audit').add({ data: { _id: ids.sha('audit', caseId, rev), actorUserId: 'system', action: cs ? 'case.version' : 'case.create',
      objectRef: caseId, reqId: null, beforeRev: cs ? cs.rev : 0, afterRev: rev, result: 'done', factHash: materialHash, createdAt: now } });
    return { caseId: caseId, version: version, rev: rev, created: !cs, newVersion: !!cs, taskIds: wantIds };
  });
}

// 失效：case expired、未结任务 invalid（停提醒）；条件再出现时是新一轮
async function expireCase(caseId, reason) {
  return txRetry(async t => {
    const C = t.trade('ai_trade_cases'), K = t.trade('ai_trade_tasks');
    const cs = await getDoc(C, caseId);
    if (!cs) return { ok: false, code: 'CASE_NOT_FOUND' };
    if (CLOSED.indexOf(cs.state) >= 0) return { ok: true, again: true };
    const now = iso();
    for (const id of cs.taskIds || []) {
      const k = await getDoc(K, id);
      if (k && OPEN_TASK.indexOf(k.state) >= 0) await K.doc(id).update({ data: { state: 'invalid', rev: k.rev + 1, updatedAt: now } });
    }
    await C.doc(caseId).update({ data: { state: 'expired', rev: cs.rev + 1, expiredReason: String(reason || ''), updatedAt: now } });
    await t.trade('ai_trade_audit').add({ data: { _id: ids.sha('audit', caseId, cs.rev + 1), actorUserId: 'system', action: 'case.expire', objectRef: caseId,
      reqId: null, beforeRev: cs.rev, afterRev: cs.rev + 1, result: 'done', factHash: cs.materialHash, createdAt: now } });
    return { ok: true };
  });
}

// 写动作统一入口（02 §5）：先查同 reqId / 同 bizKey 的首次结果（同内容回放、不同内容拒），再验令牌 / 权限（verify），
// 然后登记意图（10-10 A 路：请求日志先落 completion:'pending'，带业务键＋载荷哈希——结果未明转运维核实时，服务端凭它封同一业务），
// 最后一个事务里再核一遍、写业务（body）＋请求结果＋审计；任一写失败整体不报完成。
const KEY_RE = /^[A-Za-z0-9_\-:.]{8,128}$/;
function replay(p, payloadHash) {
  if (p.completion === 'verify') return unknown('REQ_VERIFYING', '已转运维核实，等核实结果');   // 10-09 §三：转了运维核实的请求，结论只等运维判
  if (p.completion === 'rejected' && p.code === 'VOIDED') return Object.assign(rejected(p.code, p.msg), { again: true });   // 运维判了「没办」的占位：原请求再来照回「没有受理」
  if (p.payloadHash !== payloadHash) return rejected('REQUEST_PAYLOAD_CONFLICT', '同一请求编号内容不同');
  if (p.completion === 'done') return { ok: true, data: p.orig, completion: 'done', again: true };
  return Object.assign(rejected(p.code, p.msg), { again: true });
}
// 业务键那条已失效：运维判了「没办」（本条或它指向的请求条是 VOIDED）——同一业务可以重新提交
async function bizStale(R, b) {
  if (b.completion === 'rejected' && b.code === 'VOIDED') return true;
  if (b.completion !== 'verify') return false;
  const r = b.reqDocId ? await getDoc(R, b.reqDocId) : null;
  return !!r && r.completion === 'rejected' && r.code === 'VOIDED';
}
// → { p: 应回放的那条（请求条非 pending 优先，其次有效的业务条，最后本请求的 pending 意图）, b: 业务条原样（可能已失效）}
async function priorOf(R, rid, bid) {
  const r = await getDoc(R, rid);
  if (r && r.completion !== 'pending') return { p: r, b: null };
  const b = await getDoc(R, bid);
  const live = b && !(await bizStale(R, b)) ? b : null;
  return { p: live || r, b: b };
}
const pendingOk = (p, payloadHash) => p.completion === 'pending' && p.payloadHash === payloadHash;
async function runWrite(actor, action, ev, opts) {
  ev = ev || {};
  if (!KEY_RE.test(String(ev.reqId || '')) || !KEY_RE.test(String(ev.bizKey || ''))) return rejected('BAD_REQUEST', '缺少请求编号');
  const payloadHash = ids.sha(action, ev.bizKey, opts.payload);
  const rid = ids.requestId(actor.userId, action, ev.reqId), bid = ids.bizId(actor.userId, action, ev.bizKey);
  const R = trade('ai_trade_requests');
  let prior;
  try { prior = (await priorOf(R, rid, bid)).p; } catch (e) { return unknown('REQUEST_READ_FAILED'); }
  if (prior && !pendingOk(prior, payloadHash)) return replay(prior.completion === 'pending' ? Object.assign({}, prior, { completion: 'conflict' }) : prior, payloadHash);
  let claims;
  try { claims = await opts.verify(); } catch (e) { if (e instanceof Rej) return rejected(e.code, e.message, e.data); throw e; }
  const rec0 = { actorUserId: actor.userId, action: action, reqId: ev.reqId, bizKey: ev.bizKey, payloadHash: payloadHash };
  // 意图登记：事务里核没被转核实 / 没被同业务抢先，再落 pending；登记不上＝业务事务根本没开始，明确回「没提交成」
  try {
    await txRetry(async t => {
      const RT = t.trade('ai_trade_requests');
      const p1 = (await priorOf(RT, rid, bid)).p;
      if (p1 && !pendingOk(p1, payloadHash)) { const e = new Error('REPLAY'); e.__replay = p1.completion === 'pending' ? Object.assign({}, p1, { completion: 'conflict' }) : p1; throw e; }
      if (!p1) await RT.doc(rid).set({ data: Object.assign({ kind: 'req' }, rec0, { completion: 'pending', createdAt: iso() }) });
    });
  } catch (e) {
    if (e && e.__replay) return replay(e.__replay, payloadHash);
    console.error('[aitrade] intent', action, e && e.message);
    return rejected('REQUEST_NOT_STARTED', '没有提交成，请重试');
  }
  try {
    const data = await txRetry(async t => {
      const RT = t.trade('ai_trade_requests');
      const q = await priorOf(RT, rid, bid);
      if (q.p && !pendingOk(q.p, payloadHash)) { const e = new Error('REPLAY'); e.__replay = q.p.completion === 'pending' ? Object.assign({}, q.p, { completion: 'conflict' }) : q.p; throw e; }
      const res = await opts.body(t, claims);
      const now = iso();
      const rec = Object.assign({}, rec0, { completion: 'done', orig: res.data, createdAt: now });
      await RT.doc(rid).set({ data: Object.assign({ kind: 'req' }, rec) });   // 覆盖本请求的 pending 意图
      if (q.b) await RT.doc(bid).set({ data: Object.assign({ kind: 'biz', reqDocId: rid }, rec) });   // 已失效（判了没办）的业务条：覆盖
      else await RT.add({ data: Object.assign({ _id: bid, kind: 'biz', reqDocId: rid }, rec) });
      await t.trade('ai_trade_audit').add({ data: { _id: ids.sha('audit', rid), actorUserId: actor.userId, actorRole: actor.role, action: action, objectRef: res.audit.objectRef, reqId: ev.reqId,
        beforeRev: res.audit.beforeRev, afterRev: res.audit.afterRev, result: 'done', factHash: res.audit.factHash === undefined ? null : res.audit.factHash, createdAt: now } });
      return res.data;
    });
    return { ok: true, data: data, completion: 'done', again: false };
  } catch (e) {
    if (e && e.__replay) return replay(e.__replay, payloadHash);
    if (e instanceof Rej) {
      // 业务层拒绝也记下（tradeRequestStatus 能答「明确拒绝」）；记不上不影响「拒绝」本身
      try { await R.doc(rid).set({ data: { kind: 'req', actorUserId: actor.userId, action: action, reqId: ev.reqId, bizKey: ev.bizKey, payloadHash: payloadHash,
        completion: 'rejected', code: e.code, msg: e.message, createdAt: iso() } }); } catch (e2) { /* 不吞拒绝 */ }
      return rejected(e.code, e.message, e.data);
    }
    console.error('[aitrade] write', action, e && e.message);
    return unknown('WRITE_UNCONFIRMED');
  }
}
// 只查本人该动作；查不到 / 读失败都是 unknown，不轻判未受理
async function requestStatus(actor, action, reqId) {
  if (!KEY_RE.test(String(reqId || '')) || typeof action !== 'string') return rejected('BAD_REQUEST', '缺少请求编号');
  let d;
  try { d = await getDoc(trade('ai_trade_requests'), ids.requestId(actor.userId, action, reqId)); } catch (e) { return unknown('REQUEST_READ_FAILED'); }
  if (!d || d.kind !== 'req' || d.actorUserId !== actor.userId || d.action !== action) return unknown('REQUEST_NOT_FOUND', '没有查到这次提交');
  if (d.completion === 'done') return { ok: true, data: d.orig, completion: 'done' };
  if (d.completion === 'verify') return unknown('REQ_VERIFYING', '已转运维核实，等核实结果');
  if (d.completion === 'pending') return unknown('REQUEST_PENDING', '这次提交结果未明');   // 10-10 A 路：只登记了意图，业务事务结果未知
  return rejected(d.code, d.msg);
}

// 读/写某条任务前的范围核对：收件人范围＋单位要和当前身份一致；公司（co:）/单位（unit:）范围的案例，客户与领导还要和案例范围一致
function scopeOk(task, cs, actor) {
  if (!task || task.recipientScope !== actor.scopeKey || (task.recipientOrgUnit || '') !== (actor.orgUnit || '')) return false;
  if (cs && typeof cs.scopeKey === 'string' && /^(co|unit):/.test(cs.scopeKey) && (actor.role === 'guest' || actor.role === 'boss') && cs.scopeKey !== actor.scopeKey) return false;
  return true;
}
// 问353（用户令「运维全部功能全部单位全部角色都可以使用」，承问349）：运维可替任何岗位的任务代点——公司领导、单位领导、业务/采购/库管，也含客户（guest）任务和 co:／unit: 范围；一律留痕（onBehalfOfUserId＋actorRole＝admin，即「运维代办」），只记不拦。
// proxyOk＝运维代点资格；ownerOk＝本人（人＋岗位＋范围都对）或运维代点；viewAs＝页面按谁的视角画（代点时按任务原岗位，令牌与写入仍用运维本人）
function proxyOk(actor, task) {
  if (!actor || actor.role !== 'admin' || !task || typeof task.role !== 'string' || !task.role || typeof task.userId !== 'string' || !task.userId) return false;
  return typeof task.recipientScope === 'string' && task.recipientScope !== 'revoked';   // 已撤销的任务没有归属范围，无从代点；其余岗位、范围一概可代
}
function ownerOk(actor, task) { return !!task && ((task.userId === actor.userId && task.role === actor.role && scopeOk(task, null, actor)) || proxyOk(actor, task)); }
function viewAs(actor, task) {
  if (!task || (task.userId === actor.userId && task.role === actor.role) || !proxyOk(actor, task)) return actor;
  return { userId: task.userId, currentOpenid: '', role: task.role, orgUnit: typeof task.recipientOrgUnit === 'string' ? task.recipientOrgUnit : '', companyKey: typeof task.recipientScope === 'string' && task.recipientScope.indexOf('co:') === 0 ? task.recipientScope.slice(3) : '', allowedOwnerIds: [], scopeKey: task.recipientScope, preview: false };
}
// 代点业务经理的任务时，名下计划按绑定人的 openid 认：只读用户档案，读不到就留空（宁可看不到也不放大）
async function withOpenid(va, actor) {
  if (!va || va === actor || va.role !== 'sales') return va;
  try { const u = await biz.findOne('users', { _id: va.userId }); va.currentOpenid = u && typeof u._openid === 'string' ? u._openid : ''; } catch (e) { va.currentOpenid = ''; }
  return va;
}
// update 写入值里的普通对象（lease / cursor / counts / result / decision 等）一律包 _.set 整体替换：
// 云库 doc().update 会把嵌套对象拍平成点路径 $set，父字段现值为 null 时 Mongo 报 Cannot create field，且旧子键会残留（2026-10-12 线上 aitrade 定时 RUN_* 卡死的根因）
function whole(data) {
  const out = {};
  Object.keys(data).forEach(k => {
    const v = data[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && Object.getPrototypeOf(v) === Object.prototype ? db.command.set(v) : v;
  });
  return out;
}
module.exports = { whole: whole, scopeOk: scopeOk, proxyOk: proxyOk, ownerOk: ownerOk, viewAs: viewAs, withOpenid: withOpenid, trade: trade, biz: biz, TRADE_COLLS: TRADE_COLLS, BIZ_READ: BIZ_READ,
  getDoc: getDoc, strip: strip, bizStale: bizStale, txRetry: txRetry, upsertCase: upsertCase, expireCase: expireCase, runWrite: runWrite, requestStatus: requestStatus,
  OPEN_TASK: OPEN_TASK, CLOSED: CLOSED, PRIORITY: PRIORITY, iso: iso, readAllPages: readAllPages, dayStartIso: dayStartIso, db: db };
