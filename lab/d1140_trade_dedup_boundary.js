// d1140 · AI 贸易去重边界两处（A 路 10-10，接 Codex 20261010-0001 只读复核）
// 一、转运维核实：建件带服务端意图登记（业务键＋载荷哈希），请求键、业务键同时封；运维判「没办」前核业务链。
//   A01 转核实后换编号同意图重交 → 拦住；运维判没办后才能重交
//   A02 先由新编号办成、再转原编号 → 回「已办成」不建件；运维不可能判成「没办」
//   A03 业务链对不上（同业务已办成 / 旧件无证据）→ 运维判「没办」被拒
//   A04 跨请求同业务并发：转核实与新编号提交并发、两个编号并发转核实 → 结论一致、只一件
// 二、安排核实：目标、说明、重核原因进载荷哈希；在办槽同键改内容明确拒；事务提交时重核目标资格；改派后旧接收人看不到。
//   B01 同 reqId 改目标 / 说明 / 重核原因 → REQUEST_PAYLOAD_CONFLICT
//   B02 预检后、提交前目标停用 / 换单位 / 离开库管岗 → 拒、不建件
//   B03 核实子任务改派后，旧库管详情、待办都看不到
// 每项带反证：实现拷到临时目录改坏一处，子进程只跑该项，必须变红。
// 用法：node lab/d1140_trade_dedup_boundary.js   （全跑＋反证）；--only A01（子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const L = require('./load');
const api = L.load('cloudfunctions/api/index.js');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const S = F.S;
const VJS = 'cloudfunctions/aitrade/verify.js', STJS = 'cloudfunctions/aitrade/store.js', APIJS = 'cloudfunctions/api/index.js', FBJS = 'cloudfunctions/aitrade/feedback.js';

// ───────── 一、转运维核实 ─────────
const ai = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const ops = (uid, e) => { L.as('oT-' + uid); return api.main(Object.assign({ reqId: undefined }, e)); };
const rv = (uid, act, reqId) => ai(uid, { action: 'tradeReqVerifyOpen', writeAction: act, reqId: reqId });
const rvCases = () => (S.reqVerify || []).filter(c => /^rv_ai_/.test(c._id));
const reqDoc = (uid, act, reqId) => (S.ai_trade_requests || []).find(d => d.kind === 'req' && d.actorUserId === 'U-' + uid && d.action === act && d.reqId === reqId);
const bizDocs = () => (S.ai_trade_requests || []).filter(d => d.kind === 'biz');
function seedA() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  S.users.push({ _id: 'U-A2', _openid: 'oT-A2', name: '合成A2', role: 'admin', status: 'active', phoneVerified: true });
}
async function prefTok(uid) { const c = await ai(uid, { action: 'tradeConfig' }); return c && c.data && c.data.preferenceToken; }
async function pref(uid, reqId, tk, over) {
  tk = tk || await prefTok(uid);
  if (!tk) return { ok: false, code: 'NO_TOKEN' };
  return ai(uid, Object.assign({ action: 'tradeSavePreference', externalOptIn: true, expectedRev: 0, reqId: reqId, bizKey: tk.bizKey, actionToken: tk.actionToken }, over || {}));
}
const prefRev = async uid => { const c = await ai(uid, { action: 'tradeConfig' }); return c && c.data && c.data.preference ? c.data.preference.rev : -1; };
// 原请求业务事务中断（审计写失败）→ 结果未明
async function unknownPref(uid, reqId, tk) {
  S.__addThrowOn = { ai_trade_audit: 'database request timeout (lab)' };
  const r = await pref(uid, reqId, tk);
  S.__addThrowOn = null;
  return r;
}

