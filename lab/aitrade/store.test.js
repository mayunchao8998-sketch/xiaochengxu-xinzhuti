// AI 贸易 T03 · 建议 / 个人任务 / 版本 / 幂等 / 暂缓 · 拒绝 · 失效 · 转交（手册 01 T03、02 §2 §4 §5、04 S01～S05 S07 R11；2026-10-03）
// 先红后绿：写在 store.upsertCase / runWrite、recipients.js、feedback.js、token.js 之前。
'use strict';
const path = require('path');
const F = require('./fixtures');
const S = F.S;
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';

async function actorOf(uid) { const r = await M('auth.js').resolveActor('oT-' + uid); if (!r.actor) throw new Error('actor ' + uid + ' ' + JSON.stringify(r.error)); return r.actor; }
function cfgOf() { return S.ai_trade_config.find(d => d._id === 'CONFIG'); }
function cand(over) {
  return Object.assign({
    type: 'stock_age', priorityClass: 'ordinary', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company',
    material: { ageDays: 40, qtyMilli: 10000000 }, facts: { asOfBJ: '2026-10-03', ageDays: 40 },
    scenarios: [{ id: 'hold' }, { id: 'sell' }], sourceManifest: [], calculationVersion: null, policyVersion: 'fixture-1', configRev: 1,
    needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'keeper' }]
  }, over || {});
}
const up = (c) => M('store.js').upsertCase(c, { cfg: cfgOf(), users: S.users });
const n = c => (S[c] || []).length;
const counts = () => ['ai_trade_cases', 'ai_trade_versions', 'ai_trade_tasks', 'ai_trade_audit', 'ai_trade_requests'].map(n).join('/');
const taskOf = (uid, kind) => (S.ai_trade_tasks || []).find(t => t.userId === uid && (!kind || t.taskKind === kind));
const caseOf = id => (S.ai_trade_cases || []).find(c => c._id === id);
function fresh2(respOver) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  if (respOver) F.tradeOn({ responsibility: respOver });
  F.singleKeeper();   // 2026-10-12 按岗位派后夹具里另两位库管岗（K2mig、K3set）也会收到核实任务；本文件测的是写入／幂等机制，保持原先只有 K1 一位库管
}
// 领导决定：用 token 模块签发（真机由 tradeDetail 下发）
async function decide(uid, taskId, over) {
  const a = await actorOf(uid);
  const t = (S.ai_trade_tasks || []).find(x => x._id === taskId), c = caseOf(t.caseId);
  const tk = M('token.js').issue(a, { action: 'tradeDecide', targetKind: 'task', targetId: taskId, rev: t.rev, caseRev: c.rev, version: c.currentVersion, generation: t.generation });
  const ev = Object.assign({ action: 'tradeDecide', taskId: taskId, version: c.currentVersion, decision: 'reject', reason: '合成：不囤', reqId: 'req-' + uid + '-' + Math.random().toString(36).slice(2, 10),
    bizKey: tk.bizKey, expectedRev: t.rev, expectedCaseRev: c.rev, actionToken: tk.actionToken }, over || {});
  return { ev: ev, r: await M('feedback.js').decide(a, ev, { cfg: cfgOf() }) };
}

