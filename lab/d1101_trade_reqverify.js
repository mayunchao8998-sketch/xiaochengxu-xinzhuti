// d1101 · AI 贸易写动作「结果未明 → 转运维核实」tradeReqVerifyOpen（Codex 10-09 §三 选 B）
// aitrade 侧用 aitrade 夹具、api 侧用 lab/load.js 加载真本，两边共用同一个内存库（lab/stubs/wx-server-sdk.js）。
// 覆盖：原结果已成功 / 已拒绝不建件；日志读失败不建件；日志不存在（权威结果未知）建件、占位挡住迟到的原写入；
//       运维只能判「没办」、判后提交人重查得「没有受理」；本人件换人判；api 侧读失败不自动结清。
// 每项带反证：把实现拷到临时目录、改坏一处，子进程只跑该项，必须变红。
// 用法：node lab/d1101_trade_reqverify.js              （全跑＋反证）
//       node lab/d1101_trade_reqverify.js --only R04  （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const L = require('./load');
const api = L.load('cloudfunctions/api/index.js');
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });

const S = F.S;
const ai = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const ops = (uid, e) => { L.as('oT-' + uid); return api.main(Object.assign({ reqId: undefined }, e)); };
const rv = (uid, act, reqId, over) => ai(uid, Object.assign({ action: 'tradeReqVerifyOpen', writeAction: act, reqId: reqId }, over || {}));
const rvCases = () => (S.reqVerify || []).filter(c => /^rv_ai_/.test(c._id));
const reqDoc = (uid, act, reqId) => (S.ai_trade_requests || []).find(d => d.kind === 'req' && d.actorUserId === 'U-' + uid && d.action === act && d.reqId === reqId);
function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
  S.users.push({ _id: 'U-A2', _openid: 'oT-A2', name: '合成A2', role: 'admin', status: 'active', phoneVerified: true });
}
// 本人提醒偏好：一次真实写（tradeConfig 给令牌，tradeSavePreference 走 runWrite）
async function pref(uid, reqId, over) {
  const c = await ai(uid, { action: 'tradeConfig' });
  const tk = c && c.data && c.data.preferenceToken;
  if (!tk) return { ok: false, code: 'NO_TOKEN' };
  return ai(uid, Object.assign({ action: 'tradeSavePreference', externalOptIn: true, expectedRev: 0, reqId: reqId, bizKey: tk.bizKey, actionToken: tk.actionToken }, over || {}));
}
const prefRev = async uid => { const c = await ai(uid, { action: 'tradeConfig' }); return c && c.data && c.data.preference ? c.data.preference.rev : -1; };   // 从本人设置读，不猜存放编号
const VJS = 'cloudfunctions/aitrade/verify.js', STJS = 'cloudfunctions/aitrade/store.js', APIJS = 'cloudfunctions/api/index.js';

T('R01', '原结果已成功：照回原结果，不建件、日志不动', async ck => {
  seed();
  const w = await pref('K1', 'r01-pref-0001');
  ck(w.ok && w.data && w.data.rev === 1, '先真写成一次：' + JSON.stringify(w).slice(0, 100));
  const d0 = JSON.stringify(reqDoc('K1', 'tradeSavePreference', 'r01-pref-0001'));
  const r = await rv('K1', 'tradeSavePreference', 'r01-pref-0001');
  ck(r.ok && r.data.status === 'done' && r.data.orig && r.data.orig.rev === 1, '回「已办成」并带原结果：' + JSON.stringify(r).slice(0, 120));
  ck(rvCases().length === 0, '没建核实件');
  ck(JSON.stringify(reqDoc('K1', 'tradeSavePreference', 'r01-pref-0001')) === d0, '请求日志原样（不改成占位、不补写）');
}, [VJS, "if (d && d.completion === 'done') return", "if (false) return"]);