T('A01', '转核实后换编号同意图重交：被业务键占位拦住；运维核业务链判「没办」后才能重交', async ck => {
  seedA();
  const tk = await prefTok('K1');
  const w = await unknownPref('K1', 'a01-pref-0001', tk);
  ck(!w.ok && w.completion === 'unknown' && (await prefRev('K1')) === 0, '原请求结果未明，没办成：' + w.code);
  const it = reqDoc('K1', 'tradeSavePreference', 'a01-pref-0001');
  ck(it && it.completion === 'pending' && it.bizKey === tk.bizKey && typeof it.payloadHash === 'string', '服务端留了意图登记（业务键＋载荷哈希）');
  const r = await rv('K1', 'tradeSavePreference', 'a01-pref-0001');
  const c = rvCases()[0];
  ck(r.ok && r.data.status === 'verify' && c && c.aiEvidence === 'intent' && c.bizKey === tk.bizKey && c.payloadHash === it.payloadHash && typeof c.aiBizDocId === 'string', '建件带业务键、载荷哈希、业务条号：' + JSON.stringify(r).slice(0, 100));
  const b = bizDocs().find(d => d._id === c.aiBizDocId);
  ck(b && b.completion === 'verify' && b.reqDocId === c.aiReqDocId && reqDoc('K1', 'tradeSavePreference', 'a01-pref-0001').completion === 'verify', '请求键、业务键同时封成占位');
  const tk2 = await prefTok('K1');
  ck(tk2 && tk2.bizKey === tk.bizKey, '（对照）重新拿的令牌业务键相同＝同一意图');
  const n = await pref('K1', 'a01-pref-0002', tk2);
  ck(!n.ok && n.code === 'REQ_VERIFYING' && (await prefRev('K1')) === 0, '换编号同意图重交：拦住（核实中），没办成：' + n.code);
  const vd = await ops('A1', { action: 'reqVerifyDecide', caseId: c._id, verdict: 'void', why: '只有意图没有结果' });
  ck(vd.ok && reqDoc('K1', 'tradeSavePreference', 'a01-pref-0001').code === 'VOIDED', '运维核业务链后判「没办」成功：' + JSON.stringify(vd).slice(0, 80));
  const n2 = await pref('K1', 'a01-pref-0003');
  ck(n2.ok && n2.data.rev === 1 && (await prefRev('K1')) === 1, '判没办后重交照常办成（失效的业务占位被覆盖）：' + JSON.stringify(n2).slice(0, 80));
  const old = await pref('K1', 'a01-pref-0001', tk);
  ck(!old.ok && old.code === 'VOIDED', '原编号再来仍是「没有受理」');
}, [VJS, "else if (intent) await R.add({ data: Object.assign({ _id: bid, kind: 'biz', reqDocId: rid }, seal) });", '']);

T('A02', '先由新编号办成、再转原编号：回「已办成」不建件；运维没有可判「没办」的件', async ck => {
  seedA();
  const tk = await prefTok('K1');
  const w = await unknownPref('K1', 'a02-pref-0001', tk);
  ck(!w.ok && w.completion === 'unknown', '原请求结果未明');
  const n = await pref('K1', 'a02-pref-0002', tk);
  ck(n.ok && n.data.rev === 1, '同意图换编号先办成');
  const r = await rv('K1', 'tradeSavePreference', 'a02-pref-0001');
  ck(r.ok && r.data.status === 'done' && r.data.viaBiz === true && r.data.orig && r.data.orig.rev === 1, '转原编号：同一业务已办成，照回结果：' + JSON.stringify(r).slice(0, 120));
  ck(rvCases().length === 0, '没建件（运维不会被要求判「没办」）');
  const again = await pref('K1', 'a02-pref-0001', tk);
  ck(again.ok && again.again === true && again.data.rev === 1, '原编号再交：回放同一业务的结果，不重办');
}, [VJS, "if (b && b.completion === 'done') {", 'if (false) {']);

