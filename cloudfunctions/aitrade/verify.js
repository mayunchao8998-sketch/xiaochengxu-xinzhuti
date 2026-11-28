// AI 贸易 · 安排核实（Codex 10-09 §三 选 B）：公司决策领导在原案例下建一张 taskKind=verify 子任务给库管，只收集库存事实。
// 原决定任务不转交、不批准；不改库存 / 资金 / 价格。身份、公司、权限一律服务端重算。
// 防重两层：请求级走 runWrite（本人＋action＋reqId）；业务级对 caseId＋版本＋verifyKind 做事务唯一占位（同案例同版同类最多一张在办）。
// 占位、子任务、案例 taskIds、审计（runWrite 写）同一事务；通知在事务后，失败不撤任务，再点一次幂等补发。
// 另：tradeReqVerifyOpen——AI 写动作结果未明，转运维核实（复用 api 50b 工作流的 reqVerify 件，api 侧按来源 aitrade 走本库请求日志）。
'use strict';
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const recipients = require('./recipients');
const gate = require('./gate');
const notify = require('./notify');
const { Rej, rejected, unknown } = require('./errors');

const VERIFY_KIND = 'stock_fact';            // 本版只核库存数量、库龄、库管资料事实
const NOTE_MAX = 200;
const isInt = x => Number.isInteger(x) && x >= 0;
const noteOk = s => typeof s === 'string' && s.trim().length > 0 && s.length <= NOTE_MAX;
const slotIdOf = (caseId, version) => ids.sha('verifySlot', caseId, version, VERIFY_KIND);
const subIdOf = (slotId, round, userId) => ids.sha('verifyTask', slotId, round, userId);
// 候选目标的身份指纹：人＋收件范围＋单位。发起时服务端重算，对不上＝目标换了单位 / 岗位
const targetKey = u => ids.sha('verifyTarget', u._id, recipients.scopeOf(u), recipients.orgOf(u)).slice(0, 32);

// 发起人：公司决策领导（companyDeciders、非单位领导）；运维、单位领导不开放
function isDecider(actor, cfg) {
  const resp = (cfg && cfg.responsibility) || {};
  return actor.role === 'admin' || (actor.role === 'boss' && !recipients.unitBoss(actor) && Array.isArray(resp.companyDeciders) && resp.companyDeciders.indexOf(actor.userId) >= 0);   // 10-29 用户令：运维全部功能可用
}
// 目标能否读这个案例：同 tradeAssign 的判法（收件范围读得到案例所在范围）
function canRead(u, cs) {
  const tgt = { role: recipients.roleOf(u), scopeKey: recipients.scopeOf(u), orgUnit: recipients.orgOf(u) };
  return store.scopeOk({ recipientScope: tgt.scopeKey, recipientOrgUnit: tgt.orgUnit }, cs, tgt);
}
// 合格目标：当前所有有效的库管岗（按岗位，不读名单；roleOf 把 settle 算库管）、本来就读得到该案例。上限 20 人：最多读 20 个候选，防库管岗异常多时拖慢
async function targets(cs) {
  const gateOn = await gate.newGateOn(store.biz);
  const cand = [];
  for (const role of ['keeper', 'settle']) {
    const rows = await store.biz.page('users', { status: 'active', role: role }, null, 100);
    rows.forEach(u => { if (u && typeof u._id === 'string' && !cand.some(o => o._id === u._id)) cand.push(u); });
  }
  cand.sort((x, y) => (x._id < y._id ? -1 : x._id > y._id ? 1 : 0));
  // 先筛（在岗、登录门槛过得去、读得到案例）后截 20——不能先截再筛，否则前 20 里的无效人会把后面的有效人挤掉
  return cand.filter(u => u && recipients.valid(u, 'keeper', 'verify', gateOn) && canRead(u, cs)).slice(0, 20);
}
const nameOf = u => String((u && (u.name || u.nickName)) || '库管').slice(0, 20);

// 在办那件和这次提交是不是同一个请求内容（目标人、说明、重核原因）
const sameAsk = (cur, ev, re) => cur.userId === ev.targetUserId && (cur.note || '') === ev.note.trim() && (cur.reverifyReason || null) === (re ? ev.reason.trim() : null);
// 领导这条决定任务能不能发起（详情发令牌、写入前都用）
function leaderOk(actor, task, cs, cfg) {
  if (!task || !cs || task.taskKind !== 'decide' || !store.ownerOk(actor, task)) return false;
  const h = store.viewAs(actor, task);   // 运维代点：名单与范围按任务绑定的领导核，不按运维本人
  return isDecider(h, cfg) && store.scopeOk(task, cs, h);
}