T('R02', '原结果已拒绝：照原样拒，不建件', async ck => {
  seed();
  const w = await pref('K1', 'r02-pref-0001', { expectedRev: 5 });
  ck(!w.ok && w.code && w.code !== 'WRITE_UNCONFIRMED', '先真拒一次（版本不对）：' + JSON.stringify(w).slice(0, 100));
  const d = reqDoc('K1', 'tradeSavePreference', 'r02-pref-0001');
  ck(d && d.completion === 'rejected', '日志里是 rejected');
  const r = await rv('K1', 'tradeSavePreference', 'r02-pref-0001');
  ck(!r.ok && r.code === w.code && r.again === true, '照原样拒（同码）：' + JSON.stringify(r).slice(0, 120));
  ck(rvCases().length === 0 && reqDoc('K1', 'tradeSavePreference', 'r02-pref-0001').completion === 'rejected', '没建件、日志没被改成占位');
}, [VJS, "if (d) return Object.assign(rejected(d.code, d.msg), { again: true });", "if (false) return null;"]);

T('R03', '日志读失败：回「结果未明」，不建件、不占位（不能推断未受理）', async ck => {
  seed();
  S.__throwOn = { ai_trade_requests: 'database request timeout' };
  const r = await rv('K1', 'tradeSavePreference', 'r03-pref-0001');
  S.__throwOn = null;
  ck(!r.ok && r.code === 'REQUEST_READ_FAILED' && r.completion === 'unknown', '结果未明：' + JSON.stringify(r).slice(0, 120));
  ck(rvCases().length === 0 && !reqDoc('K1', 'tradeSavePreference', 'r03-pref-0001'), '没建件、没写占位');
  const w = await pref('K1', 'r03-pref-0001');
  ck(w.ok && w.data.rev === 1, '读恢复后原请求照常能办（没被误占）');
}, [VJS, "const d = await store.getDoc(R, rid);", "const d = await store.getDoc(R, rid).catch(() => null);"]);

T('R04', '日志不存在＝权威结果未知：建件＋同事务占位；重复转回同一件；迟到的原写入提交不了；本人重查是「核实中」', async ck => {
  seed();
  const before = F.snapBiz();
  const r = await rv('K1', 'tradeSavePreference', 'r04-pref-0001', { taskId: 'no-such-task' });
  const c = rvCases();
  ck(r.ok && r.data.status === 'verify' && r.data.again === false && c.length === 1 && c[0]._id === r.data.caseId, '建了一件：' + JSON.stringify(r).slice(0, 120));
  ck(c[0].source === 'aitrade' && c[0].status === 'open' && c[0].openid === 'oT-K1' && c[0].action === 'tradeSavePreference' && c[0].auditRef.taskId === null, '件来源 aitrade、本人、未核的任务号不记');
  const d = reqDoc('K1', 'tradeSavePreference', 'r04-pref-0001');
  ck(d && d.completion === 'verify' && d.verifyCase === c[0]._id && !d.orig, '请求日志占位 verify，没有补写成功');
  ck((S.ai_trade_audit || []).some(a => a.action === 'tradeReqVerifyOpen' && a.objectRef === c[0]._id), '审计一条');
  const r2 = await rv('K1', 'tradeSavePreference', 'r04-pref-0001');
  ck(r2.ok && r2.data.status === 'verify' && r2.data.caseId === c[0]._id && r2.data.again === true && rvCases().length === 1, '再转一次回同一件');
  const late = await pref('K1', 'r04-pref-0001');
  ck(!late.ok && late.code === 'REQ_VERIFYING' && (await prefRev('K1')) === 0, '迟到的原写入（同编号）提交不了：' + JSON.stringify(late).slice(0, 100));
  const st = await ai('K1', { action: 'tradeRequestStatus', writeAction: 'tradeSavePreference', reqId: 'r04-pref-0001' });
  ck(!st.ok && st.code === 'REQ_VERIFYING' && st.completion === 'unknown', '本人重查：核实中（不是成功也不是没受理）');
  const oth = await ai('B0', { action: 'tradeRequestStatus', writeAction: 'tradeSavePreference', reqId: 'r04-pref-0001' });
  ck(!oth.ok && oth.code === 'REQUEST_NOT_FOUND', '别人拿同编号查不到这件');
  ck(F.bizSame(before).length === 0, '业务集合零改动');
}, [STJS, "if (p.completion === 'verify') return unknown('REQ_VERIFYING'", "if (false) return unknown('REQ_VERIFYING'",
  "if (d.completion === 'verify') return unknown('REQ_VERIFYING'", "if (false) return unknown('REQ_VERIFYING'"]);