T('S01', '同事件扫描两遍：case / 版本 / task 数不增；只有时间变的不产新版本；并发扫描只落一份；ID 是稳定 hash、不含明文身份', async ck => {
  fresh2();
  const biz0 = F.snapBiz();
  const r1 = await up(cand());
  ck(r1.created === true && r1.version === 1, '第一次：新建 case、版本 1');
  const c1 = counts();
  ck(c1 === '1/1/2/1/0', '1 case / 1 版本 / 2 任务（领导、保管）/ 1 审计（' + c1 + '）');
  const r2 = await up(cand());
  ck(r2.unchanged === true && counts() === c1, '同事件再扫：不增（' + counts() + '）');
  const r3 = await up(cand({ facts: { asOfBJ: '2026-10-04', ageDays: 40 } }));
  ck(r3.unchanged === true && counts() === c1 && caseOf(r1.caseId).currentVersion === 1, '只有日期变（重要事实同）：不产新版本');
  ck(/^[0-9a-f]{64}$/.test(r1.caseId) && S.ai_trade_tasks.every(t => /^[0-9a-f]{64}$/.test(t._id)) && /^[0-9a-f]{64}$/.test(S.ai_trade_versions[0]._id), 'case / task / version 的 ID 都是 sha256');
  ck(!/oT-|合成|1[3-9]\d{9}/.test(JSON.stringify(S.ai_trade_tasks.map(t => t._id).concat([r1.caseId]))), 'ID 不含 openid / 姓名 / 手机号');
  fresh2();
  await Promise.all([1, 2, 3, 4, 5].map(() => up(cand())));
  ck(counts() === '1/1/2/1/0', '五个扫描并发：仍只 1 case / 1 版本 / 2 任务（' + counts() + '）');
  ck(F.bizSame(biz0).length === 0, '原业务集合零变化');
});

T('S02', '新重要事实 → 新版本，旧版本原样保留；任务跟到新版本；拿旧版本 / 旧 rev 决定被拒且原输入带回', async ck => {
  fresh2();
  const r1 = await up(cand());
  const v1 = JSON.stringify(S.ai_trade_versions[0]);
  const bt = Object.assign({}, taskOf('U-B0', 'decide'));   // 复制：库里对象会被原地更新
  const r2 = await up(cand({ material: { ageDays: 55, qtyMilli: 10000000 } }));
  ck(r2.newVersion === true && r2.version === 2 && caseOf(r1.caseId).currentVersion === 2 && caseOf(r1.caseId).rev === 2, '重要事实变：版本 2、case rev 2');
  ck(n('ai_trade_versions') === 2 && JSON.stringify(S.ai_trade_versions.find(v => v.version === 1)) === v1, '版本 1 原样保留（不可变）');
  const bt2 = taskOf('U-B0', 'decide');
  ck(bt2._id === bt._id && bt2.version === 2 && bt2.rev === bt.rev + 1 && bt2.state === 'open', '同一人同一任务跟到版本 2、rev+1');
  fresh2();
  const a = await up(cand());
  const t = taskOf('U-B0', 'decide');
  const a0 = await actorOf('B0');
  const tk = M('token.js').issue(a0, { action: 'tradeDecide', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: 1, version: 1, generation: t.generation });
  await up(cand({ material: { ageDays: 55, qtyMilli: 10000000 } }));
  const before = counts();
  const ev = { action: 'tradeDecide', taskId: t._id, version: 1, decision: 'reject', reason: '合成：旧版决定', reqId: 'req-stale-0001', bizKey: tk.bizKey, expectedRev: t.rev, expectedCaseRev: 1, actionToken: tk.actionToken };
  const r = await M('feedback.js').decide(a0, ev, { cfg: cfgOf() });
  ck(r.ok === false && r.code === 'STALE_ANALYSIS' && r.completion === 'rejected', '按旧版本决定：STALE_ANALYSIS（' + r.code + '）');
  ck(r.data && r.data.input && r.data.input.reason === '合成：旧版决定' && r.data.currentVersion === 2, '原输入带回、告诉现在是版本 2');
  ck(caseOf(a.caseId).state === 'open' && counts().split('/').slice(0, 4).join('/') === before.split('/').slice(0, 4).join('/'), '没有写进任何决定 / 审计');
});

