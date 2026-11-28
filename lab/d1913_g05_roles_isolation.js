// d1913 · 2026-10-16 G05/G09 越权：qLossRisk 只给公司级领导（boss 全单位，含贸易分公司同公司领导，同周报接口 isFullUnit）和运维，读封存周报快照
//   越权者（分公司／科室领导、业务经理、库管、物采、客户、闻喜库、没登录）一律拒，返回里不带任何规格、层、成本数字；
//   qLossRisk 不占模型额度（NO_QUOTA）；ALLOW 只有 boss／admin；公司领导没填单位的老账号照旧按公司领导；
//   整个返回对公司领导带「账面成本层，不是实物批次」的出处，不泄露到未授权者。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-b0', _openid: 'o-b0', name: '老领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    // 2026-11-03 问499 全量新红：贸易分公司领导无 bookAll 只看自营账；本条测的是「贸易领导全看 2 行」，夹具加 bookAll:true 表达原意
    { _id: 'u-bT', _openid: 'o-bT', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = [F.sealed()]; S.orders = F.orders(); S.plans = F.plans();
};
async function suite(ai, tag) {
  seed();
  for (const o of ['o-bE', 'o-s', 'o-k', 'o-p', 'o-g', 'o-w', 'o-nobody']) {
    as(o); const r = await ai.main({ action: 'qLossRisk' });
    const js = JSON.stringify(r);
    ok(!r.ok && !/Φ|7850|rows|items|账面成本层/.test(js), tag + '1 ' + o + ' 被拒且返回里无规格／数字（' + (r.msg || r.err || '') + '）');
  }
  for (const o of ['o-b', 'o-b0', 'o-bT', 'o-a']) {
    as(o); const r = await ai.main({ action: 'qLossRisk' });
    ok(r.ok && r.data.status === 'ok' && r.data.rows.length === 2, tag + '2 ' + o + ' 可读：2 行');
  }
  ok(ai._t.NO_QUOTA.indexOf('qLossRisk') >= 0, tag + '3 qLossRisk 不占模型额度');
  ok(JSON.stringify(ai._t.ALLOW.qLossRisk) === '["boss","admin"]', tag + '4 岗位表只有 boss／admin（实得 ' + JSON.stringify(ai._t.ALLOW.qLossRisk) + '）');
  // 10-29 收口：问165 qFailList（失败明细只读）同样只给 boss／admin、不占额度
  ok(ai._t.NO_QUOTA.indexOf('qFailList') >= 0, tag + '5 qFailList 不占模型额度');
  ok(JSON.stringify(ai._t.ALLOW.qFailList) === '["boss","admin"]', tag + '6 qFailList 岗位表只有 boss／admin（实得 ' + JSON.stringify(ai._t.ALLOW.qFailList) + '）');
}
(async () => {
  console.log('\n【d1913】G05 越权');
  const ai = load('cloudfunctions/ai/index.js');
  await suite(ai, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let i2; try { i2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('业务经理也给', "qLossRisk:    ['boss', 'admin'],", "qLossRisk:    ['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest'],");
  await rev('分公司领导也给', "if (me.role === 'boss' && data.unitScope(me)) return fail('没有权限，请联系运维开通');\n    const doc = await weekDocOf(me, e);", "const doc = await weekDocOf(me, e);");
  // 2026-10-17 审核：NO_QUOTA 名单后面续了 histList 等（N15），锚点改到不带行尾
  // 10-19 修红：问085（45f43311）在 qPriority 后插入了 qMine，锚点跟到新名单，撤修仍是把 qLossRisk、qLedgerDraft 从 NO_QUOTA 摘掉
  await rev('占额度', "'quickList', 'qPriority', 'qMine', 'qLossRisk', 'qLedgerDraft', 'exportDo', 'exportBudget', 'exportTable',", "'quickList', 'qPriority', 'qMine', 'exportDo', 'exportBudget', 'exportTable',");
  await rev('qFailList占额度', "'histSharedFork', 'qFailList'];", "'histSharedFork'];");
  console.log(bad ? ('\n❌ d1913 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1913 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