T('R05', '参数：不是登记的写动作 / 转核实自己 / 编号不合格 → 拒，不建件', async ck => {
  seed();
  const a = await rv('K1', 'tradeAsk', 'r05-ask-00001');
  const b = await rv('K1', 'tradeReqVerifyOpen', 'r05-self-0001');
  const c = await rv('K1', 'tradeSavePreference', 'x');
  ck(!a.ok && a.code === 'BAD_REQUEST' && !b.ok && b.code === 'BAD_REQUEST' && !c.ok && c.code === 'BAD_REQUEST', '三种都 BAD_REQUEST');
  ck(rvCases().length === 0 && !(S.ai_trade_requests || []).length, '没建件、没写日志');
}, [VJS, "if (writeActions.indexOf(act) < 0 || act === 'tradeReqVerifyOpen' ||", "if ("]);

T('R06', '运维侧：列出 AI 件（只给「没办」）；判「已办成」被拒；判「没办」→ 日志改 VOIDED、件关、提交人重查得「没有受理」；原样重判回 again', async ck => {
  seed();
  const r = await rv('B0', 'tradeDecide', 'r06-decide-01');
  ck(r.ok && r.data.status === 'verify', '领导的决定结果未明，转了一件');
  const q = await ops('A1', { action: 'qReqVerify' });
  const it = q.ok && (q.data.list || []).find(x => x._id === r.data.caseId);
  ck(it && it.src === 'aitrade' && it.noDone === true && it.canVoid === true && it.recheck === false && it.mine === false, '运维列表有这件、只给「没办」：' + JSON.stringify(it || q).slice(0, 160));
  const dn = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'done', why: '看着办成了' });
  ck(!dn.ok && reqDoc('B0', 'tradeDecide', 'r06-decide-01').completion === 'verify', '判「已办成」被拒（不能替 AI 补写成功）：' + JSON.stringify(dn));
  const vd = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '日志只有占位' });
  const d = reqDoc('B0', 'tradeDecide', 'r06-decide-01'), c = rvCases()[0];
  ck(vd.ok && d.completion === 'rejected' && d.code === 'VOIDED' && d.verified && d.verified.byOpenid === 'oT-A1' && c.status === 'closed' && c.verdict === 'void', '判「没办」：日志 VOIDED、件关');
  const st = await ai('B0', { action: 'tradeRequestStatus', writeAction: 'tradeDecide', reqId: 'r06-decide-01' });
  ck(!st.ok && st.code === 'VOIDED' && st.completion !== 'unknown', '提交人重查：没有受理（权威拒）');
  const again = await rv('B0', 'tradeDecide', 'r06-decide-01');
  ck(!again.ok && again.code === 'VOIDED' && rvCases().length === 1, '再转核实：照回没受理，不另建件');
  const rp = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '日志只有占位' });
  ck(rp.ok && rp.data.again === true, '同一运维原样重判：again');
  const oth = await ops('A2', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '日志只有占位' });
  ck(!oth.ok, '另一位运维不能冒充原样重判');
  const q2 = await ops('A1', { action: 'qReqVerify' });
  ck(q2.ok && !(q2.data.list || []).some(x => x._id === r.data.caseId), '列表里没了');
}, [APIJS, "if (verdict !== 'void') return fail('AI 提交只能判没办');", "if (false) return null;"]);