T('A03', '运维判「没办」前核业务链：同业务已办成 / 业务条指向别处 / 旧件无证据 → 拒；只看原请求条不够', async ck => {
  seedA();
  const tk = await prefTok('K1');
  await unknownPref('K1', 'a03-pref-0001', tk);
  const r = await rv('K1', 'tradeSavePreference', 'a03-pref-0001');
  const c = rvCases()[0], b = bizDocs().find(d => d._id === c.aiBizDocId);
  ck(r.ok && c && b, '建了一件，业务条已封');
  b.completion = 'done'; b.orig = { rev: 1 };   // 业务链说：同一业务已办成（比如别处结清）——原请求条仍是占位
  const v1 = await ops('A1', { action: 'reqVerifyDecide', caseId: c._id, verdict: 'void', why: '原请求条只有占位' });
  ck(!v1.ok && /已由另一次提交办成/.test(v1.msg || '') && reqDoc('K1', 'tradeSavePreference', 'a03-pref-0001').completion === 'verify', '同业务已办成：判「没办」被拒，原请求条不动：' + JSON.stringify(v1));
  b.completion = 'verify'; delete b.orig; b.reqDocId = 'someone-else';
  const v2 = await ops('A1', { action: 'reqVerifyDecide', caseId: c._id, verdict: 'void', why: '原请求条只有占位' });
  ck(!v2.ok && /对不上/.test(v2.msg || ''), '业务条指向别的提交：拒：' + JSON.stringify(v2));
  b.reqDocId = c.aiReqDocId; const bk = c.aiBizDocId; delete c.aiBizDocId;   // G3：件上缺证据但不是旧件（仍带 aiEvidence）→ 照拒；真旧件（全无证据字段）出口见 d1510
  const v3 = await ops('A1', { action: 'reqVerifyDecide', caseId: c._id, verdict: 'void', why: '原请求条只有占位' });
  ck(!v3.ok && /缺业务链证据/.test(v3.msg || ''), '新件缺业务条号（证据不全）：拒：' + JSON.stringify(v3));
  c.aiBizDocId = bk;
  const v4 = await ops('A1', { action: 'reqVerifyDecide', caseId: c._id, verdict: 'void', why: '原请求条只有占位' });
  ck(v4.ok, '（对照）链对得上：照常判成');
  // 没走到意图登记的原请求（日志不存在）：封住请求键后它再也登记不了，可判
  seedA();
  const r2 = await rv('K1', 'tradeSavePreference', 'a03-pref-0009');
  const c2 = rvCases()[0];
  ck(r2.ok && c2.aiEvidence === 'noIntent' && c2.aiBizDocId === null, '日志不存在：件记 noIntent');
  const late = await pref('K1', 'a03-pref-0009');
  ck(!late.ok && late.code === 'REQ_VERIFYING' && !reqDoc('K1', 'tradeSavePreference', 'a03-pref-0009').bizKey, '迟到的原请求登记不了意图、办不成');
  const v5 = await ops('A1', { action: 'reqVerifyDecide', caseId: c2._id, verdict: 'void', why: '没走到业务' });
  ck(v5.ok, 'noIntent 件可判「没办」');
}, [APIJS, '  { const bm = await aiBizChainMsg(c, x); if (bm) return fail(bm); }\n', '']);

