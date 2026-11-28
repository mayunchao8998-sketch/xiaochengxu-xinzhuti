// d307 · 2026-09-25 本机代码：审核 5bf 第 67 条（隔离审查员，跨单位漏数据）——auditDupCode（重复单号自检，拉全公司出库单）只运维能调
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
(async () => {
  console.log('\n【d307】67 auditDupCode 只运维');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('s', 'sales', { orgUnit: '电商分公司' }), U('g', 'guest', { company: '甲', companyKey: '甲', companyRole: 'owner' })];
  S.orders = [{ _id: 'O1', code: 'SJTH-X-1', mode: 'out', date: '2026-09-20', party: '天津客户', orgUnit: '天津分公司', truck: '晋A1', voided: false, items: [] },
    { _id: 'O2', code: 'SJTH-X-1', mode: 'out', date: '2026-09-21', party: '电商客户', orgUnit: '电商分公司', truck: '晋A2', voided: false, items: [] }];
  ['plans', 'requests', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
  const res = {};
  for (const who of ['o-bE', 'o-bt', 'o-k', 'o-s', 'o-g', 'o-a']) { as(who); res[who] = await api.main({ action: 'auditDupCode' }); }
  const leak = w => /天津客户|电商客户|SJTH-X-1/.test(JSON.stringify(res[w].data || {}));
  ok(!res['o-bE'].ok && !leak('o-bE'), '★ 67-1 分公司领导调：拒，拿不到任何出库单（' + res['o-bE'].msg + '）');
  ok(!res['o-bt'].ok && !leak('o-bt'), '67-2 公司领导调：也拒（只运维）（' + res['o-bt'].msg + '）');
  ok(['o-k', 'o-s', 'o-g'].every(w => !res[w].ok && !leak(w)), '67-3 库管、业务经理、客户：拒');
  ok(res['o-a'].ok, '67-4 运维照常能跑');
  console.log(bad ? '\n❌ d307 有 ' + bad + ' 处不对' : '\n✅ d307 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