T('R07', '本人件：运维自己的 AI 写动作转核实，有别的运维时须换人判', async ck => {
  seed();
  const r = await rv('A1', 'tradeRunScan', 'r07-scan-0001');
  ck(r.ok && r.data.status === 'verify' && rvCases()[0].openid === 'oT-A1', '运维的手动扫描结果未明，转了一件');
  const q = await ops('A1', { action: 'qReqVerify' });
  ck(q.ok && (q.data.list || []).some(x => x._id === r.data.caseId && x.mine === true), '列表标「本人件」');
  const self = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '我自己的没办' });
  ck(!self.ok && /另一位运维/.test(self.msg || '') && reqDoc('A1', 'tradeRunScan', 'r07-scan-0001').completion === 'verify', '本人判被拒：' + JSON.stringify(self));
  const o = await ops('A2', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '看了没办' });
  ck(o.ok && reqDoc('A1', 'tradeRunScan', 'r07-scan-0001').code === 'VOIDED', '另一位运维判成');
}, [APIJS, "  if (c.status !== 'open') return fail('这一件刚处理过');\n  let self = false;\n  if (String(c.openid) === String(me._openid || '')) {", "  if (c.status !== 'open') return fail('这一件刚处理过');\n  let self = false;\n  if (false) {"]);

T('R08', 'api 侧读日志失败：不自动结清、不给「没办」、判也拒；恢复后照常', async ck => {
  seed();
  const r = await rv('S1', 'tradeMarkRead', 'r08-read-00001');
  ck(r.ok && r.data.status === 'verify', '转了一件');
  S.__throwOn = { ai_trade_requests: 'database request timeout' };
  const q = await ops('A1', { action: 'qReqVerify' });
  const it = q.ok && (q.data.list || []).find(x => x._id === r.data.caseId);
  const dv = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '先判没办' });
  S.__throwOn = null;
  ck(it && it.recheck === true && it.canVoid === false && rvCases()[0].status === 'open', '读失败：件还开着、只给重查：' + JSON.stringify(it || q).slice(0, 140));
  ck(!dv.ok && reqDoc('S1', 'tradeMarkRead', 'r08-read-00001').completion === 'verify', '读失败时判「没办」也拒');
  const q2 = await ops('A1', { action: 'qReqVerify' });
  ck(q2.ok && (q2.data.list || []).some(x => x._id === r.data.caseId && x.canVoid === true), '恢复后照常给「没办」');
}, [APIJS, "catch (err) { return docAbsentErr(err) ? { x: null } : { err: true }; }", "catch (err) { return { x: null }; }"]);

T('R09', '日志已不是占位（被别处结清）：运维列表自动结清，不再给判', async ck => {
  seed();
  const r = await rv('P1', 'tradeSaveDemand', 'r09-demand-001');
  const d = reqDoc('P1', 'tradeSaveDemand', 'r09-demand-001');
  d.completion = 'rejected'; d.code = 'VOIDED';
  const q = await ops('A1', { action: 'qReqVerify' });
  ck(q.ok && !(q.data.list || []).some(x => x._id === r.data.caseId) && rvCases()[0].status === 'closed' && rvCases()[0].verdict === 'auto', '自动结清（verdict auto）');
  const dv = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '再判' });
  ck(!dv.ok, '结清后不能再判');
}, [APIJS, "if (!a.err && !(a.x && a.x.completion === 'verify')) {", "if (false) {"]);

