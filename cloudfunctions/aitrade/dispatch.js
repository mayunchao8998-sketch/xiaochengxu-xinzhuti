// AI 贸易 · 领导／运维派单与处理结果（问 10-29 审核记录「领导打开这个页面以后，应该是上对应的人去处理」）
// 一、派单：非决定任务里的库存核实（库管）与询价（采购），公司决策领导和运维打开时可以把任务派给该岗位的在岗人员。
//   写入仍走原有 tradeAssign（令牌＋事务里再核），本文件只负责「详情里发令牌、列候选」；公司决策领导只读看、不代办，运维可代办（原有 proxyOk）。
// 二、处理结果：任务已结束时给「处理人、处理结果、时间」，不让页面只剩一排灰按钮。
'use strict';
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const recipients = require('./recipients');
const gate = require('./gate');

const DISPATCH_KIND = { keeper: 'verify', purchase: 'quote' };   // 岗位 → 能派的任务类型；业务经理的核实归他本人的客户，客户任务是外部货主本人的事，都不派
const ROLE_NAME = { keeper: '库管', purchase: '采购', sales: '业务经理', boss: '领导', admin: '运维', guest: '客户' };
const SCOPE_OK = ['role:keeper', 'role:purchase'];
const OUTCOME_CN = { stock_verified: '已核对', discrepancy: '有差异', unverifiable: '无法核实', materials_pending: '资料待补', quote_confirmed: '已核报价', supply_unavailable: '暂无货源', terms_changed: '条件变化', need_clarification: '需要说明' };
const DECISION_CN = { approve: '已批准', reject: '已拒绝', defer: '已暂缓' };
const STATE_CN = { transferred: '已派出', superseded: '已被新版本取代', invalid: '已失效', decided: '已决定', done: '已反馈' };

// 公司决策领导（非单位领导、在名单里）或运维
function isLeader(actor, cfg) {
  const resp = (cfg && cfg.responsibility) || {};
  return !!actor && (actor.role === 'admin' || (actor.role === 'boss' && !recipients.unitBoss(actor) && Array.isArray(resp.companyDeciders) && resp.companyDeciders.indexOf(actor.userId) >= 0));
}
// 这张任务属于「能派」的那一类（库管的库存核实、采购的询价，收件范围是岗位范围）
function dispatchable(task) {
  return !!task && typeof task.userId === 'string' && !!task.userId && DISPATCH_KIND[task.role] === task.taskKind && SCOPE_OK.indexOf(task.recipientScope) >= 0 && typeof task.state === 'string';
}
// 公司决策领导只读看别人的这类任务（不代办）；运维走 store 里原有的代点
function peekOk(actor, task, cfg) { return !!actor && actor.role === 'boss' && isLeader(actor, cfg) && dispatchable(task); }
function peekAs(task) { return { userId: task.userId, currentOpenid: '', role: task.role, orgUnit: typeof task.recipientOrgUnit === 'string' ? task.recipientOrgUnit : '', companyKey: '', allowedOwnerIds: [], scopeKey: task.recipientScope, preview: false }; }

const nameOf = (u, role) => String((u && (u.name || u.nickName)) || ROLE_NAME[role] || '').slice(0, 20);
const bjStamp = iso => { const t = Date.parse(iso || ''); return isFinite(t) ? new Date(t + 8 * 3600e3).toISOString().slice(5, 16).replace('T', ' ') : ''; };
async function userOf(id) { if (typeof id !== 'string' || !id) return null; try { return await store.biz.findOne('users', { _id: id }); } catch (e) { return null; } }

