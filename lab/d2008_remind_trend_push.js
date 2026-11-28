// d2008 · G22～G29 趋势提醒真推送：公司领导＋运维每人每天最多 3 条（与任务通知合计）、22:00～07:00 不入队不发、分公司领导／业务岗不收、同一提醒同天不重复
// REVERT=cap（不扣今天已发条数）／REVERT=quiet（不避夜里）／REVERT=role（不筛收件人）载入改坏的 remind.js，必须有红。
'use strict';
const fs = require('fs'), path = require('path');
process.env.FIXED_NOW = process.env.FIXED_NOW || '2026-10-12T02:00:00Z';
const F = require('./aitrade/fixtures');
const G = require('./g22_fixture');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000;
function loadRemind() {
  const rev = process.env.REVERT;
  const p = path.join(F.FN_DIR, 'remind.js');
  if (!rev) return require(p);
  let s = fs.readFileSync(p, 'utf8'); const o = s;
  if (rev === 'cap') s = s.replace('sentToday: sentToday }', 'sentToday: 0 }');
  if (rev === 'quiet') s = s.replace('hour: hour,', 'hour: 12,');
  if (rev === 'role') s = s.replace("RT.roleSee(role, recipients.unitBoss(u))", 'true');
  if (s === o) throw new Error('反证没改到代码');
  const tmp = path.join(F.FN_DIR, '__rev_remind.js'); fs.writeFileSync(tmp, s);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
(async () => {
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const ALL = ['U-B0', 'U-B1', 'U-B2', 'U-B3', 'U-B4', 'U-S1', 'U-A1'];
  const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ALL, environment: 'test' };
  const N = require(path.join(F.FN_DIR, 'notify.js')), R = loadRemind();
  const bjAt = (h, m) => Date.parse('2026-10-11T16:00:00Z') + (h * 60 + (m || 0)) * MIN;   // 北京 2026-10-12 h:m
  const seed = () => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    const pf = ALL.map(u => ({ _id: N.prefId(u), userId: u, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }));
    S.ai_trade_config = S.ai_trade_config.filter(d => !pf.some(x => x._id === d._id)).concat(pf);
    S.weekly_report_snap = [G.sealed()]; S.orders = G.orders(); S.cust_credit_ledger = [];
    S.ai_trade_outbox = [];
  };
  const cfg = () => S.ai_trade_config.find(d => d._id === 'CONFIG');
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const deps = () => ({ cfg: cfg(), appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail', send });
  const sendAll = async () => { for (const j of await N.claim('w1', 50)) await N.processOne(j, 'w1', deps()); };
  const rows = () => (S.ai_trade_outbox || []).filter(o => o.remind === true);
  const per = uid => rows().filter(o => o.userId === uid);

  seed(); F.setClock(bjAt(10, 0));
  let r = await R.run(cfg(), { appid: 'wxLAB0000000000' });
  ok(r.users === 6, '1 收件人＝4 位公司领导（含贸易分公司，同 ai 单位范围口径）＋1 位运维＋1 位集采领导（问1297-12 开放：集采、本部领导按本账收趋势提醒；本数据没有集采账的封存快照与单，入队 0 条，见 2）（实得 ' + r.users + '）');
  ok(['U-B0', 'U-B1', 'U-B2', 'U-B4', 'U-A1'].every(u => per(u).length === 3), '1b 每人入队 3 条（候选 4 条，按优先级裁到 3；实得 ' + ['U-B0', 'U-B1', 'U-B2', 'U-B4', 'U-A1'].map(u => per(u).length).join('/') + '）');
  ok(!rows().some(o => ['U-B3', 'U-S1'].indexOf(o.userId) >= 0), '2 电商分公司领导、业务岗一条不入队');
  ok(per('U-B0').every(o => /^G2\d\|/.test(o.remindKey)) && per('U-B0').map(o => o.remindKey.split('|')[0]).sort().join() === 'G23,G26,G29', '3 入队的是 G23、G29、G26（实得 ' + per('U-B0').map(o => o.remindKey.split('|')[0]).sort().join() + '）');
  const n1 = rows().length;
  await R.run(cfg(), { appid: 'wxLAB0000000000' });
  ok(rows().length === n1, '4 同一天再跑一轮不重复入队');
  await sendAll();
  ok(sent.length === 15 && sent.every(m => m.page === 'pages/aiask/index'), '5 实发 15 条（5 人×3），点开落 AI 页（实得 ' + sent.length + '）');
  await R.run(cfg(), { appid: 'wxLAB0000000000' });
  ok(rows().length === n1, '6 每人今天已发满 3 条：再跑不再入队（行数 ' + rows().length + '）');

  // 与任务通知合计：先有 1 条任务通知已发，提醒只补 2 条
  seed(); F.setClock(bjAt(10, 0));
  S.ai_trade_outbox = [{ _id: 'ob-task-1', kind: 'notify', userId: 'U-B0', sentDay: '2026-10-12', state: 'accepted' }, { _id: 'ob-task-2', kind: 'notify', userId: 'U-B0', sentDay: '2026-10-12', state: 'accepted' }];
  await R.run(cfg(), { appid: 'wxLAB0000000000' });
  ok(per('U-B0').length === 1, '7 U-B0 已有 2 条任务通知发出：提醒只再入队 1 条（实得 ' + per('U-B0').length + '）');

  // 夜里不入队
  seed(); F.setClock(bjAt(23, 0));
  r = await R.run(cfg(), { appid: 'wxLAB0000000000' });
  ok(rows().length === 0, '8 23:00 一条不入队');
  seed(); F.setClock(bjAt(6, 30));
  await R.run(cfg(), { appid: 'wxLAB0000000000' });
  ok(rows().length === 0, '8b 06:30 一条不入队');

  // 接进 tick：带 remind 才有这一类，且跑完记进度
  seed(); F.setClock(bjAt(10, 0));
  const tick = require(path.join(F.FN_DIR, 'tick.js'));
  const t = await tick.run({ owner: 'w1', force: true, rules: [], remind: R, appid: 'wxLAB0000000000', send });
  const k = ((t.data || {}).kinds || []).find(x => x.kind === 'remind');
  ok(k && k.state === 'done' && rows().length > 0, '9 tick 带上趋势提醒一类并入队（' + JSON.stringify(k) + '）');
  done('d2008');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
