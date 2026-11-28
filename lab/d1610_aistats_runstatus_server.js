// d1610 · E18 路（10-10）：AI 运行状态服务端——aiRunStatus 只读聚合，权限、原因码、重试回正常
// 口径（审核 10-10 裁定）：每个能力给「最后成功时间＋原因码」，原因码只有六个：budget、off、sourceUnknown、factMissing、timeout、notifyFail；
// 来源不认以 timer_source.identify 的拒绝为判据；没有现成判据的类（事实源缺、库龄提醒）只给正常／最后成功，不造判据。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const CODES = ['budget', 'off', 'sourceUnknown', 'factMissing', 'timeout', 'notifyFail'];
let MODEL = 'ok';
llm._setModel(async () => { if (MODEL === 'fail') throw new Error('timeout 30s'); return { text: '好', messages: [], usage: { total_tokens: 1 } }; });
function seed(cfg) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('a', 'admin'), U('b', 'boss'), U('s', 'sales'), U('k', 'keeper'), U('p', 'purchase'), U('w', 'wenxi'), U('g', 'guest', { company: '甲家', companyKey: '甲家', companyRole: 'owner' })];
  S.orders = []; S.prices = []; S.config = []; S.ailogs = []; S.aidaily = []; S.aipredicts = []; S.aichecks = []; S.counters = []; S.requests = []; S.plans = [];
  S.ai_trade_runs = []; S.ai_trade_outbox = [];
  S.aiconfig = [Object.assign({ _id: 'CONFIG' }, cfg || { enabled: true, guestEnabled: true })];
}
const row = (r, k) => ((r.data || {}).rows || []).find(x => x.key === k) || {};
// 桩库 add 会把 Date 存成 ISO 串：种的数据也用 ISO 串，别和新写的混类型排序
const ago = ms => new Date(Date.now() - ms).toISOString();
const log = (o) => S.ailogs.push(Object.assign({ _id: 'l' + S.ailogs.length, day: TODAY, at: new Date().toISOString(), ok: true, pending: false }, o));
(async function () {
  console.log('\n【d1610】AI 运行状态服务端');
  console.log('\n① 权限：运维可处理，领导只读，其余岗位进不去');
  seed();
  for (const [who, want] of [['o-a', true], ['o-b', true], ['o-s', false], ['o-k', false], ['o-p', false], ['o-w', false], ['o-g', false]]) {
    as(who); const r = await ai.main({ action: 'aiRunStatus' });
    ok(!!r.ok === want, who + (want ? ' 能读' : ' 被拒') + '（' + (r.ok ? 'ok' : r.msg) + '）');
  }
  as('o-a'); let r = await ai.main({ action: 'aiRunStatus' });
  ok(r.ok && r.data.canAct === true, '运维：canAct=true');
  as('o-b'); r = await ai.main({ action: 'aiRunStatus' });
  ok(r.ok && r.data.canAct === false, '领导：canAct=false（只读）');
  ok(r.ok && r.data.rows.map(x => x.name).join() === 'AI 助手,每日批量,客户侧 AI,定时研判,库龄提醒,AI 自检,到期通知', '七个能力按定稿顺序');
  as('o-b');
  for (const act of ['ping', 'runDaily', 'setAiConfig']) { const x = await ai.main({ action: act, enabled: false }); ok(!x.ok, '领导调 ' + act + ' 被拒（' + x.msg + '）'); }
  ok(S.aiconfig[0].enabled === true, '领导调 setAiConfig 没改到配置');
  as('o-s'); ok(!(await ai.main({ action: 'aiRunStatus' })).ok, '分公司岗位：aiRunStatus 被拒');

  console.log('\n② 全新库：全正常，最后成功「—」（null），码都不是六个以外的');
  seed(); as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(r.ok && r.data.rows.every(x => x.code === null && x.lastOk === null), '没有任何记录：七行 code=null、lastOk=null');

  console.log('\n③ off：总开关关');
  seed({ enabled: false, guestEnabled: true }); as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(r.ok && row(r, 'assistant').code === 'off' && row(r, 'guest').code === 'off' && row(r, 'guest').sw === 'enabled', '总开关关：AI 助手、客户侧 off，去开启翻「总开关」');
  seed({ enabled: true, guestEnabled: false }); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'guest').code === 'off' && row(r, 'guest').sw === 'guestEnabled' && row(r, 'assistant').code === null, '客户侧开关关：只客户侧 off，翻客户侧开关');

  console.log('\n④ budget：最新一条助手记录是额度用完');
  seed(); log({ action: 'assistant', role: 'sales', at: ago(7200000) }); log({ action: 'assistant', role: 'sales', ok: false, limited: true, err: '超过每日限额' });
  as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'assistant').code === 'budget' && row(r, 'assistant').lastOk > 0, 'AI 助手 budget，最后成功取上一条成功记录');
  ok(row(r, 'guest').code === null, '客户侧不受内部岗位额度记录影响');

  console.log('\n⑤ timeout：最新记录模型不通；连续失败次数；重试成功回正常');
  seed(); log({ action: 'ping', role: 'admin', at: ago(7200000) });
  log({ action: 'ping', role: 'admin', ok: false, fallback: true, err: 'x', at: ago(3600000) }); log({ action: 'ping', role: 'admin', ok: false, fallback: true, err: 'x', at: ago(5000) });
  as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'ping').code === 'timeout' && row(r, 'ping').fails === 2 && row(r, 'ping').lastOk > 0, 'AI 自检 timeout、连续失败 2 次、最后成功有值');
  MODEL = 'ok'; const pr = await ai.main({ action: 'ping' });
  ok(pr.ok, 'runOp ping 复用现有自检：成功');
  r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'ping').code === null && row(r, 'ping').fails === 0, '重试成功后 AI 自检回正常（code=null、失败次数 0）');
  await new Promise(r => setTimeout(r, 5)); MODEL = 'fail'; const pf = await ai.main({ action: 'ping' }); MODEL = 'ok';
  r = await ai.main({ action: 'aiRunStatus' });
  ok(!pf.ok && row(r, 'ping').code === 'timeout', '自检失败也留痕：回 timeout');
  seed(); log({ action: 'daily', role: 'system', at: ago(3600000) }); log({ action: 'daily', role: 'system', fallback: true });
  as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'daily').code === 'timeout' && row(r, 'daily').lastOk > 0, '每日批量最新一次模型出错：timeout');

  console.log('\n⑥ sourceUnknown：定时来源认不出（timer_source.identify 的拒绝）');
  seed(); log({ action: 'daily', role: 'system', at: ago(86400000) });
  as(''); S.__source = 'client'; const tr = await ai.main({ Type: 'Timer' });
  ok(!tr.ok && S.ailogs.some(l => l.action === 'timerReject' && l.err === 'sourceUnknown'), '认不出来源：照拒，并留一条 timerReject（err=sourceUnknown）');
  await ai.main({ Type: 'Timer' });
  S.__source = 'wx_trigger';
  ok(S.ailogs.filter(l => l.action === 'timerReject').length === 1, '同一天重复被拒只留一条');
  as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'daily').code === 'sourceUnknown', '每日批量 sourceUnknown');
  log({ action: 'daily', role: 'system' });
  r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'daily').code === null, '之后有新的成功批量：回正常');

  console.log('\n⑦ notifyFail：订阅消息被拒（aitrade 发件箱 refused）');
  seed();
  S.ai_trade_outbox.push({ _id: 'o1', state: 'accepted', updatedAt: new Date(Date.now() - 7200000).toISOString() }, { _id: 'o2', state: 'refused', reason: 'USER_REFUSED', updatedAt: new Date().toISOString() });
  as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'notify').code === 'notifyFail' && row(r, 'notify').lastOk > 0, '到期通知 notifyFail，最后成功取最近一条 accepted');
  S.ai_trade_outbox.push({ _id: 'o3', state: 'accepted', updatedAt: new Date(Date.now() + 1000).toISOString() });
  r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'notify').code === null, '之后又成功发出：回正常');

  console.log('\n⑧ 定时研判最后成功；没有判据的类不造判据（factMissing 服务端不出）');
  seed(); S.ai_trade_runs.push({ _id: 'RUN_scan', kind: 'scan', lastCompletedAt: new Date(Date.now() - 600000).toISOString() });
  as('o-a'); r = await ai.main({ action: 'aiRunStatus' });
  ok(row(r, 'trade').code === null && row(r, 'trade').lastOk > 0, '定时研判：取 RUN_scan.lastCompletedAt');
  ok(row(r, 'age').code === null && row(r, 'age').lastOk === null, '库龄提醒：没有运行记录，只显示正常，不造判据');
  ok(r.data.rows.every(x => x.code === null || CODES.indexOf(x.code) >= 0), '所有码都在六个之内');
  as('o-a'); const st = await ai.main({ action: 'aiStats' });
  ok(st.ok && st.data.run && st.data.run.rows.length === 7 && st.data.run.canAct === true, 'aiStats 一并带出运行状态（页面首屏不多一次请求）');
  as('o-b'); const sb = await ai.main({ action: 'aiStats' });
  ok(sb.ok && sb.data.run && sb.data.run.canAct === false, '领导取统计：运行状态照给、canAct=false');
  console.log(bad === 0 ? '\n✅ d1610 全部通过' : ('\n❌ d1610 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
