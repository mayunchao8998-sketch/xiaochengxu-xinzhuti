// d1100 · AI 贸易「安排核实」tradeVerifyOpen（Codex 10-09 §三 选 B）
// 公司决策领导在原案例下给库管建 taskKind=verify 子任务：双层防重、目标重算、关闭后迟到、通知补发、反馈闭环、无目标。
// 每项带反证：把实现拷到临时目录、改坏一处，子进程只跑该项，必须变红。
// 用法：node lab/d1100_trade_verify_open.js              （全跑＋反证）
//       node lab/d1100_trade_verify_open.js --only V04  （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });

const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }] }, over || {});
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');
async function seed(resp) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.S.users.push({ _id: 'U-K4', _openid: 'oT-K4', name: '合成K4', role: 'keeper', status: 'active', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' });
  F.tradeOn({ responsibility: Object.assign({ companyDeciders: ['U-B0', 'U-B1'], keeperOwners: ['U-K1', 'U-K4'] }, resp || {}) });
  F.singleKeeper();   // 2026-10-12 按岗位派后夹具里另两位库管岗（K2mig、K3set）也是候选；本文件测的是安排核实的防重／重算，保持候选只有 K1、K4
  await M('store.js').upsertCase(cand(), { cfg: cfg(), users: F.S.users });
}
const cs0 = () => F.S.ai_trade_cases[0];
const tasks = () => (F.S.ai_trade_tasks || []).filter(t => !t.docKind);
const subs = () => tasks().filter(t => t.taskKind === 'verify');
const slots = () => (F.S.ai_trade_tasks || []).filter(t => t.docKind === 'verifySlot');
const dTask = uid => tasks().find(t => t.taskKind === 'decide' && t.userId === 'U-' + uid);
const byId = id => (F.S.ai_trade_tasks || []).find(t => t._id === id);
const send = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const detail = async (uid, taskId) => { const r = await send(uid, { action: 'tradeDetail', taskId: taskId }); return r && r.ok ? r.data : null; };
const tokOf = (d, a) => d && (d.allowedActions || []).find(x => x.action === a);
// 领导从详情拿令牌和候选（端到端，同页面）
async function prep(uid) {
  const t = dTask(uid), d = await detail(uid, t._id), k = tokOf(d, 'tradeVerifyOpen');
  return { t: t, d: d, k: k };
}
const vev = (p, reqId, over) => {
  const tg = (p.d.verify.targets || [])[0] || { id: 'U-K1', tk: 'x' };
  return Object.assign({ action: 'tradeVerifyOpen', taskId: p.t._id, version: p.d.version, expectedRev: p.d.rev, targetUserId: tg.id, targetKey: tg.tk,
    note: '请核对 16 规格库存和库龄', reqId: reqId, actionToken: p.k && p.k.actionToken, bizKey: p.k && p.k.bizKey }, over || {});
};
const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
const issue = async (uid, action, t) => M('token.js').issue(await actorOf(uid), { action: action, targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion, generation: t.generation || 0 });
async function keeperFb(uid, sub, outcome, reqId, over) {
  const d = await detail(uid, sub._id), k = tokOf(d, 'tradeFeedback');
  if (!k) return { ok: false, code: 'NO_TOKEN', detail: d };
  return send(uid, Object.assign({ action: 'tradeFeedback', taskId: sub._id, version: d.version, expectedRev: d.rev, expectedCaseRev: d.caseRev, outcome: outcome, details: {}, reason: '实地点过',
    reqId: reqId, actionToken: k.actionToken, bizKey: k.bizKey }, over || {}));
}
const VJS = 'cloudfunctions/aitrade/verify.js', STJS = 'cloudfunctions/aitrade/store.js', FBJS = 'cloudfunctions/aitrade/feedback.js', WJS = 'cloudfunctions/aitrade/writes.js';

T('V01', '基本闭环：领导建子任务给库管；原决定任务不动、业务账不动；进库管待办、领导看到「核实中」', async ck => {
  await seed(); const p = await prep('B0');
  ck(!!p.k && p.d.verify && p.d.verify.targets.length === 2 && !p.d.verify.track, '领导详情有「安排核实」令牌和两位候选库管');
  const before = F.snapBiz(), t0 = JSON.stringify(dTask('B0'));
  const r = await send('B0', vev(p, 'v01-open-0001'));
  const s = subs();
  ck(r.ok && s.length === 1 && s[0]._id === r.data.taskId && s[0].taskKind === 'verify' && s[0].verifyKind === 'stock_fact' && s[0].userId === 'U-K1' && s[0].role === 'keeper' && s[0].parentTaskId === p.t._id && s[0].round === 1,
    '建了一张 verify 子任务给 K1：' + JSON.stringify(r).slice(0, 140));
  ck(cs0().taskIds.indexOf(s[0]._id) >= 0 && slots().length === 1 && slots()[0].taskId === s[0]._id, '子任务挂进案例、占位指向它');
  ck(JSON.stringify(dTask('B0')) === t0 && cs0().state === 'open', '原决定任务原样（不转交、不审批），案例仍待决定');
  ck(F.bizSame(before).length === 0, '业务集合（库存 / 价格 / 计划 / 订单）零改动');
  const l = await send('K1', { action: 'tradeList', tab: 'mine' });
  ck(l.ok && (l.data.items || l.data.rows || []).some(x => (x.taskId || x._id) === s[0]._id) && l.data.counts && l.data.counts.unread >= 1, '库管 AI 待办里有这条、未读角标计入');
  ck((F.S.ai_trade_outbox || []).some(o => o.taskId === s[0]._id), '通知已排（直达子任务）');
  const d2 = await detail('B0', p.t._id);
  ck(d2.verify.track && d2.verify.track.state === 'open' && d2.verify.track.label === '核实中' && !tokOf(d2, 'tradeVerifyOpen'), '领导侧只读跟踪「核实中」，在办时不再发令牌');
  ck(tasks().filter(t => t.taskKind === 'decide').length === 2, '没有第二份决定任务');
}, [VJS, "taskKind: 'verify', verifyKind: VERIFY_KIND", "taskKind: 'decide', verifyKind: VERIFY_KIND"]);

T('V02', '双击（同 reqId 两次）：第二次回放、只一张子任务', async ck => {
  await seed(); const p = await prep('B0'); const e = vev(p, 'v02-open-0001');
  const [a, b] = await Promise.all([send('B0', e), send('B0', e)]);
  const c = await send('B0', e);
  ck(a.ok && b.ok && c.ok && a.data.taskId === b.data.taskId && b.data.taskId === c.data.taskId, '三次都回同一件');
  ck(c.again === true, '同一请求再交是回放（请求级防重）：again=' + c.again);
  ck(subs().length === 1 && slots().length === 1 && (F.S.ai_trade_feedback || []).filter(f => f.action === 'tradeVerifyOpen').length === 1, '只一张子任务、一条发起记录');
}, [STJS, 'if (prior && !pendingOk(prior, payloadHash)) return replay(', 'if (false) return replay(',   // 10-10 A 路：回放判断改为「非本请求同内容的意图」，三处都撤才算撤掉请求级防重
  'if (p1 && !pendingOk(p1, payloadHash)) {', 'if (false) {',
  'if (q.p && !pendingOk(q.p, payloadHash)) {', 'if (false) {']);

// 10-10 A 路新契约：目标 / 说明进载荷哈希——同令牌换 reqId 同内容回原件；改了目标或说明明确拒（REQUEST_PAYLOAD_CONFLICT），不再悄悄回原件
T('V03', '换 reqId 重交（同一次点击意图、同令牌）：同内容回已有件；改目标 / 说明明确拒，不另建', async ck => {
  await seed(); const p = await prep('B0');
  const a = await send('B0', vev(p, 'v03-open-0001'));
  const s0 = await send('B0', vev(p, 'v03-open-0003'));
  ck(a.ok && s0.ok && s0.data.taskId === a.data.taskId && s0.again === true, '换 reqId、内容相同：回原件（业务键回放）：' + JSON.stringify(s0).slice(0, 100));
  const b = await send('B0', vev(p, 'v03-open-0002', { targetUserId: 'U-K4', targetKey: p.d.verify.targets[1].tk, note: '换了说明' }));
  ck(b.ok === false && b.code === 'REQUEST_PAYLOAD_CONFLICT' && b.completion === 'rejected', '换 reqId、换目标说明：明确拒 REQUEST_PAYLOAD_CONFLICT：' + JSON.stringify(b).slice(0, 100));
  const c = await send('B0', vev(p, 'v03-open-0004', { note: '只换了说明' }));
  ck(c.ok === false && c.code === 'REQUEST_PAYLOAD_CONFLICT', '只换说明也拒：' + c.code);
  ck(subs().length === 1 && subs()[0].userId === 'U-K1', '只一张，目标仍是 K1（改目标要走改派）');
}, [STJS, 'const b = await getDoc(R, bid);', 'const b = null;']);

// 10-10 A 路新契约：在办槽仍防重——同内容回同一件；内容不同（另一位领导选了别的库管）明确拒 VERIFY_OPEN_DIFFERENT，不再两人都报成功
T('V04', '两位领导并发安排：同内容都回同一件；目标不同的后到者明确拒；只一张子任务', async ck => {
  await seed(); const p0 = await prep('B0'), p1 = await prep('B1');
  ck(!!p0.k && !!p1.k, '两位决策领导都拿到令牌');
  const [a, b] = await Promise.all([send('B0', vev(p0, 'v04-b0-0001')), send('B1', vev(p1, 'v04-b1-0001'))]);
  ck(a.ok && b.ok && a.data.taskId === b.data.taskId, '同内容两人都成功、同一件：' + JSON.stringify([a.code, b.code]));
  ck([a, b].filter(x => x.data && x.data.existing === true).length === 1, '后到的一位拿到「已有件」');
  ck(subs().length === 1 && slots().length === 1, '业务级占位：同案例同版同类只一张');
  const c0 = await send('B1', vev(p1, 'v04-b1-0002', { targetUserId: 'U-K4', targetKey: p1.d.verify.targets[1].tk }));
  ck(c0.ok === false && c0.code === 'REQUEST_PAYLOAD_CONFLICT', '同一位领导同令牌改库管：业务键内容不同，明确拒：' + c0.code);
  await seed(); const q0 = await prep('B0'), q1 = await prep('B1');
  const [x, y] = await Promise.all([send('B0', vev(q0, 'v04-b0-0003')), send('B1', vev(q1, 'v04-b1-0003', { targetUserId: 'U-K4', targetKey: q1.d.verify.targets[1].tk }))]);
  const win = x.ok ? x : y, lose = x.ok ? y : x;
  ck(win.ok && lose.ok === false && lose.code === 'VERIFY_OPEN_DIFFERENT' && lose.data && lose.data.taskId === win.data.taskId, '两位领导并发、目标不同：先到的建成，后到的明确拒 VERIFY_OPEN_DIFFERENT（带在办件号）：' + JSON.stringify([x.code, y.code]));
  ck(subs().length === 1 && slots().length === 1 && subs()[0].userId === (win === x ? 'U-K1' : 'U-K4'), '只一张，目标没被后到者换掉');
}, [VJS, "if (!sameAsk(cur, ev, re)) throw new Rej('VERIFY_OPEN_DIFFERENT'", "if (false) throw new Rej('VERIFY_OPEN_DIFFERENT'"]);

T('V05', '事务中断（审计写失败）：结果未明，占位 / 子任务 / 案例 taskIds 全不留；恢复后同 reqId 再交成功', async ck => {
  await seed(); const p = await prep('B0'); const ids0 = JSON.stringify(cs0().taskIds);
  F.S.__addThrowOn = { ai_trade_audit: 'database request timeout (lab)' };
  const r = await send('B0', vev(p, 'v05-open-0001'));
  F.S.__addThrowOn = null;
  ck(r.ok === false && r.completion === 'unknown', '中断回「结果未明」：' + r.code);
  // 10-10 A 路：请求日志里只剩业务事务前登记的意图（pending，带业务键＋载荷哈希，转运维核实时凭它封同一业务），没有 done / 业务条
  const rq = F.S.ai_trade_requests || [];
  ck(subs().length === 0 && slots().length === 0 && JSON.stringify(cs0().taskIds) === ids0 && rq.length === 1 && rq[0].completion === 'pending' && rq[0].kind === 'req' && typeof rq[0].bizKey === 'string', '事务整体回滚，没有半截（只留意图登记）');
  const r2 = await send('B0', vev(p, 'v05-open-0001'));
  ck(r2.ok && subs().length === 1 && r2.data.round === 1, '同 reqId 再交建成：' + JSON.stringify(r2).slice(0, 100));
}, [VJS, 'await K.doc(slotId).set({', "await store.trade('ai_trade_tasks').doc(slotId).set({"]);

T('V06', '目标撤权：拿到令牌后库管停用 / 换单位 → 拒绝、不写、表单原样回', async ck => {
  await seed(); const p = await prep('B0');
  const k1 = F.S.users.find(u => u._id === 'U-K1');
  k1.status = 'disabled';
  const r = await send('B0', vev(p, 'v06-open-0001'));
  ck(r.ok === false && r.code === 'VERIFY_TARGET_INVALID' && r.data && r.data.input && r.data.input.note, '停用 → VERIFY_TARGET_INVALID，带回填写内容：' + r.code);
  k1.status = 'active'; k1.orgUnit = '电商分公司';
  const r2 = await send('B0', vev(p, 'v06-open-0002'));
  ck(r2.ok === false && r2.code === 'VERIFY_TARGET_CHANGED', '换单位 → VERIFY_TARGET_CHANGED：' + r2.code);
  ck(subs().length === 0 && slots().length === 0, '都没写入');
}, [VJS, "u && recipients.valid(u, 'keeper', 'verify', gateOn) && canRead(u, cs)", 'u && canRead(u, cs)',   // 10-10 A 路：事务里又重核一次，两道都撤才算撤掉
  "{ status: 'active', role: role }", '{ role: role }',   // 2026-10-12 按岗位后候选来自按岗位查询（已带 status 过滤），把过滤也撤掉才等于撤掉「停用不可选」
  "if (!u || !recipients.valid(u, 'keeper', 'verify', await gate.newGateOn(store.biz)) || !canRead(u, cs)) throw", "if (!u) throw",
  "if (targetKey(u) !== ev.targetKey) throw new Rej('VERIFY_TARGET_CHANGED', '这位库管的单位或岗位有变化，请刷新', { input: input });\n      const now", "const now"]);

T('V07', '跨公司 / 跨单位 / 角色：单位领导、运维、销售拒；客户与闻喜库不能当目标；别家范围案例拒', async ck => {
  await seed({ companyDeciders: ['U-B0', 'U-B1', 'U-B3'], keeperOwners: ['U-K1', 'U-G1a', 'U-W1'] });
  const p = await prep('B0');
  ck(p.d.verify.targets.map(x => x.id).join() === 'U-K1,U-K4', '候选是在岗库管 K1、K4（不看 keeperOwners；客户、闻喜库不是库管岗，自然没有）');
  const g = await send('B0', vev(p, 'v07-g-0001', { targetUserId: 'U-G1a', targetKey: 'x' }));
  const w = await send('B0', vev(p, 'v07-w-0001', { targetUserId: 'U-W1', targetKey: 'x' }));
  ck(g.code === 'VERIFY_TARGET_INVALID' && w.code === 'VERIFY_TARGET_INVALID', '指定客户 / 闻喜库 → VERIFY_TARGET_INVALID：' + g.code + '/' + w.code);
  // 给分公司领导 B3 造一张本人的决定任务（范围按他当前身份），令牌也按他签——只剩「单位领导不开放」这一道拦
  const a3 = await actorOf('B3'), t3 = Object.assign({}, p.t, { _id: 'T-B3-decide', userId: 'U-B3', recipientScope: a3.scopeKey, recipientOrgUnit: a3.orgUnit || '' });
  F.S.ai_trade_tasks.push(t3); const k3 = await issue('B3', 'tradeVerifyOpen', t3);
  const b3 = await send('B3', vev(p, 'v07-b3-0001', { taskId: t3._id, actionToken: k3.actionToken, bizKey: k3.bizKey }));
  ck(b3.ok === false && b3.code === 'FORBIDDEN', '分公司领导（即使误进决策名单、有本人任务）拒 FORBIDDEN：' + b3.code);
  const a1 = await send('A1', vev(p, 'v07-a1-0001')), s1 = await send('S1', vev(p, 'v07-s1-0001'));
  ck(a1.ok === false && s1.ok === false, '运维、销售拒：' + a1.code + '/' + s1.code);
  cs0().scopeKey = 'co:co-g1';
  const x = await send('B0', vev(p, 'v07-co-0001'));
  ck(x.ok === false && x.code === 'TASK_NOT_FOUND', '案例变成客户公司范围 → TASK_NOT_FOUND：' + x.code);
  ck(subs().length === 0, '全程没写入');
}, [VJS, "(actor.role === 'boss' && !recipients.unitBoss(actor) && ", "(actor.role === 'boss' && "]);

T('V08', '旧版本：案例出新版后用旧令牌 / 旧版本号 → 拒，不建件', async ck => {
  await seed(); const p = await prep('B0');
  await M('store.js').upsertCase(cand({ material: { i: 2 } }), { cfg: cfg(), users: F.S.users });
  ck(cs0().currentVersion === 2, '案例已到第 2 版');
  const r = await send('B0', vev(p, 'v08-open-0001'));
  ck(r.ok === false && ['STALE_ANALYSIS', 'REV_CONFLICT', 'TASK_NOT_FOUND', 'TOKEN_INVALID', 'TASK_CLOSED'].indexOf(r.code) >= 0, '旧令牌拒：' + r.code);
  const p2 = await prep('B0');
  const r2 = await send('B0', vev(p2, 'v08-open-0002', { version: 1 }));
  ck(r2.ok === false && r2.code === 'STALE_ANALYSIS', '新令牌配旧版本号 → STALE_ANALYSIS：' + r2.code);
  ck(subs().length === 0 && slots().length === 0, '没建件');
}, [VJS, 'if (ev.version !== cs.currentVersion || cl.version !== cs.currentVersion || task.version !== cs.currentVersion) throw', 'if (false) throw']);

T('V09', '关闭后迟到：领导决定（案例关闭）→ 子任务终止；库管迟到的反馈不能复活；领导看到「已终止」', async ck => {
  await seed(); const p = await prep('B0');
  const r = await send('B0', vev(p, 'v09-open-0001')); const sid = r.data.taskId;
  const t = dTask('B0'), k = await issue('B0', 'tradeDecide', t);
  const kd = await detail('K1', sid); const kt = tokOf(kd, 'tradeFeedback');   // 库管先打开了页面
  const dz = await send('B0', { action: 'tradeDecide', taskId: t._id, version: cs0().currentVersion, expectedRev: t.rev, expectedCaseRev: cs0().rev, decision: 'approve', scenarioId: 'sell_now', reason: '先卖',
    reqId: 'v09-dec-0001', actionToken: k.actionToken, bizKey: k.bizKey });
  ck(dz.ok && cs0().state !== 'open', '领导决定成功、案例关闭：' + dz.code);
  ck(byId(sid).state === 'invalid', '核实子任务已终止：' + byId(sid).state);
  const late = await send('K1', { action: 'tradeFeedback', taskId: sid, version: kd.version, expectedRev: kd.rev, expectedCaseRev: kd.caseRev, outcome: 'stock_verified', details: {}, reason: '晚了',
    reqId: 'v09-late-0001', actionToken: kt.actionToken, bizKey: kt.bizKey });
  ck(late.ok === false && byId(sid).state === 'invalid' && !(F.S.ai_trade_feedback || []).some(f => f.taskId === sid), '迟到反馈被拒、子任务不复活：' + late.code);
  const d2 = await detail('B0', t._id);
  ck(!d2 || !d2.verify || !d2.verify.track || d2.verify.track.state === 'ended', '领导侧显示已终止（或已结案不再显示）');
}, [FBJS, "else if (o && o.slotId && store.OPEN_TASK.indexOf(o.state) >= 0) await K.doc(id).update", "else if (false) await K.doc(id).update"]);

T('V10', '通知失败后重试：任务照建、回「通知失败」；同 reqId 再点幂等补发一条', async ck => {
  await seed(); const p = await prep('B0');
  F.S.__addThrowOn = { ai_trade_outbox: 'database request timeout (lab)' };
  const r = await send('B0', vev(p, 'v10-open-0001'));
  F.S.__addThrowOn = null;
  ck(r.ok && r.data.notify === 'failed' && subs().length === 1, '通知失败不撤任务：' + JSON.stringify(r.data).slice(0, 120));
  ck(!(F.S.ai_trade_outbox || []).length, '出站队列此时为空');
  const r2 = await send('B0', vev(p, 'v10-open-0001'));
  const r3 = await send('B0', vev(p, 'v10-open-0001'));
  const ob = (F.S.ai_trade_outbox || []).filter(o => o.taskId === r.data.taskId);
  ck(r2.ok && r2.again === true && ob.length === 1 && subs().length === 1, '再点补发一条、任务仍一张：outbox=' + ob.length);
  ck(r3.ok && (F.S.ai_trade_outbox || []).length === 1, '第三次不重复排');
}, [VJS, 'if (res && res.ok && res.data && res.data.taskId) {', 'if (res && res.ok && res.data && res.data.taskId && !res.again) {']);

T('V11', '反馈闭环：库管三种结果都要写说明；已核对回到领导侧「已反馈」；反馈不改账、记来源与版本', async ck => {
  await seed(); const p = await prep('B0');
  const r = await send('B0', vev(p, 'v11-open-0001')); const sid = r.data.taskId;
  const kd = await detail('K1', sid);
  ck(kd && kd.verifyReq && kd.verifyReq.note === '请核对 16 规格库存和库龄' && !!tokOf(kd, 'tradeFeedback'), '库管详情带核实说明和反馈令牌');
  const before = F.snapBiz();
  const n = await keeperFb('K1', byId(sid), 'stock_verified', 'v11-fb-0001', { reason: '' });
  ck(n.ok === false && n.code === 'REASON_REQUIRED', '不写说明 → REASON_REQUIRED：' + n.code);
  const bad = await keeperFb('K1', byId(sid), 'shortage_confirmed', 'v11-fb-0002');
  ck(bad.ok === false, '不在三种结果里的拒：' + bad.code);
  const ok = await keeperFb('K1', byId(sid), 'stock_verified', 'v11-fb-0003', { reason: '实地点过，20 吨无误' });
  ck(ok.ok && byId(sid).state === 'done', '已核对 → 子任务完成：' + JSON.stringify(ok).slice(0, 100));
  const fb = (F.S.ai_trade_feedback || []).find(f => f.taskId === sid);
  ck(fb && fb.verifyKind === 'stock_fact' && fb.sourceRef && fb.sourceRef.primaryBusinessRef === 'MS-1' && fb.sourceRef.version === 1 && fb.parentTaskId === p.t._id, '反馈记来源引用、版本、父任务');
  ck(F.bizSame(before).length === 0 && cs0().state === 'open' && dTask('B0').state !== 'done', '不改账、不替领导决定');
  const d2 = await detail('B0', p.t._id);
  ck(d2.verify.track.state === 'done' && d2.verify.track.label === '已反馈' && d2.verify.track.outcome === '已核对' && d2.verify.track.reason === '实地点过，20 吨无误', '领导侧「已反馈 · 已核对」带说明');
}, [WJS, "if (vk && !str(ev.reason, 200)) return rejected('REASON_REQUIRED'", "if (false) return rejected('REASON_REQUIRED'"]);

T('V12', '重新核实：显式发起、原因必填、服务端递增轮次；未选重新核实不另建', async ck => {
  await seed(); const p = await prep('B0');
  const r = await send('B0', vev(p, 'v12-open-0001'));
  await keeperFb('K1', byId(r.data.taskId), 'discrepancy', 'v12-fb-0001', { reason: '库龄对不上，资料里是 60 天' });
  ck(byId(r.data.taskId).state === 'done', '第一轮已反馈（有差异，不填吨数也可）');
  const p2 = await prep('B0');
  ck(p2.d.verify.reverify === true && !!p2.k, '领导侧可「重新核实」');
  const a = await send('B0', vev(p2, 'v12-re-0001'));
  ck(a.ok === false && a.code === 'VERIFY_ROUND_DONE', '没选重新核实 → VERIFY_ROUND_DONE：' + a.code);
  const b = await send('B0', vev(p2, 'v12-re-0002', { reverify: true }));
  ck(b.ok === false && b.code === 'REASON_REQUIRED', '重新核实不写原因 → REASON_REQUIRED：' + b.code);
  const c = await send('B0', vev(p2, 'v12-re-0003', { reverify: true, reason: '请按资料重点' , round: 9 }));
  ck(c.ok && c.data.round === 2 && subs().length === 2 && byId(c.data.taskId).reverifyReason === '请按资料重点' && slots()[0].round === 2, '第 2 轮新件（客户端带的轮次不认）：' + JSON.stringify(c.data || c).slice(0, 100));
  const u = await keeperFb('K1', byId(c.data.taskId), 'unverifiable', 'v12-fb-0002', { reason: '仓位封着进不去' });
  ck(u.ok && (await detail('B0', p.t._id)).verify.track.outcome === '无法核实', '第 2 轮「无法核实」回到领导侧');
}, [VJS, "if (slot && !re) throw new Rej('VERIFY_ROUND_DONE'", "if (false) throw new Rej('VERIFY_ROUND_DONE'"]);

T('V13', '无目标：没有合格库管 → 按钮照出，提交回 NO_VERIFY_TARGET（提示配置负责人），表单保留、不建件', async ck => {
  await seed(); F.S.users.forEach(u => { if (u.role === 'keeper' || u.role === 'settle') u.status = 'disabled'; });   // 2026-10-12 按岗位：没有任何在岗库管岗才算无目标（不再看 keeperOwners）
  const p = await prep('B0');
  ck(!!p.k && p.d.verify.noTarget === true && p.d.verify.targets.length === 0, '令牌照发、标记无目标');
  const r = await send('B0', vev(p, 'v13-open-0001'));
  ck(r.ok === false && r.code === 'NO_VERIFY_TARGET' && /配置/.test(r.msg) && r.data && r.data.input && r.data.input.note, '回 NO_VERIFY_TARGET、带回表单：' + r.code + ' ' + r.msg);
  ck(subs().length === 0 && slots().length === 0, '不建件');
}, [VJS, "if (!pool.length) throw new Rej('NO_VERIFY_TARGET'", "if (false) throw new Rej('NO_VERIFY_TARGET'"]);

T('V14', '改目标走改派：子任务改派给另一位库管，占位改指新件；再安排回新件，不另建', async ck => {
  await seed(); const p = await prep('B0');
  const r = await send('B0', vev(p, 'v14-open-0001')); const sub = byId(r.data.taskId);
  const k = await issue('B0', 'tradeAssign', sub);
  const a = await send('B0', { action: 'tradeAssign', taskId: sub._id, version: cs0().currentVersion, expectedRev: sub.rev, targetUserId: 'U-K4', reason: 'K1 休假', reqId: 'v14-asg-0001', actionToken: k.actionToken, bizKey: k.bizKey });
  const nw = subs().find(t => t.userId === 'U-K4');
  ck(a.ok && nw && nw.slotId === sub.slotId && nw.note === sub.note && slots()[0].taskId === nw._id, '改派成功、新件带核实字段、占位改指新件：' + a.code);
  const d = await detail('B0', p.t._id);
  ck(d.verify.track && d.verify.track.targetName === '合成K4' && d.verify.track.state === 'open', '领导侧跟踪显示 K4 核实中');
  const kd = await detail('K4', nw._id);
  ck(kd && kd.verifyReq && kd.verifyReq.note === sub.note, '新库管看得到核实说明');
}, [FBJS, 'if (sl && sl.taskId === ev.taskId) await K.doc(task.slotId).update', 'if (false) await K.doc(task.slotId).update']);

// ───────── 跑 ─────────
async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  return { n: n, bad: bad };
}
// 反证：临时目录放一份实现＋夹具，按 mut 改坏一处，子进程只跑该项
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1100-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 60000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d1100】AI 贸易 · 安排核实（tradeVerifyOpen）');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock();
  if (!only) {
    console.log('\n【反证】每项改坏实现一处，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改坏 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
  }
  console.log('\nd1100：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