// 2026-10-10 x1010（本版五优先·通知直达）：判「没办」给提交人的通知原落欢迎页 → 直达这件所在的 AI 建议详情（带任务号、unk=1 出共用半屏）；
//   建件时没核到本人任务号的落 AI 建议列表；只有一位运维判本人件，给领导的知会原落「我的」（无入口）→ 落通知列表（没挂对象的知会正文就是那一行）
T('R10', '判「没办」的通知直达：有任务号→该任务详情 unk=1；没有→AI 建议列表；本人件知会→通知列表', async ck => {
  seed();
  S.ai_trade_tasks = S.ai_trade_tasks || [];
  S.ai_trade_tasks.push({ _id: 'tk-r10-0001', userId: 'U-B0', caseId: 'case-r10', version: 2, state: 'open' });
  const r = await rv('B0', 'tradeDecide', 'r10-decide-01', { taskId: 'tk-r10-0001' });
  ck(r.ok && rvCases()[0].auditRef.taskId === 'tk-r10-0001', '建件记下本人任务号');
  const vd = await ops('A1', { action: 'reqVerifyDecide', caseId: r.data.caseId, verdict: 'void', why: '日志只有占位' });
  const n1 = (S.notices || []).filter(x => x.to === 'oT-B0' && x.event === 'reqVerifyDecide');
  ck(vd.ok && n1.length === 1 && n1[0].page === 'pages/aitrade/detail?taskId=tk-r10-0001&unk=1', '提交人通知直达任务详情：' + JSON.stringify(n1.map(x => x.page)));
  const r2 = await rv('K1', 'tradeSavePreference', 'r10-pref-0001', { taskId: 'no-such-task' });
  await ops('A1', { action: 'reqVerifyDecide', caseId: r2.data.caseId, verdict: 'void', why: '日志只有占位' });
  const n2 = (S.notices || []).filter(x => x.to === 'oT-K1' && x.event === 'reqVerifyDecide');
  ck(n2.length === 1 && n2[0].page === 'pages/aitrade/list', '没核到任务号：落 AI 建议列表：' + JSON.stringify(n2.map(x => x.page)));
  ck(!(S.notices || []).some(x => /welcome/.test(String(x.page || ''))), '不再有落欢迎页的通知');
  S.users = S.users.filter(u => u._id !== 'U-A2');
  const r3 = await rv('A1', 'tradeRunScan', 'r10-scan-0001');
  const sv = await ops('A1', { action: 'reqVerifyDecide', caseId: r3.data.caseId, verdict: 'void', why: '只我一个运维' });
  const n3 = (S.notices || []).filter(x => x.event === 'reqVerifySelf');
  ck(sv.ok && n3.length >= 1 && n3.every(x => x.page === 'pages/notices/index'), '本人件知会落通知列表：' + JSON.stringify(n3.map(x => x.to + '→' + x.page)));
}, [APIJS, "'pages/aitrade/detail?taskId=' + aiTask + '&unk=1' : 'pages/aitrade/list'", "'pages/welcome/index' : 'pages/welcome/index'"]);