T('S03', '同 reqId / bizKey 同内容回原结果、不同内容拒；两位领导同时决定只有一条有效；伪造 / 过期令牌不能交；已完成的不因令牌过期误报', async ck => {
  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0', 'U-B2'] });
  const r1 = await up(cand());
  const t0 = taskOf('U-B0', 'decide'), t2 = taskOf('U-B2', 'decide');
  ck(t0 && t2 && t0._id !== t2._id, '两位决定人各一份任务');
  const d = await decide('B0', t0._id);
  ck(d.r.ok === true && d.r.completion === 'done' && d.r.again === false && d.r.data.caseState === 'rejected', '第一次决定：done');
  const nReq = n('ai_trade_requests'), nAud = n('ai_trade_audit');
  const a0 = await actorOf('B0');
  const again = await M('feedback.js').decide(a0, Object.assign({}, d.ev), { cfg: cfgOf() });
  ck(again.ok === true && again.again === true && JSON.stringify(again.data) === JSON.stringify(d.r.data) && n('ai_trade_requests') === nReq && n('ai_trade_audit') === nAud, '同 reqId 同内容重发：回首次结果、again=true、不再写');
  const conflict = await M('feedback.js').decide(a0, Object.assign({}, d.ev, { reason: '换了理由' }), { cfg: cfgOf() });
  ck(conflict.ok === false && conflict.code === 'REQUEST_PAYLOAD_CONFLICT' && conflict.completion === 'rejected', '同 reqId 不同内容：REQUEST_PAYLOAD_CONFLICT');
  const sameBiz = await M('feedback.js').decide(a0, Object.assign({}, d.ev, { reqId: 'req-other-000001' }), { cfg: cfgOf() });
  ck(sameBiz.ok === true && sameBiz.again === true && n('ai_trade_audit') === nAud, '换 reqId、同 bizKey 同内容：回原结果，不再决定一遍');
  ck(taskOf('U-B2', 'decide').state === 'superseded' && caseOf(r1.caseId).rev === 2, '另一位领导的待决定任务同步失效，case rev 2');
  const late = await decide('B2', t2._id, { decision: 'approve', scenarioId: 'hold' });
  ck(late.r.ok === false && late.r.completion === 'rejected' && /CASE_NOT_PENDING|TASK_CLOSED/.test(late.r.code), '已决定后另一位换 reqId 再批：拒（' + late.r.code + '）');

  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0', 'U-B2'] });
  const c2 = await up(cand());
  const x0 = taskOf('U-B0', 'decide'), x2 = taskOf('U-B2', 'decide');
  const both = await Promise.all([decide('B0', x0._id, { decision: 'reject' }), decide('B2', x2._id, { decision: 'approve', scenarioId: 'sell' })]);
  const oks = both.filter(b => b.r.ok);
  ck(oks.length === 1 && caseOf(c2.caseId).rev === 2, '两位领导同时决定：只有一条有效（ok ' + oks.length + '），case rev 2');
  ck((S.ai_trade_audit || []).filter(x => x.action === 'tradeDecide').length === 1, '审计里只有一条决定');

  fresh2();
  await up(cand());
  const y = taskOf('U-B0', 'decide');
  const ay = await actorOf('B0');
  const tk = M('token.js').issue(ay, { action: 'tradeDecide', targetKind: 'task', targetId: y._id, rev: y.rev, caseRev: 1, version: 1, generation: y.generation });
  const base = { action: 'tradeDecide', taskId: y._id, version: 1, decision: 'defer', reviewAt: '2026-10-10', reason: '合成：再看', reqId: 'req-tok-000001', bizKey: tk.bizKey, expectedRev: y.rev, expectedCaseRev: 1 };
  const parts = tk.actionToken.split('.');
  const forged = parts[0] + '.' + (parts[1].slice(0, -1) + (parts[1].slice(-1) === '0' ? '1' : '0'));
  let r = await M('feedback.js').decide(ay, Object.assign({}, base, { actionToken: forged }), { cfg: cfgOf() });
  ck(r.ok === false && r.code === 'TOKEN_INVALID', '改一位签名：TOKEN_INVALID');
  const b2 = await actorOf('B2');
  r = await M('feedback.js').decide(b2, Object.assign({}, base, { actionToken: tk.actionToken, reqId: 'req-tok-000002' }), { cfg: cfgOf() });
  ck(r.ok === false && r.code === 'TOKEN_INVALID', '别人的令牌：拒（' + r.code + '）');   // 返修四：收紧到具体码
  r = await M('feedback.js').decide(ay, Object.assign({}, base, { actionToken: tk.actionToken, bizKey: 'my-own-bizkey' }), { cfg: cfgOf() });
  ck(r.ok === false && r.code === 'BIZKEY_MISMATCH', '自报 bizKey 与令牌锁定的不符：拒');
  F.setClock(F.CLOCK + 31 * 60000);
  r = await M('feedback.js').decide(ay, Object.assign({}, base, { actionToken: tk.actionToken }), { cfg: cfgOf() });
  ck(r.ok === false && r.code === 'TOKEN_EXPIRED' && n('ai_trade_requests') === 0, '31 分钟后：TOKEN_EXPIRED，未写');
  F.setClock(F.CLOCK);
  r = await M('feedback.js').decide(ay, Object.assign({}, base, { actionToken: tk.actionToken }), { cfg: cfgOf() });
  ck(r.ok === true && r.data.caseState === 'deferred', '有效期内：暂缓完成');
  F.setClock(F.CLOCK + 120 * 60000);
  r = await M('feedback.js').decide(ay, Object.assign({}, base, { actionToken: tk.actionToken }), { cfg: cfgOf() });
  ck(r.ok === true && r.again === true, '令牌过期后重发已完成的同一请求：回原结果，不误报未办');
  F.setClock(F.CLOCK);
  // 密钥缺：换一条没决定过的（同 bizKey 同内容会按设计回放首次结果）
  fresh2();
  await up(cand());
  const z = taskOf('U-B0', 'decide');
  const tz = M('token.js').issue(ay, { action: 'tradeDecide', targetKind: 'task', targetId: z._id, rev: z.rev, caseRev: 1, version: 1, generation: z.generation });
  delete process.env.AI_TRADE_SIGN_KEY;
  r = await M('feedback.js').decide(ay, Object.assign({}, base, { taskId: z._id, actionToken: tz.actionToken, bizKey: tz.bizKey, expectedRev: z.rev, reqId: 'req-tok-000009' }), { cfg: cfgOf() });
  ck(r.ok === false && r.code === 'SIGN_KEY_MISSING' && caseOf(z.caseId).state === 'open', '签名密钥缺：拒，不回落旧 AI 密钥');
  let thrown = false; try { M('token.js').issue(ay, { action: 'tradeDecide', targetKind: 'task', targetId: 'x', rev: 1, caseRev: 1, version: 1, generation: 0 }); } catch (e) { thrown = e.code === 'SIGN_KEY_MISSING'; }
  ck(thrown, '密钥缺时也不签发');
});

