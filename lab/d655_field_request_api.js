'use strict';
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
async function main() {
  S.users = [
    { _id: 'fixture-unit', _openid: 'fixture-unit-token', name: 'fixture', role: 'boss', status: 'active', orgUnit: '集采分公司' },
    { _id: 'fixture-full', _openid: 'fixture-full-token', name: 'fixture', role: 'boss', status: 'active', orgUnit: '公司领导' }
  ];
  S.requests = [{ _id: 'fixture-request', _openid: 'fixture-maker', orgUnit: '集采分公司', status: 'pending', kind: 'change',
    base: { driverPhone: 'FAKE_PII_MARKER' }, changes: { items: [{ spec: 'Φ16×9000', costPrice: 391177 }] },
    snap: { items: [{ costAmount: 391177 }] }, diffs: [{ field: '采购成本', from: 391177, to: 491177 }] }];
  S.field_registry_alarms = [];
  as('fixture-unit-token');
  const unit = await api.main({ action: 'listRequests', orgUnit: '公司领导' });
  assert(unit.ok && unit.data.length === 1);
  assert(!/391177|491177|FAKE_PII_MARKER/.test(JSON.stringify(unit)), '真实API不得接受前端伪造公司领导范围');
  assert(S.requests[0].changes.items[0].costPrice === 391177 && S.requests[0].base.driverPhone === 'FAKE_PII_MARKER', '原审批事实不变');
  assert(S.field_registry_alarms.some(x => x.action === 'listRequests' && x.scopeClass === 'unit'), 'API结束前持久化岗位和接口元数据');
  as('fixture-full-token');
  const full = await api.main({ action: 'listRequests' });
  assert(full.ok && full.data[0].changes.items[0].costPrice === 391177, '公司领导成本权限保留');
  assert(full.data[0].base === undefined, '公司领导也不下发服务端base');
  console.log('d655：通过 6、失败 0');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
