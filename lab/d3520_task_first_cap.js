// d3520 · 问092-2 #17：每人每天 3 条上限不变，任务通知优先占名额——提醒先入队、任务通知后入队，同一轮处理里任务也必须发出，提醒让位（TASK_FIRST）
// REVERT=first（去掉任务优先的让位）载入改坏的 notify.js，必须有红。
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
  // 1 提醒先入队（nextAt 更早），2 条任务通知后入队；同一轮处理：任务必须发出，提醒只剩 1 个名额
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(9, 30));
  await N.enqueueRemind(mkItems('U-B0', 'boss', 3), cfg(), { appid: 'wxLAB0000000000' });
  F.setClock(bjAt(9, 31));
  for (let i = 1; i <= 2; i++) await require(path.join(F.FN_DIR, 'store.js')).upsertCase(Object.assign(cand(i, 'OLD_STOCK_SALE'), { specKey: 'TF-' + i, primaryBusinessRef: 'TF-' + i }), { cfg: cfg(), users: S.users });
  await N.enqueue(S.ai_trade_tasks.map(t => t._id), cfg(), { appid: 'wxLAB0000000000' });
  ok(taskRows().length === 2, '1 两条任务通知已入队（' + taskRows().length + '）');
  F.setClock(bjAt(9, 35));
  await runAll();
  const taskSent = taskRows().filter(o => o.sentDay).length, remSent = remRows().filter(o => o.sentDay).length;
  ok(taskSent === 2, '1 任务通知两条都发出（实发 ' + taskSent + '）');
  ok(remSent === 1 && sent.length === 3, '1 合计仍是 3 条，提醒只占剩下 1 个名额（提醒 ' + remSent + '，合计 ' + sent.length + '）');
  const waiting = remRows().filter(o => o.state === 'pending');
  ok(waiting.length === 2 && waiting.every(o => o.reason === 'TASK_FIRST' || o.reason === 'DAILY_CAP'), '2 其余 2 条提醒顺延不丢（' + waiting.map(o => o.reason).join(',') + '）');
  ok(waiting.some(o => o.reason === 'TASK_FIRST'), '3 至少一条是因「任务优先」让位（TASK_FIRST）');
  // 4 任务全发完后再处理：总数不超 3
  F.setClock(bjAt(9, 50)); await runAll();
  ok(sent.length === 3, '4 再处理一轮也不超 3 条（' + sent.length + '）');
  // 5 没有在途任务通知时提醒照旧可发满 3 条
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(9, 30));
  await N.enqueueRemind(mkItems('U-B0', 'boss', 3), cfg(), { appid: 'wxLAB0000000000' });
  await runAll();
  ok(sent.length === 3, '5 无在途任务时 3 条提醒照发（' + sent.length + '）');
  done('d3520');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