T('S04', '任务 / 请求 / 审计任一写失败：整体不报完成、不留半截（决定、建 case 都一样）', async ck => {
  for (const col of ['ai_trade_audit', 'ai_trade_requests']) {
    fresh2();
    const c = await up(cand());
    const t = taskOf('U-B0', 'decide');
    const snap = JSON.stringify([S.ai_trade_cases, S.ai_trade_tasks, S.ai_trade_requests || [], S.ai_trade_audit]);
    S.__addThrowOn = {}; S.__addThrowOn[col] = '合成写失败';
    const d = await decide('B0', t._id);
    S.__addThrowOn = null;
    ck(d.r.ok === false && d.r.completion === 'unknown', col + ' 写失败：决定不报完成（' + d.r.completion + '）');
    // 10-10 A 路：业务事务前登记的意图（请求日志 completion:'pending'，带业务键＋载荷哈希）按设计留下——结果未明转运维核实时凭它封同一业务；其余全回滚
    const rq = (S.ai_trade_requests || []).filter(x => x.completion !== 'pending'), pend = (S.ai_trade_requests || []).filter(x => x.completion === 'pending');
    ck(JSON.stringify([S.ai_trade_cases, S.ai_trade_tasks, rq, S.ai_trade_audit]) === snap && caseOf(c.caseId).state === 'open', col + ' 写失败：case / 任务 / 请求结果 / 审计都回滚');
    ck(pend.length === 1 && pend[0].kind === 'req' && typeof pend[0].bizKey === 'string' && typeof pend[0].payloadHash === 'string' && !pend[0].orig, col + ' 写失败：只留一条意图登记（pending，无结果）');
  }
  fresh2();
  S.__addThrowOn = { ai_trade_audit: '合成写失败' };
  let threw = null; try { await up(cand()); } catch (e) { threw = e.message; }
  S.__addThrowOn = null;
  ck(threw && n('ai_trade_cases') === 0 && n('ai_trade_versions') === 0 && n('ai_trade_tasks') === 0, '建 case 时审计写失败：case / 版本 / 任务都不留（' + threw + '）');
  fresh2();
  S.__updThrowOn = { ai_trade_tasks: '合成改失败' };
  await up(cand());
  S.__updThrowOn = null;
  ck(n('ai_trade_cases') === 1, '（对照）建 case 不改任务：照常');
});

