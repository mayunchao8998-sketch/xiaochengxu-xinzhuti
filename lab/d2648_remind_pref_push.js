// d2648 · 问085-z 乙：自定时提醒偏好接进推送——推送前读本人 ai_remind_pref：关了不推；每天上限、不打扰时段只许比默认更严；读白名单只多这一个集合。
// REVERT=off（偏好关了仍推）／REVERT=relax（每天上限可放宽过 3 条）／REVERT=quiet（偏好的不打扰时段不认）／REVERT=wide（读白名单多放一个集合）载入改坏的代码，必须有红。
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
  if (!rev || rev === 'wide') return require(p);
  let s = fs.readFileSync(p, 'utf8'); const o = s;
  if (rev === 'off') s = s.rg("if (!rp.on) return end('blocked', { reason: 'USER_REMIND_OFF' });", '');
  if (rev === 'relax') { s = s.rg('d.dailyMax <= DAILY_CAP', 'd.dailyMax <= 99').rg('Math.min(capOf(cfg), rp ? rp.cap : DAILY_CAP)', 'rp ? rp.cap : capOf(cfg)'); }
  if (rev === 'quiet') s = s.rg('|| !!(rp && rp.quiet && inQuiet(rp.quiet, ms))', '');
  if (s === o) throw new Error('反证没改到代码');
  const tmp = path.join(F.FN_DIR, '__rev_notify.js'); fs.writeFileSync(tmp, s);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
