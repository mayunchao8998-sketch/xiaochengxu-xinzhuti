// -*- coding: utf-8 -*-
// d7246 · 问1004-34：被驳回／移除的人重新注册，不沿用 bookAll／planUnits 等按人配置的名单；移除时也一并收回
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
  console.log('\n【d7246】重新注册不沿用名单');
  const LST = { bookAll: true, planUnits: ['集采分公司', '物资贸易总部'], unitStockReadUnits: ['集采分公司'], unitStockSubmitUnits: ['集采分公司'] };
  // 被驳回的领导带着名单重新申请
  seed(); S.users.push(U('r', 'boss', Object.assign({ orgUnit: '贸易分公司', status: 'rejected', phone: '13800000001' }, LST)));
  as('o-r');
  let r = await api.main({ action: 'register', role: 'boss', name: '人r', orgUnit: '贸易分公司', phone: '13800000001', _fv: 2 });
  let u = S.users.filter(x => x._id === 'u-r')[0];
  ok(u && u.status === 'pending', '重申进入待审批（' + String((r && r.msg) || 'ok').slice(0, 20) + '）');
  ok(u && u.bookAll === undefined && u.planUnits === undefined && u.unitStockReadUnits === undefined && u.unitStockSubmitUnits === undefined, '重申后名单全清');
  // 运维软移除（名下有单）当场收回名单
  seed(); S.users.push(U('m', 'boss', Object.assign({ orgUnit: '贸易分公司' }, LST)));
  S.orders.push({ _id: 'o1', _openid: 'o-m', mode: 'in', status: 'done' });
  as('o-a');
  r = await api.main({ action: 'removeUser', id: 'u-m' });
  u = S.users.filter(x => x._id === 'u-m')[0];
  ok(r && r.ok && u && u.status === 'removed', '移除生效（' + String((r && r.msg) || 'ok').slice(0, 24) + '）');
  ok(u && u.bookAll === undefined && u.planUnits === undefined, '移除后名单已收回');
  console.log(bad ? '\nd7246 未通过：' + bad + ' 项失败' : '\nd7246 全部通过');
  process.exit(bad ? 1 : 0);
})();