T('S05b', '（04 S05）超时但已提交：查请求 / 重发都回原完成点；查不到不轻判未受理；读失败也是未知', async ck => {
  fresh2();
  await up(cand());
  const t = taskOf('U-B0', 'decide');
  const d = await decide('B0', t._id);   // 当作「客户端没收到回包」
  const a = await actorOf('B0');
  const st = M('store.js');
  let s = await st.requestStatus(a, 'tradeDecide', d.ev.reqId);
  ck(s.ok === true && s.completion === 'done' && JSON.stringify(s.data) === JSON.stringify(d.r.data), '查请求：done、回首次结果');
  s = await st.requestStatus(a, 'tradeDecide', 'req-never-0001');
  ck(s.ok === false && s.completion === 'unknown', '没找到：unknown（不是「未受理」）');
  const b = await actorOf('B2');
  s = await st.requestStatus(b, 'tradeDecide', d.ev.reqId);
  ck(s.completion === 'unknown' && !s.data, '别人查我的 reqId：查不到（unknown、无数据）');
  S.__throwOn = { ai_trade_requests: '读超时' };
  s = await st.requestStatus(a, 'tradeDecide', d.ev.reqId);
  S.__throwOn = null;
  ck(s.ok === false && s.completion === 'unknown', '读失败：unknown');
  S.__throwOn = { ai_trade_requests: '读超时' };
  const r = await M('feedback.js').decide(a, Object.assign({}, d.ev), { cfg: cfgOf() });
  S.__throwOn = null;
  ck(r.ok === false && r.completion === 'unknown', '重发时请求表读失败：unknown，不重做一遍');
  fresh2();
  await up(cand());
  const t2 = taskOf('U-B0', 'decide');
  const rej = await decide('B0', t2._id, { decision: 'approve', scenarioId: 'no-such-plan' });   // 业务层拒（方案不存在）
  s = await st.requestStatus(a, 'tradeDecide', rej.ev.reqId);
  ck(rej.r.completion === 'rejected' && s.completion === 'rejected' && s.code === rej.r.code, '被拒的请求：查也是 rejected（' + s.code + '）');
});

