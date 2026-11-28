// d1998 · G15～G20 盈利主动提醒走 aitrade 站外通道：每人每天 3 条（与任务通知合计）、22:00～07:00 不推、可静音、坏角色不入队
// REVERT=cap（提醒不计入每日上限）／REVERT=quiet（提醒不避免打扰）／REVERT=mute（静音不拦）载入改坏的 notify.js，必须有红。
'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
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
  if (rev === 'cap') s = s.rg("kind: 'notify', remind: true", "kind: 'remindx', remind: true");
  if (rev === 'quiet') s = s.rg("if (inQuietWith(cfg, rp, now)) return end('pending'", "if (false) return end('pending'");
  if (rev === 'mute') s = s.rg("if ((pref.mutedTypes || []).indexOf(task.type) >= 0) return 'MUTED';", '');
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

  // 1 白天入队：待发、站外页落 aiask、无任务号
  seed(['U-B0']); F.setClock(bjAt(9, 30));
  let r = await N.enqueueRemind(mkItems('U-B0', 'boss', 1), cfg(), { appid: 'wxLAB0000000000' });
  ok(r.length === 1 && r[0].state === 'pending' && remRows().length === 1 && remRows()[0].kind === 'notify' && remRows()[0].taskId === null, '1 提醒入队：待发、与任务通知同为 notify 类、不挂任务');
  await runAll();
  ok(sent.length === 1 && sent[0].page === 'pages/aiask/index' && !/taskId/.test(sent[0].page), '1 点开落到 AI 页（无 taskId 参数）');
  ok(remRows()[0].state === 'accepted' && remRows()[0].sentDay, '1 发出后记 sentDay，计入当天条数');
  // 2 同一 key 同一天不重复入队
  r = await N.enqueueRemind(mkItems('U-B0', 'boss', 1), cfg(), { appid: 'wxLAB0000000000' });
  ok(r[0].state === 'exists' && remRows().length === 1, '2 同人同提醒同天重复入队不增行');

  // 3 一个人一天 5 条提醒 → 只发 3 条，余 2 条顺延
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(9, 30));
  await N.enqueueRemind(mkItems('U-B0', 'boss', 5), cfg(), { appid: 'wxLAB0000000000' });
  await runAll();
  ok(sent.length === 3, '3 每人每天最多 3 条（实发 ' + sent.length + '）');
  const held = remRows().filter(o => o.state === 'pending');
  ok(held.length === 2 && held.every(o => o.reason === 'DAILY_CAP' && o.nextAt > bjAt(24)), '3 余 2 条顺延到次日、不丢（pending ' + held.length + '）');

  // 4 与任务通知合计 3 条：先 2 条任务通知，再 3 条提醒 → 合计只发 3
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(9, 30));
  for (let i = 1; i <= 2; i++) await require(path.join(F.FN_DIR, 'store.js')).upsertCase(Object.assign(cand(i, 'OLD_STOCK_SALE'), { specKey: 'CAP-' + i, primaryBusinessRef: 'CAP-' + i }), { cfg: cfg(), users: S.users });
  await N.enqueue(S.ai_trade_tasks.map(t => t._id), cfg(), { appid: 'wxLAB0000000000' });
  await N.enqueueRemind(mkItems('U-B0', 'boss', 3), cfg(), { appid: 'wxLAB0000000000' });
  await runAll();
  const mine = (S.ai_trade_outbox || []).filter(o => o.userId === 'U-B0' && o.kind === 'notify' && o.sentDay);
  ok(sent.length === 3 && mine.length === 3, '4 任务通知＋提醒合计每人每天 3 条（实发 ' + sent.length + '）');

  // 5 免打扰：23:00 入队 → 排到次日 07:00；到点也不发
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(23, 0));
  r = await N.enqueueRemind(mkItems('U-B0', 'boss', 1), cfg(), { appid: 'wxLAB0000000000' });
  ok(r[0].state === 'pending' && r[0].nextAt === bjAt(24 + 7), '5 夜里入队的排到次日 07:00');
  await runAll();
  ok(sent.length === 0, '5 22:00～07:00 不发');
  // 5b 白天入队、拖到夜里处理 → 发送前再核免打扰，顺延不发
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(21, 59));
  await N.enqueueRemind(mkItems('U-B0', 'boss', 1), cfg(), { appid: 'wxLAB0000000000' });
  F.setClock(bjAt(22, 30));
  await runAll();
  const o5 = remRows()[0];
  ok(sent.length === 0 && o5.state === 'pending' && o5.reason === 'QUIET_HOURS' && o5.nextAt === bjAt(24 + 7), '5b 晚间处理的发送前再避让，顺延到 07:00（state ' + o5.state + '）');

  // 6 静音、客户岗、非内部岗、离职
  seed(['U-B0', 'U-S1']);
  S.ai_trade_config.find(d => d._id === N.prefId('U-S1')).mutedTypes = ['PROFIT_REMIND'];
  F.setClock(bjAt(9, 30));
  r = await N.enqueueRemind([{ userId: 'U-S1', role: 'sales', key: 'G18|p1' }, { userId: 'U-G1a', role: 'guest', key: 'G15|x' }, { userId: 'U-K1', role: 'keeper', key: 'G15|y' }], cfg(), { appid: 'wxLAB0000000000' });
  ok(r.length === 1 && r[0].state === 'blocked' && r[0].reason === 'MUTED', '6 本人静音的不发（blocked MUTED）');
  ok(!remRows().some(o => o.userId === 'U-G1a' || o.userId === 'U-K1'), '6 客户、库管岗不入队');
  seed(['U-B0']); sent.length = 0; F.setClock(bjAt(9, 30));
  await N.enqueueRemind(mkItems('U-B0', 'boss', 1), cfg(), { appid: 'wxLAB0000000000' });
  S.users.find(u => u._id === 'U-B0').status = 'retired';
  await runAll();
  ok(sent.length === 0 && remRows()[0].state === 'cancelled' && remRows()[0].reason === 'RECIPIENT_INVALID', '6 发送前人已离职：取消不发');
  done('d1998');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