// 派单：令牌＋候选。open＝任务在办且版本没过期；本人（任务绑定人自己）不出
async function dispatchView(actor, task, cs, open, cfg) {
  if (!isLeader(actor, cfg) || !dispatchable(task) || task.userId === actor.userId) return null;
  const cur = await userOf(task.userId);
  const out = { fromName: nameOf(cur, task.role), role: ROLE_NAME[task.role], targets: [], token: null, noTarget: false };
  if (!open) return out;
  const K = store.trade('ai_trade_tasks');
  const busy = {};   // 同一案例上已经有同类在办任务的人，转过去会被拒（TARGET_ALREADY_HAS_TASK），不列
  for (const oid of (cs.taskIds || [])) {
    if (oid === task._id) continue;
    const o = await store.getDoc(K, oid).catch(() => null);
    if (o && !o.docKind && o.taskKind === task.taskKind && store.OPEN_TASK.indexOf(o.state) >= 0) busy[o.userId] = true;
  }
  const gateOn = await gate.newGateOn(store.biz);
  const cand = [];
  for (const r of (task.role === 'keeper' ? ['keeper', 'settle'] : [task.role])) {
    const rows = await store.biz.page('users', { status: 'active', role: r }, null, 100);
    rows.forEach(u => { if (u && typeof u._id === 'string' && !cand.some(o => o._id === u._id)) cand.push(u); });
  }
  cand.sort((x, y) => (x._id < y._id ? -1 : x._id > y._id ? 1 : 0));
  const pool = cand.filter(u => u._id !== task.userId && !busy[u._id] && recipients.valid(u, task.role, task.taskKind, gateOn)
    && store.scopeOk({ recipientScope: recipients.scopeOf(u), recipientOrgUnit: recipients.orgOf(u) }, cs, { role: recipients.roleOf(u), scopeKey: recipients.scopeOf(u), orgUnit: recipients.orgOf(u) })).slice(0, 20);
  out.targets = pool.map(u => ({ id: u._id, name: nameOf(u, task.role) }));
  out.noTarget = !pool.length;
  const tk = token.issue(actor, { action: 'tradeAssign', targetKind: 'task', targetId: task._id, rev: task.rev, caseRev: cs.rev, version: cs.currentVersion, generation: task.generation || 0 });
  out.token = { action: 'tradeAssign', actionToken: tk.actionToken, bizKey: tk.bizKey };
  return out;
}

// 处理结果：已结束的任务给处理人、结果、时间；在办但是别人派来的任务给「已派给谁、什么时候」
async function handledOf(task, cs) {
  if (!task) return null;
  const finished = ['decided', 'done', 'transferred', 'superseded', 'invalid'].indexOf(task.state) >= 0;
  if (!finished) {
    if (!task.assignedFrom) return null;
    const holder = await userOf(task.userId);
    const fb = await store.getDoc(store.trade('ai_trade_feedback'), ids.sha('feedback', task.assignedFrom, 'assign', task.generation)).catch(() => null);
    const by = await userOf(fb && fb.actorUserId);
    return { kind: 'dispatched', label: '已派给', toName: nameOf(holder, task.role), toRole: ROLE_NAME[task.role] || '', byName: by ? nameOf(by, by.role) : '', at: bjStamp((fb && fb.createdAt) || task.createdAt) };
  }
  const out = { kind: task.state, label: STATE_CN[task.state] || '已结束', who: '', whoRole: '', outcome: '', diffMilli: null, reason: '', at: bjStamp(task.updatedAt), toName: '', onBehalf: '' };
  if (task.state === 'transferred') {
    const nt = task.transferredTo ? await store.getDoc(store.trade('ai_trade_tasks'), task.transferredTo).catch(() => null) : null;
    const tu = nt ? await userOf(nt.userId) : null;
    const fb = await store.getDoc(store.trade('ai_trade_feedback'), ids.sha('feedback', task._id, 'assign', nt ? nt.generation : 0)).catch(() => null);
    const by = await userOf(fb && fb.actorUserId);
    out.toName = nameOf(tu, task.role); out.who = by ? nameOf(by, by.role) : ''; out.whoRole = by ? (ROLE_NAME[by.role] || '') : ''; out.at = bjStamp((fb && fb.createdAt) || task.updatedAt);
    return out;
  }
  if (task.state === 'decided') {
    const d = (cs && cs.decision) || {};
    const u = await userOf(d.actorUserId || d.byUserId);
    out.who = nameOf(u, 'boss'); out.whoRole = ROLE_NAME[(u && u.role) || 'boss'] || ''; out.outcome = DECISION_CN[d.decision] || ''; out.at = bjStamp(d.at) || out.at;
    return out;
  }
  if (task.state === 'done') {
    const fb = await store.getDoc(store.trade('ai_trade_feedback'), ids.sha('feedback', task._id, task.rev - 1)).catch(() => null);
    const sr = (fb && fb.structuredResult) || {};
    const u = await userOf((fb && fb.actorUserId) || task.userId);
    out.who = nameOf(u, task.role); out.whoRole = ROLE_NAME[(u && u.role) || task.role] || '';
    out.outcome = OUTCOME_CN[sr.outcome] || OUTCOME_CN[(task.result || {}).outcome] || '';
    out.diffMilli = sr.details && Number.isInteger(sr.details.diffMilli) ? sr.details.diffMilli : null;
    out.reason = (fb && typeof fb.reason === 'string') ? fb.reason.slice(0, 200) : '';
    if (fb && fb.onBehalfOfUserId) out.onBehalf = nameOf(await userOf(fb.onBehalfOfUserId), task.role);
    out.at = bjStamp((fb && fb.createdAt) || task.updatedAt);
  }
  return out;
}

module.exports = { isLeader: isLeader, dispatchable: dispatchable, peekOk: peekOk, peekAs: peekAs, dispatchView: dispatchView, handledOf: handledOf };