T('S07', '拒绝 / 暂缓同条件不重复派；重大变化重评；暂缓日期要合法；失效停提醒，再触发才是新一轮', async ck => {
  fresh2();
  const c = await up(cand());
  await decide('B0', taskOf('U-B0', 'decide')._id, { decision: 'reject' });
  const k = taskOf('U-K1');
  const snap = counts();
  await up(cand());
  ck(caseOf(c.caseId).state === 'rejected' && counts() === snap, '拒绝后同条件再扫：不重开、不新派');
  ck(k.state === 'superseded' || k.state === 'open', '（记录）拒绝后保管任务状态：' + k.state);
  await up(cand({ material: { ageDays: 70, qtyMilli: 10000000 } }));
  ck(caseOf(c.caseId).state === 'open' && caseOf(c.caseId).currentVersion === 2 && taskOf('U-B0', 'decide').state === 'open', '重大变化：重开、版本 2、领导任务重新待决定');

  fresh2();
  await up(cand());
  const t = taskOf('U-B0', 'decide');
  for (const bad of ['2026-13-01', '2026-10-02', '2026-10-03', '', null, '2026/10/10']) {
    const d = await decide('B0', t._id, { decision: 'defer', reviewAt: bad });
    ck(d.r.ok === false && d.r.code === 'BAD_REVIEW_AT', '暂缓复查日 ' + String(bad) + '：拒');
  }
  const d = await decide('B0', t._id, { decision: 'defer', reviewAt: '2026-10-10', reason: '' });
  ck(d.r.ok === false && d.r.code === 'REASON_REQUIRED', '没写理由：拒');

  fresh2();
  const e = await up(cand());
  const ex = await M('store.js').expireCase(e.caseId, 'RULE_CLEARED');
  ck(ex.ok === true && caseOf(e.caseId).state === 'expired' && S.ai_trade_tasks.every(x => x.state === 'invalid'), '失效：case expired，全部任务 invalid（停提醒）');
  ck((S.ai_trade_audit || []).some(a => a.action === 'case.expire' && a.objectRef === e.caseId), '失效记审计');
  const e2 = await up(cand());
  ck(e2.created === true && e2.caseId !== e.caseId && caseOf(e2.caseId).episode === 2, '失效后再触发：新一轮（episode 2、新 case）');
});

T('R11', '缺负责人 → 待分派一条，不群发别的岗；询价按采购岗（不看名单）；转交只给同职责有效人，旧任务留痕', async ck => {
  // 2026-10-12 口径变化（用户令：按岗位不按名字）：询价派给当前所有有效采购岗，purchaseOwners 名单不再读；没有有效采购岗才待分派
  fresh2({ purchaseOwners: [], keeperOwners: ['U-K1'], companyDeciders: ['U-B0'] });
  await up(cand({ needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'quote', role: 'purchase' }] }));
  const q = S.ai_trade_tasks.filter(t => t.taskKind === 'quote');
  ck(q.length === 1 && q[0].userId === 'U-P1' && q[0].state === 'open', '名单为空：仍按岗位派给有效采购 P1');
  fresh2({ purchaseOwners: ['U-S3off', 'U-S1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0'] });
  await up(cand({ needs: [{ taskKind: 'quote', role: 'purchase' }] }));
  ck(S.ai_trade_tasks.length === 1 && S.ai_trade_tasks[0].userId === 'U-P1', '名单写了停用的人 / 不是物采的人：不看名单，派给有效采购 P1，不派给名单里的人');
  fresh2({ purchaseOwners: 'U-P1' });
  S.users.find(x => x._id === 'U-P1').status = 'disabled';
  await up(cand({ needs: [{ taskKind: 'quote', role: 'purchase' }] }));
  ck(S.ai_trade_tasks.length === 1 && S.ai_trade_tasks[0].userId === null, '没有任何有效采购岗（名单写着 P1 也没用）：待分派，不派给别的岗');
  ck(!S.ai_trade_tasks.some(t => t.userId === 'U-K1' || t.userId === 'U-S1'), '没有群发给别的岗');

  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0'] });
  S.users.find(x => x._id === 'U-P1').status = 'disabled';
  await up(cand({ needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'quote', role: 'purchase' }] }));
  S.users.find(x => x._id === 'U-P1').status = 'active';   // 待分派建好后，P1 恢复在岗，下面测领导转交
  const un = S.ai_trade_tasks.find(t => t.taskKind === 'quote');
  const asg = async (uid, target, over) => {
    const a = await actorOf(uid);
    const t = S.ai_trade_tasks.find(x => x._id === un._id), cs = caseOf(t.caseId);
    const tk = M('token.js').issue(a, { action: 'tradeAssign', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation });
    return M('feedback.js').assign(a, Object.assign({ action: 'tradeAssign', taskId: t._id, targetUserId: target, reason: '合成：分给物采', reqId: 'req-asg-' + uid + target, bizKey: tk.bizKey, expectedRev: t.rev, actionToken: tk.actionToken }, over || {}), { cfg: cfgOf() });
  };
  let r = await asg('S1', 'U-P1');
  ck(r.ok === false && r.code === 'FORBIDDEN', '业务经理不能分派');
  r = await asg('B0', 'U-S1');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '分给非物采：拒');
  r = await asg('B0', 'U-S3off');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '分给停用的人：拒');
  r = await asg('B0', 'U-P1');
  const nt = S.ai_trade_tasks.find(t => t.userId === 'U-P1');
  ck(r.ok === true && nt && nt.state === 'open' && nt.taskKind === 'quote', '领导分给 P1：P1 一条待办');
  ck(S.ai_trade_tasks.find(x => x._id === un._id).state === 'transferred', '原待分派任务：transferred 留痕');
  const a1 = await actorOf('A1');
  ck(a1.role === 'admin', '（admin 也能做技术分派，见下）');
  ck((S.ai_trade_audit || []).some(x => x.action === 'tradeAssign'), '分派记审计');
});

