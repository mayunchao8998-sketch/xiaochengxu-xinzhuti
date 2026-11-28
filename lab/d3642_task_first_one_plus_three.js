// d3642 · 问092-2 #17 实测：同一天 1 条任务通知＋3 条主动提醒（remind），每人每天上限 3。实测领用顺序、实发顺序、被顺延的那条及原因。
// 场景甲：3 条提醒先入队、任务后入队；场景乙：任务先入队、3 条提醒后入队。两种次序下任务通知都必须发出，合计 3 条，被顺延的一定是提醒。
// REVERT=first（去掉任务优先的让位）载入改坏的 notify.js，场景甲必须变红（任务被挤掉）。
'use strict';
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000;
function loadNotify() {
  const rev = process.env.REVERT;
  const p = path.join(F.FN_DIR, 'notify.js');
  if (!rev) return require(p);
  let s = fs.readFileSync(p, 'utf8'); const o = s;
  if (rev === 'first') s = s.replace('  if (d.remind === true) {\n    const sentN', '  if (false) {\n    const sentN');
  if (s === o) throw new Error('反证没改到代码');
  const tmp = path.join(F.FN_DIR, '__rev_notify.js'); fs.writeFileSync(tmp, s);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
(async () => {
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0', 'U-S1', 'U-P1', 'U-A1'], environment: 'test' };
  const cand = (i, type) => ({ type: type, priorityClass: 'important', scopeKey: 'role:boss', specKey: 'SPEC-' + i, primaryBusinessRef: 'MS-' + i, ownerScope: 'company', material: { i }, facts: { i }, scenarios: [], sourceManifest: [], policyVersion: 'fixture-1', configRev: 1, needs: [{ taskKind: 'decide', role: 'boss' }] });
  const bjAt = (h, m) => Date.parse('2026-10-02T16:00:00Z') + (h * 60 + (m || 0)) * MIN;   // 北京 2026-10-03 h:m
  const seed = users => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    const pf = users.map(u => ({ _id: M().prefId(u), userId: u, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }));
    S.ai_trade_config = S.ai_trade_config.filter(d => !pf.some(x => x._id === d._id)).concat(pf);
  };
  let N;
  const M = () => N;
  N = loadNotify();
  const cfg = () => S.ai_trade_config.find(d => d._id === 'CONFIG');
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const deps = () => ({ cfg: cfg(), appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail', send });
  const runAll = async () => { const o = []; for (const j of await N.claim('w1', 20)) o.push(await N.processOne(j, 'w1', deps())); return o; };
  const remRows = () => (S.ai_trade_outbox || []).filter(o => o.remind === true);
  const mkItems = (uid, role, n) => Array.from({ length: n }, (_, i) => ({ userId: uid, role: role, key: 'G15|SPEC-' + i }));

  const taskRows = () => (S.ai_trade_outbox || []).filter(o => o.userId === 'U-B0' && o.kind === 'notify' && o.remind !== true);
  const kindOf = m => (/taskId=/.test(m.page) ? '任务' : '提醒');
  const scene = async (name, remindFirst) => {
    seed(['U-B0']); sent.length = 0;
    const addRemind = async () => N.enqueueRemind(mkItems('U-B0', 'boss', 3), cfg(), { appid: 'wxLAB0000000000' });
    const addTask = async () => { await require(path.join(F.FN_DIR, 'store.js')).upsertCase(Object.assign(cand(1, 'OLD_STOCK_SALE'), { specKey: 'TF-1', primaryBusinessRef: 'TF-1' }), { cfg: cfg(), users: S.users }); await N.enqueue(S.ai_trade_tasks.map(t => t._id), cfg(), { appid: 'wxLAB0000000000' }); };
    F.setClock(bjAt(9, 30)); if (remindFirst) await addRemind(); else await addTask();
    F.setClock(bjAt(9, 31)); if (remindFirst) await addTask(); else await addRemind();
    ok(taskRows().length === 1 && remRows().length === 3, name + ' 1 入队：任务 ' + taskRows().length + ' 条，提醒 ' + remRows().length + ' 条');
    F.setClock(bjAt(9, 35));
    const claimed = (await N.claim('w1', 20)).map(j => j.id), order = [];
    const rowOf = id => (S.ai_trade_outbox || []).find(o => o._id === id);
    const claimOrder = claimed.map(id => (rowOf(id).remind === true ? '提醒' : '任务'));
    for (const id of claimed) { const before = sent.length; await N.processOne({ id: id, fence: rowOf(id).fence }, 'w1', deps()); order.push(sent.length > before ? kindOf(sent[sent.length - 1]) : '顺延(' + (rowOf(id).remind === true ? '提醒' : '任务') + ':' + rowOf(id).reason + ')'); }
    console.log('  实测 ' + name + ' 领用顺序：' + claimOrder.join(' > ') + '；处理结果：' + order.join(' > '));
    ok(claimed.length === 4, name + ' 2 一轮领到 4 条（' + claimed.length + '）');
    ok(sent.length === 3, name + ' 3 实发合计 3 条，不超每日上限（' + sent.length + '）');
    ok(sent.filter(m => kindOf(m) === '任务').length === 1, name + ' 4 任务通知发出 1 条（实发任务 ' + sent.filter(m => kindOf(m) === '任务').length + '）');
    ok(sent.filter(m => kindOf(m) === '提醒').length === 2, name + ' 5 提醒只拿到剩下 2 个名额（' + sent.filter(m => kindOf(m) === '提醒').length + '）');
    const wait = remRows().filter(o => o.state === 'pending');
    ok(wait.length === 1 && /TASK_FIRST|DAILY_CAP/.test(wait[0].reason || ''), name + ' 6 被顺延的是 1 条提醒，原因 ' + (wait[0] && wait[0].reason) + '，不丢（顺延到 ' + (wait[0] && new Date(wait[0].nextAt).toISOString()) + '）');
    ok(taskRows().every(o => o.state !== 'pending'), name + ' 7 任务通知没有被顺延');
    return { claimOrder, order, wait };
  };
  const A = await scene('甲（提醒先入队）', true);
  ok(A.claimOrder[0] === '提醒' && A.order.join() === '提醒,提醒,顺延(提醒:TASK_FIRST),任务', '甲 8 次序：提醒先被领用，第 3 条提醒因给任务留位被让（TASK_FIRST），任务随后发出：' + A.order.join(' > '));
  const B = await scene('乙（任务先入队）', false);
  ok(B.order[0] === '任务', '乙 8 次序：任务先领用先发：' + B.order.join(' > '));
  done('d3642');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
