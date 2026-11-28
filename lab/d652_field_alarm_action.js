'use strict';
const assert = require('assert'), { load, S, as } = require('./load');
const fr = require('../cloudfunctions/api/fieldreg');
const api = load('cloudfunctions/api/index.js');
async function main() {
  S.users = [{ _id: 'fixture-admin', _openid: 'fixture-admin-token', name: 'fixture', role: 'admin', status: 'active' },
    { _id: 'fixture-boss', _openid: 'fixture-boss-token', name: 'fixture', role: 'boss', status: 'active', orgUnit: '电商分公司' }];
  S.field_registry_alarms = [];
  fr.guard('order', 'boss', { fakeNewField: 'MUST_NOT_PERSIST' });
  as('fixture-admin-token');
  const r = await api.main({ action: 'qFieldAlerts' });
  assert(r.ok && S.field_registry_alarms.length > 0, '返回前必须落报警库');
  const again = await api.main({ action: 'qFieldAlerts' });
  assert(again.ok && again.data.data.some(x => x.field === 'fakeNewField'));
  assert(!JSON.stringify(S.field_registry_alarms).includes('MUST_NOT_PERSIST'));
  as('fixture-boss-token'); const denied = await api.main({ action: 'qFieldAlerts' });
  assert(!denied.ok && !JSON.stringify(denied).includes('fakeNewField'));
  console.log('d652：通过 4、失败 0');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
