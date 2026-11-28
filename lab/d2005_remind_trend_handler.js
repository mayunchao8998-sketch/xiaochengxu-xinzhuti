// d2005 · qRemindTrend 动作：岗位与隔离（公司领导含贸易分公司领导、运维可读；分公司／科室领导、业务、库管、物采、客户、闻喜库、未登录一律拒且无数）、
//   不占模型额度、只读不改库、旧快照降级「暂不可用」、已发条数由服务端按 ai_trade_outbox 数（不信前端传值）
process.env.FIXED_NOW = '2026-10-12T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g22_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const clone = x => JSON.parse(JSON.stringify(x));
const seed = (snaps) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-b0', _openid: 'o-b0', name: '老领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    // 2026-11-03 问499 全量新红：贸易分公司领导（无 bookAll）新口径只看自营账；本夹具测「同公司领导全看」，补 bookAll:true
    { _id: 'u-bT', _openid: 'o-bT', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = snaps; S.orders = F.orders();
};
const call = async (ai, o, e) => { as(o); return ai.main(Object.assign({ action: 'qRemindTrend' }, e || {})); };
async function suite(ai, tag) {
  const cur = F.sealed();
  seed([cur]);
  let r = await call(ai, 'o-b'), d = r.data || {};
  ok(r.ok && d.status === 'ok' && d.sections.g22.rows[0].name === '宏远' && d.sections.g27.curRate === 2, tag + '1 公司领导读到五节（实得 ' + (d.sections && d.sections.g22.alert && d.sections.g22.alert.title) + '）');
  for (const x of ['o-bE', 'o-s', 'o-k', 'o-p', 'o-g', 'o-w', 'o-nobody']) {
    const q = await call(ai, x), js = JSON.stringify(q);
    ok(!q.ok && !/宏远|老客户X|rows|cells|1,900/.test(js), tag + '2 ' + x + ' 被拒且无数（' + (q.msg || q.err || '') + '）');
  }
  for (const x of ['o-b0', 'o-bT', 'o-a']) { const q = await call(ai, x); ok(q.ok && q.data.status === 'ok', tag + '2b ' + x + ' 可读'); }
  ok(ai._t.NO_QUOTA.indexOf('qRemindTrend') >= 0 && JSON.stringify(ai._t.ALLOW.qRemindTrend) === '["boss","admin"]', tag + '3 不占模型额度；岗位表只有 boss／admin');
  const before = JSON.stringify(S.orders) + JSON.stringify(S.weekly_report_snap);
  await call(ai, 'o-b'); await call(ai, 'o-a');
  ok(before === JSON.stringify(S.orders) + JSON.stringify(S.weekly_report_snap), tag + '4 调用前后订单／快照不变（只读）');
  const old = clone(cur); delete old.rtrend; seed([old]); r = await call(ai, 'o-b');
  ok(r.ok && r.data.status === 'unavailable' && r.data.sections.g29.status === 'unavailable' && !/宏远/.test(JSON.stringify(r.data.sections)), tag + '5 旧快照没有 rtrend：五节暂不可用，不回落实时');
  seed([]); r = await call(ai, 'o-b');
  ok(r.ok && r.data.status === 'unavailable', tag + '5b 没有封存快照：暂不可用');
  // 6 已发条数服务端数：3 条已发 → 不再出卡；前端传 sentToday:0 骗不过
  seed([cur]); S.ai_trade_outbox = [1, 2, 3].map(i => ({ _id: 'ob' + i, userId: 'u-b', kind: 'notify', sentDay: '2026-10-12' }));
  r = await call(ai, 'o-b', { sentToday: 0 });
  ok(r.ok && r.data.proactive.cards.length === 0, tag + '6 今天外发已 3 条：主动提醒卡不再出（前端传 0 无效）（实得 ' + (r.data && r.data.proactive.cards.length) + '）');
  S.ai_trade_outbox = [{ _id: 'ob9', userId: 'u-a', kind: 'notify', sentDay: '2026-10-12' }];
  r = await call(ai, 'o-b'); ok(r.ok && r.data.proactive.cards.length >= 1, tag + '6b 别人的外发条数不算在我头上');
}
(async () => {
  console.log('\n【d2005】qRemindTrend');
  const ai = load('cloudfunctions/ai/index.js');
  await suite(ai, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    const a2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] });
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(a2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('业务经理也给', "qRemindTrend: ['boss', 'admin'],", "qRemindTrend: ['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest'],");
  await rev('分公司领导也给', "if (!RT.roleSee(me.role, me.role === 'boss' && !!data.unitScope(me))) return fail('没有权限，请联系运维开通');", "");
  await rev('占额度', "'qRemindTrend', 'aiJobGet', 'aiJobRestart',", "'aiJobGet', 'aiJobRestart',");   // 2026-10-17 NO_QUOTA 前面多了五个只运维考试动作，锚点改成 qRemindTrend 自己那一段
  await rev('信前端的已发条数', "hour, sentToday });", "hour, sentToday: Number(e && e.sentToday) || 0 });");
  console.log(bad ? ('\n❌ d2005 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d2005 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
