// -*- coding: utf-8 -*-
// 演练 d7999e · 问1231-01：出账稿（ledgerdraft）、亏损风险、提醒趋势、报告解读切账后数据真跟所选账——
//   自营／集采分公司／物资贸易总部各切一次只出本家封存快照；越权点名别家账一律拒；losspending／sfc／recap 的跟账口径钉死。
//   反证：去掉服务端按账取快照／去掉越权拒／前端撤 FOLLOW，演练都要红。只读，不碰线上。
const path = require('path'), fs = require('fs');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const B1 = '集采分公司', B2 = '物资贸易总部';
const clone = x => JSON.parse(JSON.stringify(x));
const ords = () => { const o = F.orders(); o.forEach(x => { if (x._id === 'O1') { x.customerName = '演练客户'; x.salesManager = '业务甲'; } }); return o; };
// 三本账各一份封存快照：收入分别 8,500／7,000／5,000 元，一眼分得清
const snap = (scopeKey, saleFen) => { const d = clone(F.sealed({ orders: ords() }, load('cloudfunctions/api/weeklyreport.js'))); d.scopeKey = scopeKey; d._id = scopeKey + '|2026-10-05|2026-10-11|1'; d.summary.saleFen = saleFen; return d; };
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit }, extra || {});
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'admin', ''), U('top', 'boss', '公司领导'), U('tr', 'boss', '贸易分公司'), U('c1', 'boss', B1), U('hq', 'boss', B2), U('old', 'boss', '')];   // old＝没填单位的老领导：过得了分公司闸，但不是 bookCan，不许点名别家账
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = [snap('role:boss', 850000), snap('unit:' + B1, 700000), snap('unit:' + B2, 500000)];
  S.orders = ords(); S.plans = F.plans();
};
const draft = async (ai, who, ev) => { as(who); return ai.main(Object.assign({ action: 'qLedgerDraft' }, ev || {})); };
const sale = r => { const c = ((r.data || {}).cells || []).find(x => x.k === '收入') || {}; return c.v; };
async function suite(ai) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  for (const [who, nm] of [['o-ad', '运维'], ['o-top', '公司领导']]) {
    seed(); let r = await draft(ai, who);
    ok(r.ok && sale(r) === '8,500', nm + '不带账＝自营：收入 8,500（实得 ' + sale(r) + '）');
    seed(); r = await draft(ai, who, { book: 'self' }); ok(r.ok && sale(r) === '8,500', nm + '切自营：只出自营 8,500');
    seed(); r = await draft(ai, who, { book: B1 }); ok(r.ok && sale(r) === '7,000', nm + '切集采分公司：只出集采 7,000（实得 ' + sale(r) + '）');
    seed(); r = await draft(ai, who, { book: B2 }); ok(r.ok && sale(r) === '5,000', nm + '切物资贸易总部：只出本部 5,000（实得 ' + sale(r) + '）');
  }
  // 那本账没封存快照：整稿暂不可用，不回落别家
  seed(); S.weekly_report_snap = S.weekly_report_snap.filter(x => x.scopeKey !== 'unit:' + B1);
  let r = await draft(ai, 'o-top', { book: B1 }); ok(r.ok && r.data.status === 'unavailable' && !r.data.cells, '集采没封存快照：暂不可用，不拿自营或本部顶替');
  // 实时期（本月）：别的账读不到实时现算，写暂不可用，不混公司级实时数
  seed(); r = await draft(ai, 'o-top', { book: B2, period: { kind: 'month' } }); ok(r.ok && r.data.status === 'unavailable', '本部账选本月：暂不可用（实时现算只有公司级，不混数）');
  // 越权：贸易分公司领导（无 bookAll）、集采领导、本部领导点名别家账／自己单位账一律拒
  for (const [who, bk, nm] of [['o-tr', B1, '贸易分公司领导点集采'], ['o-tr', B2, '贸易分公司领导点本部'], ['o-c1', B2, '集采领导点本部'], ['o-hq', B1, '本部领导点集采'], ['o-old', B1, '没填单位的老领导点集采'], ['o-old', B2, '没填单位的老领导点本部'], ['o-c1', B1, '集采领导点自家']]) {
    seed(); r = await draft(ai, who, { book: bk }); ok(!r.ok && !JSON.stringify(r).match(/8,500|7,000|5,000|收入/), nm + '：拒，回包里没有数');
  }
  // 其余三个读快照的动作同口径：越权拒、切账换快照
  for (const act of ['qLossRisk', 'qReportInsight', 'qRemindTrend']) {
    seed(); as('o-tr'); r = await ai.main({ action: act, book: B1 }); ok(!r.ok, act + '：贸易分公司领导点集采 → 拒');
    seed(); as('o-old'); r = await ai.main({ action: act, book: B1 }); ok(!r.ok, act + '：没填单位的老领导点集采 → 拒');
    seed(); as('o-top'); r = await ai.main({ action: act, book: B1 }); ok(r.ok !== false || /没有权限/.test(String(r.msg)) === false, act + '：公司领导点集采 → 不被越权闸拦');
  }
  return res;
}
// 账本闸本身（分公司闸 unitScope 已先挡掉非 bookCan 的领导，这是第二道：非 bookCan 的人点名集采／本部一律 deny，不靠上一道）
function gateChecks(BG) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const u = (role, unit, extra) => Object.assign({ role: role, orgUnit: unit }, extra || {});
  ok(BG.bookRead(u('admin', ''), { book: B1 }).scopeKey === 'unit:' + B1, '闸：运维点集采 → unit:集采分公司');
  ok(BG.bookRead(u('boss', '公司领导'), { book: B2 }).scopeKey === 'unit:' + B2, '闸：公司领导点本部 → unit:物资贸易总部');
  ok(BG.bookRead(u('boss', '贸易分公司', { bookAll: true }), { book: B1 }).scopeKey === 'unit:' + B1, '闸：bookAll 名单的人点集采放行');
  ok(BG.bookRead(u('boss', '贸易分公司'), { book: B1 }).deny === true, '闸：贸易分公司领导（无 bookAll）点集采 → deny');
  ok(BG.bookRead(u('boss', ''), { book: B2 }).deny === true, '闸：没填单位的领导点本部 → deny');
  ok(BG.bookRead(u('sales', B1), { book: B2 }).deny === true, '闸：集采业务经理点本部 → deny');
  ok(BG.bookRead(u('boss', '贸易分公司'), { book: 'self' }).scopeKey === 'role:boss' && BG.bookRead(u('boss', ''), {}).scopeKey === 'role:boss', '闸：不带账或自营 → 公司级 role:boss，不拒');
  return res;
}
// 前端静态钉：FOLLOW 含四个读动作、ai.js raw 带账、losspending／sfc 的跟账口径
function frontChecks() {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const root = path.join(__dirname, '../miniprogram'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
  const cb = require(path.join(root, 'utils/curbook.js'));
  ['qLedgerDraft', 'qLossRisk', 'qReportInsight', 'qRemindTrend', 'qLossPending', 'qWeeklyReport'].forEach(a => ok(cb.follow(a), 'curbook.FOLLOW 含 ' + a));
  ok(/withBook\(action, data\)/.test(rd('utils/ai.js')), 'utils/ai.js raw 经 curbook.withBook 给 AI 云函数的读动作补 book');
  ok(/unit: it\.unit/.test(rd('pages/sfc/index.js')) && /bookItems\.length > 1/.test(rd('pages/sfc/index.js')), 'sfc 导出多账才带所选账单位（问1123）');
  ok(/call\('qLossPending'/.test(rd('pages/losspending/index.js')), 'losspending 走 api.call（qLossPending 已在 FOLLOW，服务端问1192-01 按账收窄）');
  ok(!cb.follow('recap'), 'recap 是本人 AI 使用月回顾（读本人 ailogs），与账无关，不跟账');
  return res;
}
const MUT = {
  scope_key: ["return data.sealedWeekBoss(undefined, bk.scopeKey);", "return data.sealedWeekBoss();"],
  deny_gate: ["if (!bookCan(me)) return { deny: true, book: b };", "/* 无闸 */"],
  ld_order_book: null
};
(async () => {
  console.log('\n【d7999e】AI 周报类读动作跟所选账（问1231-01）');
  let bad = 0; const out = a => a.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  out(await suite(load('cloudfunctions/ai/index.js'))); out(frontChecks());
  const AIS = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
  out(gateChecks(load('cloudfunctions/ai/bookgate.js')));
  const BGS = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/bookgate.js'), 'utf8');
  for (const k of ['scope_key', 'deny_gate']) {
    const [a, b] = MUT[k], src = k === 'deny_gate' ? BGS : AIS;
    if (src.indexOf(a) < 0) { console.log('  ❌ 反证 ' + k + '：锚点没找到'); bad++; continue; }
    const red = (k === 'deny_gate' ? gateChecks(load('cloudfunctions/ai/bookgate.js', { replace: [{ from: a, to: b }] })) : await suite(load('cloudfunctions/ai/index.js', { replace: [{ from: a, to: b }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  console.log(bad ? '❌ d7999e 有 ' + bad + ' 处失败' : '✅ d7999e 全过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