T('A04', '跨请求同业务并发：转核实与新编号提交并发 → 结论一致；两个编号并发转核实 → 只一件', async ck => {
  seedA();
  const tk = await prefTok('K1');
  await unknownPref('K1', 'a04-pref-0001', tk);
  const [r, n] = await Promise.all([rv('K1', 'tradeSavePreference', 'a04-pref-0001'), pref('K1', 'a04-pref-0002', tk)]);
  const rev = await prefRev('K1'), open = rvCases().filter(c => c.status === 'open');
  const consistent = (r.data && r.data.status === 'verify' && !n.ok && n.code === 'REQ_VERIFYING' && rev === 0 && open.length === 1)
    || (r.data && r.data.status === 'done' && n.ok && rev === 1 && open.length === 0);
  ck(r.ok && consistent, '并发一：要么封住（核实中、没办）要么已办成（不建件），不会「件开着而业务已办」：' + JSON.stringify([r.data && r.data.status, n.code || 'ok', rev, open.length]));
  // 两个编号都结果未明，并发转核实
  seedA();
  const tk2 = await prefTok('K1');
  await unknownPref('K1', 'a04-pref-0011', tk2);
  await unknownPref('K1', 'a04-pref-0012', tk2);
  const [x, y] = await Promise.all([rv('K1', 'tradeSavePreference', 'a04-pref-0011'), rv('K1', 'tradeSavePreference', 'a04-pref-0012')]);
  ck(x.ok && y.ok && x.data.status === 'verify' && y.data.status === 'verify' && x.data.caseId === y.data.caseId && rvCases().length === 1, '并发二：同一业务只一件，两个编号回同一件：' + JSON.stringify([x.data, y.data]).slice(0, 160));
  const z = await pref('K1', 'a04-pref-0013', tk2);
  ck(!z.ok && z.code === 'REQ_VERIFYING' && (await prefRev('K1')) === 0, '第三个编号同意图：拦住');
}, [VJS, "if (b && b.completion === 'verify') return { ok: true, data: { status: 'verify', caseId: b.verifyCase, again: true, viaBiz: true }, completion: 'done' };", '']);