async function open(actor, ev, deps) {
  ev = ev || {};
  const cfg = deps && deps.cfg;
  if (typeof ev.taskId !== 'string' || !isInt(ev.version) || !isInt(ev.expectedRev) || typeof ev.targetUserId !== 'string' || !ev.targetUserId || typeof ev.targetKey !== 'string') return rejected('BAD_REQUEST', '参数不完整');
  if (!noteOk(ev.note)) return rejected('NOTE_REQUIRED', '请填写核实说明');
  const re = ev.reverify === true;
  if (re && !noteOk(ev.reason)) return rejected('REASON_REQUIRED', '请填写重新核实的原因');
  if (!isDecider(actor, cfg)) return rejected('FORBIDDEN', '无权安排核实');
  // 10-10 A 路：目标、说明、重核原因都进载荷哈希——同 reqId / 同业务键改了内容明确拒（REQUEST_PAYLOAD_CONFLICT），不再悄悄回原件
  const payload = { taskId: ev.taskId, version: ev.version, verifyKind: VERIFY_KIND, reverify: re, targetUserId: ev.targetUserId, note: ev.note.trim(), reason: re ? ev.reason.trim() : null };
  const input = { taskId: ev.taskId, version: ev.version, targetUserId: ev.targetUserId, note: ev.note, reverify: re, reason: re ? ev.reason : null };
  const res = await store.runWrite(actor, 'tradeVerifyOpen', ev, {
    payload: payload,
    verify: async () => {
      const c = token.verify(actor, ev.actionToken, 'tradeVerifyOpen');
      if (c.targetKind !== 'task' || c.targetId !== ev.taskId) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
      const task = await store.getDoc(store.trade('ai_trade_tasks'), ev.taskId);
      const cs = task ? await store.getDoc(store.trade('ai_trade_cases'), task.caseId) : null;
      if (!leaderOk(actor, task, cs, cfg)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
      const pool = await targets(cs);
      if (!pool.length) throw new Rej('NO_VERIFY_TARGET', '现在没有在岗的库管，请先配置库管岗位人员', { input: input });
      const u = pool.filter(x => x._id === ev.targetUserId)[0];
      if (!u) throw new Rej('VERIFY_TARGET_INVALID', '这位库管现在不能安排', { input: input });
      if (targetKey(u) !== ev.targetKey) throw new Rej('VERIFY_TARGET_CHANGED', '这位库管的单位或岗位有变化，请刷新', { input: input });
      return c;
    },
    body: async (t, cl) => {
      const K = t.trade('ai_trade_tasks'), C = t.trade('ai_trade_cases');
      const task = await store.getDoc(K, ev.taskId);
      const cs = task ? await store.getDoc(C, task.caseId) : null;
      if (!leaderOk(actor, task, cs, cfg)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');
      const keep = { input: input, currentVersion: cs.currentVersion };
      if (cs.state !== 'open') throw new Rej('CASE_NOT_PENDING', '这条建议已经有决定了', keep);
      if (store.OPEN_TASK.indexOf(task.state) < 0) throw new Rej('TASK_CLOSED', '这条任务已结束', keep);
      if (ev.version !== cs.currentVersion || cl.version !== cs.currentVersion || task.version !== cs.currentVersion) throw new Rej('STALE_ANALYSIS', '数据已更新，请看新版本', keep);
      if (ev.expectedRev !== task.rev || cl.rev !== task.rev) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', keep);
      const slotId = slotIdOf(task.caseId, cs.currentVersion);
      const slot = await store.getDoc(K, slotId);
      const cur = slot && slot.taskId ? await store.getDoc(K, slot.taskId) : null;
      const round = slot ? slot.round : 0;
      // 已有在办的：内容相同（目标、说明、重核原因）回这一件；内容不同明确拒（改目标走改派），不悄悄当成功
      if (cur && store.OPEN_TASK.indexOf(cur.state) >= 0) {
        if (!sameAsk(cur, ev, re)) throw new Rej('VERIFY_OPEN_DIFFERENT', '这条已安排核实，内容不同；改人请用改派', { input: input, currentVersion: cs.currentVersion, taskId: slot.taskId });
        return { data: { caseId: task.caseId, taskId: slot.taskId, round: round, existing: true },
          audit: { objectRef: slotId, beforeRev: round, afterRev: round, factHash: cs.materialHash } };
      }
      if (slot && !re) throw new Rej('VERIFY_ROUND_DONE', '这一轮核实已结束，如需再核请选重新核实', { input: input, currentVersion: cs.currentVersion, round: round });
      if (!slot && re) throw new Rej('VERIFY_NOT_STARTED', '还没有核实过', keep);
      if (cl.generation !== round) throw new Rej('REV_CONFLICT', '内容已变化，请刷新', keep);   // 轮次只认服务端：令牌锁当时的轮次
      // 10-10 A 路：提交时在事务里重读目标人，重核资格（停用 / 换单位换岗 / 离开库管岗 / 读不到案例）——事务前那次只算预检
      const u = await t.bizDoc('users', ev.targetUserId);
      if (!u || !recipients.valid(u, 'keeper', 'verify', await gate.newGateOn(store.biz)) || !canRead(u, cs)) throw new Rej('VERIFY_TARGET_INVALID', '这位库管现在不能安排', { input: input });
      if (targetKey(u) !== ev.targetKey) throw new Rej('VERIFY_TARGET_CHANGED', '这位库管的单位或岗位有变化，请刷新', { input: input });
      const now = store.iso(), next = round + 1;
      const sid = subIdOf(slotId, next, u._id);
      await K.doc(slotId).set({ data: { docKind: 'verifySlot', caseId: task.caseId, version: cs.currentVersion, verifyKind: VERIFY_KIND, round: next, taskId: sid,
        createdBy: slot ? slot.createdBy : actor.userId, createdAt: slot ? slot.createdAt : now, updatedAt: now } });
      await K.doc(sid).set({ data: { caseId: task.caseId, version: cs.currentVersion, taskKind: 'verify', verifyKind: VERIFY_KIND, slotId: slotId, round: next, parentTaskId: ev.taskId,
        note: ev.note.trim(), reverifyReason: re ? ev.reason.trim() : null, openedBy: actor.userId, openedByRole: actor.role, onBehalfOfUserId: task.userId !== actor.userId ? task.userId : null,
        userId: u._id, role: 'keeper', scopeKey: cs.scopeKey, recipientScope: recipients.scopeOf(u), recipientOrgUnit: recipients.orgOf(u), type: cs.type,
        priorityClass: cs.priorityClass === 'important' ? 'important' : 'ordinary', generation: 0, rev: 1, state: 'open', readAt: null, result: null, linkedBusinessRefs: [], createdAt: now, updatedAt: now } });
      // 子任务挂进案例 taskIds（案例 rev 不动：领导手上的决定令牌不因安排核实失效）
      await C.doc(task.caseId).update({ data: { taskIds: (cs.taskIds || []).concat([sid]), updatedAt: now } });
      await t.trade('ai_trade_feedback').add({ data: { _id: ids.sha('feedback', ev.taskId, 'verifyOpen', slotId, next), caseId: task.caseId, taskId: ev.taskId, version: cs.currentVersion,
        actorUserId: actor.userId, action: 'tradeVerifyOpen', structuredResult: { verifyKind: VERIFY_KIND, round: next, targetTaskId: sid }, decision: null, reason: re ? ev.reason.trim() : null, createdAt: now } });
      return { data: { caseId: task.caseId, taskId: sid, round: next, existing: false },
        audit: { objectRef: slotId, beforeRev: round, afterRev: next, factHash: cs.materialHash } };
    }
  });
  // 事务后补通知：失败不撤任务；回放 / 已有件也再入一次（出站 ID 确定，等于幂等补发）
  if (res && res.ok && res.data && res.data.taskId) {
    try { res.data.notify = (await (deps && deps.enqueue || notify.enqueue)([res.data.taskId], cfg)).map(x => x.state); }
    catch (e) { console.error('[aitrade] verifyOpen notify', e && e.message); res.data.notify = 'failed'; }
  }
  return res;
}

// 领导详情：可发起（令牌＋候选）与跟踪（核实中 → 已反馈）
const OUTCOME_CN = { stock_verified: '已核对', discrepancy: '有差异', unverifiable: '无法核实' };
async function leaderView(actor, task, cs, cfg, canWrite) {
  if (!leaderOk(actor, task, cs, cfg)) return null;
  const K = store.trade('ai_trade_tasks');
  const slot = await store.getDoc(K, slotIdOf(task.caseId, cs.currentVersion));
  const cur = slot && slot.taskId ? await store.getDoc(K, slot.taskId) : null;
  let track = null;
  if (cur) {
    const tu = await store.biz.findOne('users', { _id: cur.userId }).catch(() => null);
    const st = store.OPEN_TASK.indexOf(cur.state) >= 0 ? 'open' : cur.state === 'done' ? 'done' : 'ended';
    track = { state: st, label: st === 'open' ? '核实中' : st === 'done' ? '已反馈' : '已终止', round: slot.round, targetName: nameOf(tu), note: cur.note || '' };
    if (st === 'done') {
      const fb = await store.getDoc(store.trade('ai_trade_feedback'), ids.sha('feedback', cur._id || slot.taskId, cur.rev - 1)).catch(() => null);
      const sr = (fb && fb.structuredResult) || {};
      track.outcome = OUTCOME_CN[sr.outcome] || '';
      track.reason = (fb && fb.reason) || '';
      track.diffMilli = sr.details && Number.isInteger(sr.details.diffMilli) ? sr.details.diffMilli : null;
      track.at = (fb && fb.createdAt) || null;
    }
  }
  const out = { track: track, targets: [], token: null, reverify: !!cur && store.OPEN_TASK.indexOf(cur.state) < 0 };
  if (canWrite && !(cur && store.OPEN_TASK.indexOf(cur.state) >= 0)) {
    const pool = await targets(cs);
    out.targets = pool.map(u => ({ id: u._id, name: nameOf(u), tk: targetKey(u) }));
    // 没有合格库管也发令牌：按钮照出，提交时服务端明确回 NO_VERIFY_TARGET（提示配置库管岗位人员），不假报已安排
    const tk = token.issue(actor, { action: 'tradeVerifyOpen', targetKind: 'task', targetId: task._id, rev: task.rev, caseRev: cs.rev, version: cs.currentVersion, generation: slot ? slot.round : 0 });
    out.token = { action: 'tradeVerifyOpen', actionToken: tk.actionToken, bizKey: tk.bizKey };
    out.noTarget = !pool.length;
  }
  return out;
}

// ───────── 结果未明 → 转运维核实 ─────────
// 只认本人在本库的请求日志；原结果已成功 / 已拒绝照原样回；日志读失败回「结果未明」不建件。
// 10-10 A 路：日志是 pending（runWrite 业务事务前服务端自己登记的意图：业务键＋载荷哈希）→ 核同一业务的权威结果：已办成照回、已有在核回那件，
// 否则请求键＋业务键同一事务封住，件上记业务条号和证据（aiEvidence:'intent'）。日志不存在＝原请求没走到意图登记（业务事务从未开始），
// 封住请求键后它也登记不了了，件记 aiEvidence:'noIntent'。
// 建件同一事务里在请求日志占位（completion:'verify'）：之后原写入的事务二次核对时撞上占位，永远提交不了——
// 权威结论只剩运维判「没办」（api 侧把占位改成 rejected / VOIDED），不会出现「转了核实又悄悄成功」。
const RV_PREFIX = 'rv_ai_';
async function reqVerifyOpen(actor, ev, writeActions) {
  ev = ev || {};
  const act = ev.writeAction;
  if (writeActions.indexOf(act) < 0 || act === 'tradeReqVerifyOpen' || !/^[A-Za-z0-9_\-:.]{8,128}$/.test(String(ev.reqId || ''))) return rejected('BAD_REQUEST', '参数不完整');
  if (!actor.currentOpenid) return rejected('NO_IDENTITY', '无法确认身份');
  const rid = ids.requestId(actor.userId, act, ev.reqId);
  const caseId = RV_PREFIX + ids.sha('aitrade', act, ev.reqId, actor.userId).slice(0, 40);
  // 「案例」：客户端带来的任务号只当线索，服务端核是本人的任务才记
  let ref = null;
  if (typeof ev.taskId === 'string' && ev.taskId && ev.taskId.length <= 128) {
    try { const k = await store.getDoc(store.trade('ai_trade_tasks'), ev.taskId); if (k && k.userId === actor.userId) ref = { caseId: k.caseId, taskId: ev.taskId, version: k.version }; } catch (e) { /* 只是摘要，读不到不记 */ }
  }
  let u = null;
  try { u = await store.biz.findOne('users', { _id: actor.userId }); } catch (e) { /* 署名缺省 */ }
  try {
    return await store.txRetry(async t => {
      const R = t.trade('ai_trade_requests');
      const d = await store.getDoc(R, rid);
      if (d && (d.kind !== 'req' || d.actorUserId !== actor.userId || d.action !== act)) throw new Rej('BAD_REQUEST', '参数不完整');
      if (d && d.completion === 'done') return { ok: true, data: { status: 'done', orig: d.orig, again: true }, completion: 'done' };   // 原来已成功：照回，不建件
      if (d && d.completion === 'verify') return { ok: true, data: { status: 'verify', caseId: d.verifyCase, again: true }, completion: 'done' };
      const intent = d && d.completion === 'pending' && typeof d.bizKey === 'string' && typeof d.payloadHash === 'string' ? d : null;
      if (!intent) { if (d) return Object.assign(rejected(d.code, d.msg), { again: true }); }
      // 10-10 A 路：有意图登记（服务端自己落的业务键＋载荷哈希）→ 先核同一业务（本人＋动作＋业务键）的权威结果，再同时封请求键和业务键
      let bid = null, bRaw = null;
      if (intent) {
        bid = ids.bizId(actor.userId, act, intent.bizKey);
        bRaw = await store.getDoc(R, bid);
        const b = bRaw && !(await store.bizStale(R, bRaw)) ? bRaw : null;
        if (b && b.completion === 'done') {   // 同一业务已由别的提交办成：这次请求再来只会回放那个结果，不建件
          if (b.payloadHash !== intent.payloadHash) return rejected('REQUEST_PAYLOAD_CONFLICT', '同一业务已按别的内容办成');
          return { ok: true, data: { status: 'done', orig: b.orig, again: true, viaBiz: true }, completion: 'done' };
        }
        if (b && b.completion === 'verify') return { ok: true, data: { status: 'verify', caseId: b.verifyCase, again: true, viaBiz: true }, completion: 'done' };   // 同一业务已有一件在核：回那一件
      }
      const now = store.iso();
      const seal = { actorUserId: actor.userId, action: act, reqId: ev.reqId, bizKey: intent ? intent.bizKey : null, payloadHash: intent ? intent.payloadHash : null, completion: 'verify', verifyCase: caseId, createdAt: now };
      await R.doc(rid).set({ data: Object.assign({ kind: 'req' }, seal) });
      if (intent && bRaw) await R.doc(bid).set({ data: Object.assign({ kind: 'biz', reqDocId: rid }, seal) });   // 已失效（判过没办）的业务条：覆盖
      else if (intent) await R.add({ data: Object.assign({ _id: bid, kind: 'biz', reqDocId: rid }, seal) });   // 新占：并发同业务撞唯一键
      await t.reqVerify().add({ data: { _id: caseId, source: 'aitrade', aiReqDocId: rid, aiBizDocId: bid, aiEvidence: intent ? 'intent' : 'noIntent', bizKey: seal.bizKey, payloadHash: seal.payloadHash,
        rootReqId: ev.reqId, fromReqId: ev.reqId, openid: String(actor.currentOpenid), byRole: actor.role,
        byLabel: String((u && u.name) || '').slice(0, 20), action: act, actName: ACT_CN[act] || 'AI 建议提交', obj: '', objNo: '',
        summary: ref ? 'AI 建议 · 第 ' + ref.version + ' 版' : 'AI 建议', auditRef: { aiReq: rid, caseId: ref ? ref.caseId : null, taskId: ref ? ref.taskId : null },
        trace: { state: 'none', hits: [], at: new Date(Date.now()) }, submitAt: null, at: new Date(Date.now()), atMs: Date.now(), status: 'open' } });
      await t.trade('ai_trade_audit').add({ data: { _id: ids.sha('audit', rid, 'reqVerify'), actorUserId: actor.userId, action: 'tradeReqVerifyOpen', objectRef: caseId, reqId: ev.reqId,
        beforeRev: 0, afterRev: 0, result: 'done', factHash: null, createdAt: now } });
      return { ok: true, data: { status: 'verify', caseId: caseId, again: false }, completion: 'done' };
    });
  } catch (e) {
    if (e instanceof Rej) return rejected(e.code, e.message);
    console.error('[aitrade] reqVerifyOpen', e && e.message);
    return unknown('REQUEST_READ_FAILED');
  }
}
const ACT_CN = { tradeDecide: 'AI 建议决定', tradeFeedback: 'AI 核实反馈', tradeAssign: 'AI 任务改派', tradeVerifyOpen: 'AI 安排核实', tradeLinkBusiness: 'AI 关联单据',
  tradeSaveDemand: 'AI 保存需求', tradeSaveQuote: 'AI 保存报价', tradeSaveConfig: 'AI 技术设置', tradeMarkRead: 'AI 标记已读', tradeSavePreference: 'AI 提醒设置', tradeRunScan: 'AI 手动扫描' };

module.exports = { open: open, leaderView: leaderView, reqVerifyOpen: reqVerifyOpen, slotIdOf: slotIdOf, subIdOf: subIdOf, targetKey: targetKey, VERIFY_KIND: VERIFY_KIND, RV_PREFIX: RV_PREFIX };
