// -*- coding: utf-8 -*-
// d7245 · 问1004-33：人员交接须同单位——运维、公司领导也不能把人交给别单位的人；同单位照常；候选名单只列同单位
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bTop', 'boss', { orgUnit: '公司领导' }),
    U('sA', 'sales', { orgUnit: '贸易分公司' }), U('sB', 'sales', { orgUnit: '贸易分公司' }), U('sJ', 'sales', { orgUnit: '集采分公司' })];
  ['plans', 'orders', 'requests', 'customer_stock_jobs', 'counters', 'oplogs', 'reqResults', 'pendingReassign', 'diff_cases'].forEach(c => { S[c] = []; });
  S.__missing = [];
}
(async () => {
  console.log('\n【d7245】交接须同单位');
  for (const who of ['o-a', 'o-bTop']) {
    seed(); as(who);
    let r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sJ', reason: '跨单位' });
    ok(!(r && r.ok), who + ' 把贸易业务员交给集采的人被拒（' + String((r && r.msg) || 'ok').slice(0, 20) + '）');
    r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '同单位' });
    ok(r && r.ok, who + ' 同单位交接照常');
  }
  seed(); as('o-a');
  const info = await api.main({ action: 'qHandoverInfo', id: 'u-sA' });
  const ids = ((info && info.data && info.data.cands) || []).map(c => c._id).sort().join(',');
  ok(ids === 'u-sB', '候选只列同单位（实 ' + ids + '）');
  console.log(bad ? '\nd7245 未通过：' + bad + ' 项失败' : '\nd7245 全部通过');
  process.exit(bad ? 1 : 0);
})();