// ───────── 二、安排核实 ─────────
const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }] }, over || {});
const cfg = () => S.ai_trade_config.find(c => c._id === 'CONFIG');
async function seedB() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  S.users.push({ _id: 'U-K4', _openid: 'oT-K4', name: '合成K4', role: 'keeper', status: 'active', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' });
  F.tradeOn({ responsibility: { companyDeciders: ['U-B0', 'U-B1'], keeperOwners: ['U-K1', 'U-K4'] } });
  F.singleKeeper();   // 2026-10-12 按岗位派后另两位库管岗也是候选；本文件测的是去重／边界，保持候选只有 K1、K4
  await M('store.js').upsertCase(cand(), { cfg: cfg(), users: S.users });
}
const cs0 = () => S.ai_trade_cases[0];
const tasks = () => (S.ai_trade_tasks || []).filter(t => !t.docKind);
const subs = () => tasks().filter(t => t.taskKind === 'verify');
const slots = () => (S.ai_trade_tasks || []).filter(t => t.docKind === 'verifySlot');
const dTask = uid => tasks().find(t => t.taskKind === 'decide' && t.userId === 'U-' + uid);
const byId = id => (S.ai_trade_tasks || []).find(t => t._id === id);
const send = ai;
const detailR = (uid, taskId) => send(uid, { action: 'tradeDetail', taskId: taskId });
const detail = async (uid, taskId) => { const r = await detailR(uid, taskId); return r && r.ok ? r.data : null; };
const tokOf = (d, a) => d && (d.allowedActions || []).find(x => x.action === a);
async function prep(uid) { const t = dTask(uid), d = await detail(uid, t._id), k = tokOf(d, 'tradeVerifyOpen'); return { t: t, d: d, k: k }; }
const vev = (p, reqId, over) => {
  const tg = (p.d.verify.targets || [])[0] || { id: 'U-K1', tk: 'x' };
  return Object.assign({ action: 'tradeVerifyOpen', taskId: p.t._id, version: p.d.version, expectedRev: p.d.rev, targetUserId: tg.id, targetKey: tg.tk,
    note: '请核对 16 规格库存和库龄', reqId: reqId, actionToken: p.k && p.k.actionToken, bizKey: p.k && p.k.bizKey }, over || {});
};
const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
const issue = async (uid, action, t) => M('token.js').issue(await actorOf(uid), { action: action, targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion, generation: t.generation || 0 });
const tick = () => new Promise(r => setImmediate(r));
// 预检读完 K1（还活着）后卡住，期间改库，再放行进事务
async function withMidChange(run, change) {
  let rel; const p = new Promise(r => { rel = r; });
  S.__hold = { col: 'users', after: true, when: w => w && w.role === 'keeper', p: p };   // 2026-10-12 预检改为按岗位查库管岗列表（不再按 _id 单读），卡点跟着改成这条查询
  const pr = run();
  for (let i = 0; i < 200 && S.__hold; i++) await tick();
  const caught = !S.__hold;
  for (let i = 0; i < 5; i++) await tick();
  change(); rel();
  const r = await pr; S.__hold = null;
  return { r: r, caught: caught };
}

T('B01', '同 reqId 改目标 / 说明 / 重核原因：明确拒 REQUEST_PAYLOAD_CONFLICT，不悄悄回原件', async ck => {
  await seedB(); const p = await prep('B0');
  const a = await send('B0', vev(p, 'b01-open-0001'));
  ck(a.ok && subs().length === 1, '先建成一件');
  const t = await send('B0', vev(p, 'b01-open-0001', { targetUserId: 'U-K4', targetKey: p.d.verify.targets[1].tk }));
  const n = await send('B0', vev(p, 'b01-open-0001', { note: '改了说明' }));
  const s = await send('B0', vev(p, 'b01-open-0001', { note: '请核对 16 规格库存和库龄  ' }));
  ck(!t.ok && t.code === 'REQUEST_PAYLOAD_CONFLICT' && !n.ok && n.code === 'REQUEST_PAYLOAD_CONFLICT', '改目标、改说明：都明确拒：' + t.code + '/' + n.code);
  ck(s.ok && s.again === true && s.data.taskId === a.data.taskId, '（对照）只多了首尾空格＝同内容：回放');
  // 重核原因：第一轮反馈后发起重新核实，再用同 reqId 改原因
  const kd = await detail('K1', a.data.taskId), kt = tokOf(kd, 'tradeFeedback');
  await send('K1', { action: 'tradeFeedback', taskId: a.data.taskId, version: kd.version, expectedRev: kd.rev, expectedCaseRev: kd.caseRev, outcome: 'discrepancy', details: {}, reason: '对不上', reqId: 'b01-fb-000001', actionToken: kt.actionToken, bizKey: kt.bizKey });
  const p2 = await prep('B0');
  const r1 = await send('B0', vev(p2, 'b01-re-00001', { reverify: true, reason: '按资料重点核' }));
  const r2 = await send('B0', vev(p2, 'b01-re-00001', { reverify: true, reason: '换个原因' }));
  ck(r1.ok && r1.data.round === 2 && !r2.ok && r2.code === 'REQUEST_PAYLOAD_CONFLICT', '同 reqId 改重核原因：拒：' + r2.code);
  ck(subs().length === 2 && byId(r1.data.taskId).reverifyReason === '按资料重点核' && byId(a.data.taskId).userId === 'U-K1' && byId(a.data.taskId).note === '请核对 16 规格库存和库龄', '已建的件内容都没被改');
}, [VJS, "reverify: re, targetUserId: ev.targetUserId, note: ev.note.trim(), reason: re ? ev.reason.trim() : null };", 'reverify: re };']);

T('B02', '提交时重核目标资格：预检之后目标停用 / 换单位 / 离开库管岗 → 拒、不建件', async ck => {
  await seedB(); const p = await prep('B0');
  const k1 = () => S.users.find(u => u._id === 'U-K1');
  const a = await withMidChange(() => send('B0', vev(p, 'b02-open-0001')), () => { k1().status = 'disabled'; });
  ck(a.caught && !a.r.ok && a.r.code === 'VERIFY_TARGET_INVALID' && a.r.data && a.r.data.input && a.r.data.input.note, '预检时在职、提交前停用：拒 VERIFY_TARGET_INVALID、带回表单：' + a.r.code);
  k1().status = 'active';
  const b = await withMidChange(() => send('B0', vev(p, 'b02-open-0002')), () => { k1().orgUnit = '电商分公司'; });
  ck(b.caught && !b.r.ok && b.r.code === 'VERIFY_TARGET_CHANGED', '提交前换单位：拒 VERIFY_TARGET_CHANGED：' + b.r.code);
  k1().orgUnit = '仓储物流分公司';
  const c = await withMidChange(() => send('B0', vev(p, 'b02-open-0003')), () => { k1().role = 'purchase'; });   // 2026-10-12 按岗位：离开库管岗＝不再是候选
  ck(c.caught && !c.r.ok && c.r.code === 'VERIFY_TARGET_INVALID', '提交前离开库管岗（改成采购岗）：拒：' + c.r.code);
  ck(subs().length === 0 && slots().length === 0 && JSON.stringify(cs0().taskIds) === JSON.stringify([p.t._id].concat(cs0().taskIds.filter(x => x !== p.t._id))), '都没建件、没占槽');
  k1().role = 'keeper';
  const p2 = await prep('B0');
  const ok = await send('B0', vev(p2, 'b02-open-0004'));
  ck(ok.ok && subs().length === 1, '（对照）恢复后照常建成');
}, [VJS, "if (!u || !recipients.valid(u, 'keeper', 'verify', await gate.newGateOn(store.biz)) || !canRead(u, cs)) throw", 'if (!u) throw',
  "if (targetKey(u) !== ev.targetKey) throw new Rej('VERIFY_TARGET_CHANGED', '这位库管的单位或岗位有变化，请刷新', { input: input });\n      const now", 'const now']);

T('B03', '核实子任务改派后：旧库管详情、待办都看不到；新库管看得到', async ck => {
  await seedB(); const p = await prep('B0');
  const r = await send('B0', vev(p, 'b03-open-0001')); const sub = byId(r.data.taskId);
  const d0 = await detail('K1', sub._id);
  ck(!!d0, '（对照）改派前 K1 看得到');
  const k = await issue('B0', 'tradeAssign', sub);
  const a = await send('B0', { action: 'tradeAssign', taskId: sub._id, version: cs0().currentVersion, expectedRev: sub.rev, targetUserId: 'U-K4', reason: 'K1 休假', reqId: 'b03-asg-0001', actionToken: k.actionToken, bizKey: k.bizKey });
  const nw = subs().find(t => t.userId === 'U-K4');
  ck(a.ok && nw, '改派成功：' + a.code);
  const od = await detailR('K1', sub._id);
  ck(!od.ok && od.code === 'TASK_NOT_FOUND', '旧库管打开原子任务：TASK_NOT_FOUND：' + JSON.stringify(od).slice(0, 80));
  const l = await send('K1', { action: 'tradeList', tab: 'mine' });
  const rows = (l.data && (l.data.items || l.data.rows)) || [];
  ck(l.ok && !rows.some(x => (x.taskId || x._id) === sub._id), '旧库管待办里没有这条');
  const nd = await detail('K4', nw._id);
  ck(nd && nd.verifyReq && nd.verifyReq.note === sub.note, '新库管看得到');
  ck(byId(sub._id).state === 'transferred' && byId(sub._id).recipientScope === 'revoked', '原子任务：已转出、收件范围收回');
}, [FBJS, "task.slotId ? { recipientScope: 'revoked', priorRecipientScope: task.recipientScope || null } : {}", '{}']);

// ───────── 跑 ─────────
async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
    S.__throwOn = null; S.__addThrowOn = null; S.__hold = null;
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1140-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'cloudfunctions/api', 'lab/aitrade', 'lab/stubs', 'lab/node_modules/wx-server-sdk']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true, dereference: true });
    fs.copyFileSync(path.join(HERE, 'load.js'), path.join(tmp, 'lab', 'load.js'));
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 90000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' + String(o.stderr || '').slice(0, 200) };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d1140】AI 贸易 · 去重边界（转运维核实封业务键＋安排核实内容进哈希）');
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
  console.log('\nd1140：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
