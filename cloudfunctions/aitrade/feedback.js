// AI 贸易 · 决定与转交（01 T03；02 §4 §5）。T03 先做：领导决定（批准 / 拒绝 / 暂缓，批准只批经营安排、不执行原业务审批）与转交 / 待分派。
// 核实反馈、单据关联在 T08。全部经 store.runWrite：同请求回放、令牌锁 bizKey、事务里再核 rev / 版本、写请求结果＋审计。
'use strict';
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const recipients = require('./recipients');
const gate = require('./gate');
const { Rej, rejected } = require('./errors');
const { bjDay, ymdOk } = require('./runtime/bjday.js');

const DECISIONS = { approve: 'approved', reject: 'rejected', defer: 'deferred' };
const isInt = x => Number.isInteger(x) && x >= 0;
const reasonOk = r => typeof r === 'string' && r.trim().length > 0 && r.length <= 200;
const dateOk = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && ymdOk(d);

function lockTo(actor, ev, action) {
  const c = token.verify(actor, ev.actionToken, action);
  if (c.targetKind !== 'task' || c.targetId !== ev.taskId) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
  if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
  return c;
}

async function decide(actor, ev, deps) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || !DECISIONS[ev.decision] || !isInt(ev.version) || !isInt(ev.expectedRev) || !isInt(ev.expectedCaseRev)) return rejected('BAD_REQUEST', '参数不完整');
  if (!reasonOk(ev.reason)) return rejected('REASON_REQUIRED', '请填写理由');
  if (ev.decision === 'defer' && !dateOk(ev.reviewAt)) return rejected('BAD_REVIEW_AT', '复查日期不对');
  if (ev.decision === 'approve' && (typeof ev.scenarioId !== 'string' || !ev.scenarioId)) return rejected('SCENARIO_REQUIRED', '请选择方案');
  const payload = { taskId: ev.taskId, version: ev.version, decision: ev.decision, scenarioId: ev.decision === 'approve' ? ev.scenarioId : null,
    reason: ev.reason, reviewAt: ev.decision === 'defer' ? ev.reviewAt : null };
  return store.runWrite(actor, 'tradeDecide', ev, {
    payload: payload,
    verify: async () => {
      if (ev.decision === 'defer' && !(ev.reviewAt > bjDay(Date.now()))) throw new Rej('BAD_REVIEW_AT', '复查日期要在今天之后');
      return lockTo(actor, ev, 'tradeDecide');
    },
    body: async (t, cl) => {
      const K = t.trade('ai_trade_tasks'), C = t.trade('ai_trade_cases');
      const task = await store.getDoc(K, ev.taskId);
      if (!task) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
      // 任务「原来给我」不等于现在有权：人、岗位、任务类型都要对得上
      if (!store.ownerOk(actor, task)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');   // 审核返修二#10：不是你的与不存在同一个回答；问163-2：运维可代点公司领导的决策任务
      if (task.taskKind !== 'decide') throw new Rej('TASK_NOT_YOURS', '这条任务不归你处理');
      // 2026-10-03 审核返修④：拍板时再核一次——仍在公司决策人名单里、且不是分公司/科室领导（名单改了或人调去单位，旧任务不能再拍）
      const resp = (deps && deps.cfg && deps.cfg.responsibility) || {};
      const proxy = store.proxyOk(actor, task) && !(task.userId === actor.userId && task.role === actor.role);   // 运维代点：核的是任务绑定人（仍须在决策人名单里），不是运维本人
      const holder = proxy ? store.viewAs(actor, task) : actor;
      if (recipients.unitBoss(holder) || !(Array.isArray(resp.companyDeciders) && resp.companyDeciders.indexOf(holder.userId) >= 0)) throw new Rej('TASK_NOT_YOURS', '这条任务不归你处理');
      const cs = await store.getDoc(C, task.caseId);
      if (!cs || cs.state !== 'open') throw new Rej('CASE_NOT_PENDING', '这条建议已经有决定了');
      if (!store.scopeOk(task, cs, holder)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
      if (store.OPEN_TASK.indexOf(task.state) < 0) throw new Rej('TASK_CLOSED', '这条任务已结束');
      const keep = { input: payload, currentVersion: cs.currentVersion };
      if (ev.version !== cs.currentVersion || cl.version !== cs.currentVersion) throw new Rej('STALE_ANALYSIS', '数据已更新，请看新版本', keep);
      if (ev.expectedRev !== task.rev || cl.rev !== task.rev || ev.expectedCaseRev !== cs.rev || cl.caseRev !== cs.rev) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', keep);
      if (ev.decision === 'approve') {
        const v = await store.getDoc(t.trade('ai_trade_versions'), ids.versionId(cs._id || task.caseId, cs.currentVersion));
        const sc = v ? (v.scenarios || []).find(s => s && s.id === ev.scenarioId) : null;
        if (!sc) throw new Rej('SCENARIO_INVALID', '方案不存在');
        if (Array.isArray(sc.missing) && sc.missing.length) throw new Rej('SCENARIO_INCOMPLETE', '这个方案还缺数据，补齐后再批准');   // 缺数据的方案不能批准（拒绝、暂缓仍可）
      }
      const now = store.iso(), caseRev = cs.rev + 1, st = DECISIONS[ev.decision];
      await C.doc(task.caseId).update({ data: store.whole({ state: st, rev: caseRev, nextReviewAt: payload.reviewAt,
        decision: Object.assign({ version: cs.currentVersion, decision: ev.decision, scenarioId: payload.scenarioId, byUserId: actor.userId, at: now }, proxy ? { actorUserId: actor.userId, actorRole: actor.role, onBehalfOfUserId: task.userId } : {}), updatedAt: now }) });
      await K.doc(task._id || ev.taskId).update({ data: store.whole({ state: 'decided', rev: task.rev + 1, result: { decision: ev.decision }, updatedAt: now }) });
      // 同 case 其他待决定任务同步失效（只有一条有效决定）
      for (const id of cs.taskIds || []) {
        if (id === ev.taskId) continue;
        const o = await store.getDoc(K, id);
        if (o && o.taskKind === 'decide' && store.OPEN_TASK.indexOf(o.state) >= 0) await K.doc(id).update({ data: { state: 'superseded', rev: o.rev + 1, updatedAt: now } });
        else if (o && o.slotId && store.OPEN_TASK.indexOf(o.state) >= 0) await K.doc(id).update({ data: { state: 'invalid', rev: o.rev + 1, updatedAt: now } });   // 10-09 §三：案例有决定＝关闭，未完成的核实子任务一并终止
      }
      await t.trade('ai_trade_feedback').add({ data: { _id: ids.sha('feedback', ev.taskId, caseRev), caseId: task.caseId, taskId: ev.taskId, version: cs.currentVersion,
        actorUserId: actor.userId, actorRole: actor.role, onBehalfOfUserId: proxy ? task.userId : null, action: 'tradeDecide', structuredResult: null, decision: ev.decision, scenarioId: payload.scenarioId, reviewAt: payload.reviewAt, reason: ev.reason, createdAt: now } });
      return { data: { caseId: task.caseId, taskId: ev.taskId, decision: ev.decision, caseState: st, caseRev: caseRev, version: cs.currentVersion },
        audit: { objectRef: task.caseId, beforeRev: cs.rev, afterRev: caseRev, factHash: cs.materialHash } };
    }
  });
}

// 转交 / 分派：公司决定人或 admin（技术分派）；目标须当前有效、同职责（客户须同公司）；不授予新业务权限
async function assign(actor, ev, deps) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || typeof ev.targetUserId !== 'string' || !ev.targetUserId || !isInt(ev.expectedRev)) return rejected('BAD_REQUEST', '参数不完整');
  if (!reasonOk(ev.reason)) return rejected('REASON_REQUIRED', '请填写理由');
  const payload = { taskId: ev.taskId, targetUserId: ev.targetUserId, reason: ev.reason };
  return store.runWrite(actor, 'tradeAssign', ev, {
    payload: payload,
    verify: async () => {
      const resp = (deps && deps.cfg && deps.cfg.responsibility) || {};
      const decider = actor.role === 'boss' && !recipients.unitBoss(actor) && Array.isArray(resp.companyDeciders) && resp.companyDeciders.indexOf(actor.userId) >= 0;   // 返修④：单位领导不算决策人
      if (!(decider || actor.role === 'admin')) throw new Rej('FORBIDDEN', '无权分派');
      const c = lockTo(actor, ev, 'tradeAssign');
      const task = await store.getDoc(store.trade('ai_trade_tasks'), ev.taskId);
      if (!task) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
      const cs0 = await store.getDoc(store.trade('ai_trade_cases'), task.caseId);
      // 审核定：分派人自己得看得到这条任务所在的案例（别家公司的决策人拿到 taskId 也分不了）；admin 做技术分派免这一条
      if (actor.role !== 'admin' && (!cs0 || !store.scopeOk({ recipientScope: actor.scopeKey, recipientOrgUnit: actor.orgUnit }, cs0, actor))) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
      const u = await store.biz.findOne('users', { _id: ev.targetUserId });
      const sameCo = task.role !== 'guest' || (u && task.scopeKey === 'co:' + u.companyKey);
      if (!u || !recipients.valid(u, task.role, task.taskKind, await gate.newGateOn(store.biz)) || !sameCo || ev.targetUserId === task.userId) throw new Rej('ASSIGN_TARGET_INVALID', '不能分给这个人');
      // 目标还得在该任务类型的名单里：决定任务→公司决策人名单（不论有没有现任人）。询价/库存核实按岗位（2026-10-12 用户令）：目标是该岗位的有效人员即可（上面 valid 已核岗位、状态），不再看采购/库管名单
      const pool = recipients.poolOf(task);
      const list = Array.isArray(resp[pool]) ? resp[pool] : [];
      if (pool && list.indexOf(ev.targetUserId) < 0) throw new Rej('ASSIGN_TARGET_INVALID', '不能分给这个人');
      // 审核返修二#8：目标人的收件范围必须读得到这个案例，否则会生成没人能读的搁浅任务
      const tgt = { role: recipients.roleOf(u), scopeKey: recipients.scopeOf(u), orgUnit: recipients.orgOf(u) };
      if (!store.scopeOk({ recipientScope: tgt.scopeKey, recipientOrgUnit: tgt.orgUnit }, cs0, tgt)) throw new Rej('ASSIGN_SCOPE_MISMATCH', '这个人看不到这条建议所在的范围');
      return c;
    },
    body: async (t, cl) => {
      const K = t.trade('ai_trade_tasks'), C = t.trade('ai_trade_cases');
      const task = await store.getDoc(K, ev.taskId);
      if (!task || store.OPEN_TASK.indexOf(task.state) < 0) throw new Rej('TASK_CLOSED', '这条任务已结束');
      if (ev.expectedRev !== task.rev || cl.rev !== task.rev) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', { input: payload });
      const cs = await store.getDoc(C, task.caseId);
      if (actor.role !== 'admin' && (!cs || !store.scopeOk({ recipientScope: actor.scopeKey, recipientOrgUnit: actor.orgUnit }, cs, actor))) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');   // 事务里再核一次
      if (!cs || store.CLOSED.indexOf(cs.state) >= 0) throw new Rej('CASE_NOT_PENDING', '这条建议已结束');
      const now = store.iso(), gen = (cs.assignSeq || 0) + 1;
      const tu = await store.biz.findOne('users', { _id: ev.targetUserId });
      if (!tu) throw new Rej('ASSIGN_TARGET_INVALID', '不能分给这个人');
      // 2026-10-12 Fable 复核：目标在这个案例上已经有同类（taskKind）在办的任务，转过去就会出现两张——拒绝，让他直接处理手上那张
      for (const oid of (cs.taskIds || [])) {
        if (oid === ev.taskId) continue;
        const o = await store.getDoc(K, oid);
        if (o && !o.docKind && o.userId === ev.targetUserId && o.taskKind === task.taskKind && store.OPEN_TASK.indexOf(o.state) >= 0) throw new Rej('TARGET_ALREADY_HAS_TASK', '对方在这条建议上已经有一张同类在办任务', { input: payload });
      }
      const nid = ids.taskId(task.caseId, task.taskKind, ev.targetUserId, gen);
      await K.doc(nid).set({ data: Object.assign({ caseId: task.caseId, version: cs.currentVersion, taskKind: task.taskKind, userId: ev.targetUserId, role: task.role, scopeKey: task.scopeKey, recipientScope: recipients.scopeOf(tu), recipientOrgUnit: recipients.orgOf(tu),
        type: task.type, priorityClass: task.priorityClass, generation: gen, rev: 1, state: 'open', readAt: null, result: null, linkedBusinessRefs: [], assignedFrom: ev.taskId, createdAt: now, updatedAt: now },
        task.slotId ? { verifyKind: task.verifyKind, slotId: task.slotId, round: task.round, parentTaskId: task.parentTaskId, note: task.note, reverifyReason: task.reverifyReason || null, openedBy: task.openedBy } : {}) });
      // 10-09 §三：安排核实的子任务改派——占位改指新任务（同案例同版同类仍只一张在办）
      if (task.slotId) { const sl = await store.getDoc(K, task.slotId); if (sl && sl.taskId === ev.taskId) await K.doc(task.slotId).update({ data: { taskId: nid, updatedAt: now } }); }
      // 10-10 A 路：核实子任务改派后旧接收人不能再看——收件范围改成 revoked（详情 / 列表 / 追问 / 结果都按收件范围核，对不上即读不到）
      await K.doc(ev.taskId).update({ data: Object.assign({ state: 'transferred', rev: task.rev + 1, transferredTo: nid, updatedAt: now },
        task.slotId ? { recipientScope: 'revoked', priorRecipientScope: task.recipientScope || null } : {}) });
      const transfers = Object.assign({}, cs.transfers || {}); transfers[ev.taskId] = { userId: ev.targetUserId, generation: gen };
      await C.doc(task.caseId).update({ data: store.whole({ rev: cs.rev + 1, assignSeq: gen, transfers: transfers, taskIds: (cs.taskIds || []).concat([nid]), updatedAt: now }) });
      await t.trade('ai_trade_feedback').add({ data: { _id: ids.sha('feedback', ev.taskId, 'assign', gen), caseId: task.caseId, taskId: ev.taskId, version: cs.currentVersion,
        actorUserId: actor.userId, action: 'tradeAssign', structuredResult: { targetTaskId: nid }, decision: null, reason: ev.reason, createdAt: now } });
      return { data: { taskId: nid, previousTaskId: ev.taskId, caseRev: cs.rev + 1 },
        audit: { objectRef: ev.taskId, beforeRev: task.rev, afterRev: task.rev + 1, factHash: cs.materialHash } };
    }
  });
}
module.exports = { decide: decide, assign: assign };