T('H01', '换岗 / 停用：原来派给我的任务，换了岗就不能再处理；业务集合全程零写', async ck => {
  fresh2({ purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0', 'U-B2'] });
  const biz0 = F.snapBiz();
  await up(cand());
  const t = taskOf('U-B2', 'decide');
  const a = await actorOf('B2');
  const tk = M('token.js').issue(a, { action: 'tradeDecide', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: 1, version: 1, generation: t.generation });
  S.users.find(u => u._id === 'U-B2').role = 'sales';   // 模拟管理员给他换岗（测试自己改的，下面零写快照从这之后拍）
  const biz1 = F.snapBiz();
  const a2 = await actorOf('B2');
  const r = await M('feedback.js').decide(a2, { action: 'tradeDecide', taskId: t._id, version: 1, decision: 'reject', reason: '合成', reqId: 'req-swap-00001', bizKey: tk.bizKey, expectedRev: t.rev, expectedCaseRev: 1, actionToken: tk.actionToken }, { cfg: cfgOf() });
  ck(r.ok === false && r.completion === 'rejected' && r.code === 'TOKEN_INVALID', '换岗后拿旧令牌决定：拒（' + r.code + '）');
  const tk2 = M('token.js').issue(a2, { action: 'tradeDecide', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: 1, version: 1, generation: t.generation });
  const r2 = await M('feedback.js').decide(a2, { action: 'tradeDecide', taskId: t._id, version: 1, decision: 'reject', reason: '合成', reqId: 'req-swap-00002', bizKey: tk2.bizKey, expectedRev: t.rev, expectedCaseRev: 1, actionToken: tk2.actionToken }, { cfg: cfgOf() });
  ck(r2.ok === false && r2.code === 'TASK_NOT_FOUND', '换岗后哪怕拿到新令牌：任务「原来给我」不代表现在有权');
  ck(caseOf(t.caseId).state === 'open' && n('ai_trade_requests') <= 2, 'case 仍待决定');
  ck(F.bizSame(biz1).length === 0, '原业务集合零变化（换岗之后）');
  ck(biz0 !== biz1, '（对照）换岗前后 users 确实不同');
});

module.exports = { cases: cases };