(async () => {
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0', 'U-S1', 'U-P1', 'U-A1'], environment: 'test' };
  const MIN = 60000;
  const bjAt = (h, m) => Date.parse('2026-10-02T16:00:00Z') + (h * 60 + (m || 0)) * MIN;   // 北京 2026-10-03 h:m
  let N;
  const M = () => N;
  const seed = (users, prefs) => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    const pf = users.map(u => ({ _id: M().prefId(u), userId: u, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }));
    S.ai_trade_config = S.ai_trade_config.filter(d => !pf.some(x => x._id === d._id)).concat(pf);
    S.ai_remind_pref = prefs || [];
  };
  N = loadNotify();
  const cfg = () => S.ai_trade_config.find(d => d._id === 'CONFIG');
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const deps = () => ({ cfg: cfg(), appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail', send });
  const runAll = async () => { const o = []; for (const j of await N.claim('w1', 20)) o.push(await N.processOne(j, 'w1', deps())); return o; };
  const remRows = () => (S.ai_trade_outbox || []).filter(o => o.remind === true);
  const mkItems = (uid, role, n) => Array.from({ length: n }, (_, i) => ({ userId: uid, role: role, key: 'G15|SPEC-' + i }));
  const go = async (prefs, hm, n, uid) => { seed(['U-B0', 'U-S1'], prefs); sent.length = 0; F.setClock(bjAt(9, 30)); await N.enqueueRemind(mkItems(uid || 'U-B0', 'boss', n), cfg(), { appid: 'wxLAB0000000000' }); F.setClock(bjAt(hm[0], hm[1])); await runAll(); };

  // 1 没设过偏好：照旧推
  await go([], [9, 30], 1);
  ok(sent.length === 1, '1 没有偏好文档：照旧推（实发 ' + sent.length + '）');
  // 2 偏好关了：不推，记原因
  await go([{ _id: 'U-B0', userId: 'U-B0', on: false, dailyMax: 3, quietFrom: 22, quietTo: 7 }], [9, 30], 1);
  ok(sent.length === 0 && remRows()[0].state === 'blocked' && remRows()[0].reason === 'USER_REMIND_OFF', '2 偏好关了：不推，行记 blocked／USER_REMIND_OFF（实发 ' + sent.length + '）');
  // 3 偏好 1 条/天：5 条只发 1
  await go([{ _id: 'U-B0', userId: 'U-B0', on: true, dailyMax: 1, quietFrom: 22, quietTo: 7 }], [9, 30], 5);
  ok(sent.length === 1 && remRows().filter(o => o.state === 'pending' && o.reason === 'DAILY_CAP').length === 4, '3 偏好每天 1 条：5 条只发 1，余 4 条顺延 DAILY_CAP（实发 ' + sent.length + '）');
  // 4 偏好想放宽到 99：不认，仍是默认 3
  await go([{ _id: 'U-B0', userId: 'U-B0', on: true, dailyMax: 99, quietFrom: 22, quietTo: 7 }], [9, 30], 5);
  ok(sent.length === 3, '4 偏好写 99 条/天：不放宽，仍最多 3 条（实发 ' + sent.length + '）');
  await go([{ _id: 'U-B0', userId: 'U-B0', on: true, dailyMax: 5, quietFrom: 22, quietTo: 7 }], [9, 30], 5);
  ok(sent.length === 3, '4 偏好写 5 条/天：同样不放宽（实发 ' + sent.length + '）');
  // 5 偏好不打扰 20:00～08:00：20:30 不发顺延到次日 08:00；09:30 照发
  const q = { _id: 'U-B0', userId: 'U-B0', on: true, dailyMax: 3, quietFrom: 20, quietTo: 8 };
  await go([q], [20, 30], 1);
  ok(sent.length === 0 && remRows()[0].state === 'pending' && remRows()[0].reason === 'QUIET_HOURS' && remRows()[0].nextAt === bjAt(24 + 8), '5 偏好 20 点到 8 点：20:30 不发，顺延到次日 08:00（实发 ' + sent.length + '）');
  await go([q], [9, 30], 1);
  ok(sent.length === 1, '5 偏好 20 点到 8 点：白天照发');
  // 5b 偏好想缩短默认免打扰（起 23 止 6）：不认，23:30 仍不发
  await go([{ _id: 'U-B0', userId: 'U-B0', on: true, dailyMax: 3, quietFrom: 23, quietTo: 6 }], [23, 30], 1);
  ok(sent.length === 0, '5b 偏好想把免打扰缩成 23～6 点：不认，默认 22～7 点照挡');
  await go([{ _id: 'U-B0', userId: 'U-B0', on: true, dailyMax: 3, quietFrom: 12, quietTo: 13 }], [12, 30], 1);
  ok(sent.length === 1, '5c 偏好写白天时段（12～13 点）：不在认可范围，当没设');
  // 6 只看本人：别人的偏好关了，本人照推
  await go([{ _id: 'U-S1', userId: 'U-S1', on: false }], [9, 30], 1, 'U-B0');
  ok(sent.length === 1, '6 别人关了提醒，不影响本人（实发 ' + sent.length + '）');
  // 7 读白名单：只比上一版多 ai_remind_pref 一个
  let cur = fs.readFileSync(path.join(F.FN_DIR, 'store.js'), 'utf8');
  if (process.env.REVERT === 'wide') cur = cur.rg("'ai_remind_pref']", "'ai_remind_pref', 'ai_trade_tasks']");   // 反证：白名单多放一个集合
  const lst = t => (/const BIZ_READ = \[([^\]]*)\]/.exec(t) || [, ''])[1].split(',').map(x => x.replace(/['\s]/g, '')).filter(Boolean);
  const old = lst(require('child_process').execFileSync('git', ['show', '3bc8322d:cloudfunctions/aitrade/store.js'], { cwd: path.join(__dirname, '..') }).toString('utf8'));
  const nowL = lst(cur);
  const added = nowL.filter(x => old.indexOf(x) < 0), dropped = old.filter(x => nowL.indexOf(x) < 0);
  ok(added.length === 1 && added[0] === 'ai_remind_pref' && !dropped.length, '7 读白名单只多一个 ai_remind_pref，原来的一个不少（多出：' + added.join('、') + '）');
  // 8 读偏好失败：不发、顺延（源码钉）
  const nsrc = fs.readFileSync(path.join(F.FN_DIR, 'notify.js'), 'utf8');
  ok(/PREF_READ_FAIL/.test(nsrc) && /ai_remind_pref/.test(nsrc), '8 读不到偏好：顺延重试（PREF_READ_FAIL），不当成没设过');
  // 9 非提醒推送逻辑不变：只读偏好那一处新增，其余发送前闸（blockReason、leaseOk）还在
  ok(/blockReason\(cfg, k, await readPref\(d\.userId\), appid\)/.test(nsrc) && /leaseOk\(d, owner, job\.fence\)/.test(nsrc), '9 原有发送前闸（授权、静音、租约）原样在');
  done('d2648');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