// 2026-10-10 x1010 第二批（审核派：普通件判定通知也不落欢迎页）：非 AI 的核实件——
//   没办：提交时记下的对象（c.obj）找得到 → 直达该对象（计划 detail?plan= / 出库单 detail?id=），提交人在原对象上照现有按钮重提；新建类没对象 → 通知列表；
//   已办成：核到的那张单按集合认类型（原来一律当出库单 detail?id=，计划会开错）；绝无欢迎页
T('R11', '普通件判定通知：没办有对象→该对象详情；没对象→通知列表；已办成按集合认类型；无欢迎页', async ck => {
  seed();
  ['plans', 'orders', 'requests', 'customer_stock_jobs', 'reqResults', 'reqVerify'].forEach(k => { S[k] = S[k] || []; });
  const old = Date.now() - 120000;
  const mk = (n, act, obj) => {
    const rid = 'r11root' + n + '-000000000000';
    S.reqResults.push({ _id: rid, openid: 'oT-B0', action: act, obj: obj, digest: 'x', code: 'verify', verifyCase: 'rv_' + rid, at: new Date(old), atMs: old, dv: 2 });
    S.reqVerify.push({ _id: 'rv_' + rid, rootReqId: rid, fromReqId: rid, openid: 'oT-B0', action: act, actName: '一次提交', obj: obj, objNo: '', summary: '', trace: { state: 'none', hits: [] }, at: new Date(old), atMs: old, status: 'open' });
    return { rid: rid, cid: 'rv_' + rid };
  };
  const pageOf = rid => (S.notices || []).filter(x => x.to === 'oT-B0' && x.event === 'reqVerifyDecide' && x.round === 'rv_' + rid).map(x => x.bizType + '|' + x.page);
  S.plans.push({ _id: 'pl-r11-a', schemeCode: 'JH-R11A', status: 'pending', _openid: 'oT-B0', orgUnit: '公司领导' });
  const a = mk('a', 'updateMyPlan', 'pl-r11-a');
  const va = await ops('A1', { action: 'reqVerifyDecide', caseId: a.cid, verdict: 'void', why: '没写进去' });
  ck(va.ok && JSON.stringify(pageOf(a.rid)) === JSON.stringify(['plan|pages/detail/index?plan=pl-r11-a']), '没办＋对象是计划 → 直达这张计划：' + JSON.stringify(va.ok ? pageOf(a.rid) : va));
  const b = mk('b', 'submitPlan', '');
  const vb = await ops('A1', { action: 'reqVerifyDecide', caseId: b.cid, verdict: 'void', why: '没写进去' });
  ck(vb.ok && JSON.stringify(pageOf(b.rid)) === JSON.stringify(['|pages/notices/index']), '没办＋新建类没对象 → 通知列表：' + JSON.stringify(vb.ok ? pageOf(b.rid) : vb));
  const c = mk('c', 'updateMyPlan', 'no-such-obj-r11');
  const vc = await ops('A1', { action: 'reqVerifyDecide', caseId: c.cid, verdict: 'void', why: '没写进去' });
  ck(vc.ok && JSON.stringify(pageOf(c.rid)) === JSON.stringify(['|pages/notices/index']), '没办＋对象找不到 → 通知列表：' + JSON.stringify(vc.ok ? pageOf(c.rid) : vc));
  const d = mk('d', 'verifyOrder', 'od-r11-d');
  S.orders.push({ _id: 'od-r11-d', code: 'CK-R11D', status: 'pending', reqTrail: [d.rid] });
  const vd = await ops('A1', { action: 'reqVerifyDecide', caseId: d.cid, verdict: 'done', why: '单上有', bizNo: 'CK-R11D' });
  ck(vd.ok && JSON.stringify(pageOf(d.rid)) === JSON.stringify(['order|pages/detail/index?id=od-r11-d']), '已办成＋出库单 → 照旧 detail?id=：' + JSON.stringify(vd.ok ? pageOf(d.rid) : vd));
  const e = mk('e', 'updateMyPlan', 'pl-r11-e');
  S.plans.push({ _id: 'pl-r11-e', schemeCode: 'JH-R11E', status: 'pending', _openid: 'oT-B0', orgUnit: '公司领导', reqTrail: [e.rid] });
  const ve = await ops('A1', { action: 'reqVerifyDecide', caseId: e.cid, verdict: 'done', why: '单上有', bizNo: 'JH-R11E' });
  ck(ve.ok && JSON.stringify(pageOf(e.rid)) === JSON.stringify(['plan|pages/detail/index?plan=pl-r11-e']), '已办成＋计划 → detail?plan=（原来当出库单 detail?id= 开错）：' + JSON.stringify(ve.ok ? pageOf(e.rid) : ve));
  ck(!(S.notices || []).some(x => /welcome/.test(String(x.page || ''))), '不再有落欢迎页的通知');
}, [APIJS, "page: tg ? tg.page : 'pages/notices/index'", "page: tg ? tg.page : 'pages/welcome/index'"]);

// ───────── 跑 ─────────
async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
    S.__throwOn = null;
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1101-'));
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
  console.log('\n【d1101】AI 贸易 · 结果未明转运维核实（tradeReqVerifyOpen）');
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
  console.log('\nd1101：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
