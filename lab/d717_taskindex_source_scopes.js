'use strict';
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const cols = ['orders','plans','requests','reqResults','reqVerify','customer_stock_jobs','cust_stock_applies','unit_stock_jobs','unit_stock_fixes','unit_stock_diffs','diff_cases','inbound_holds','pendingReassign','counters','oplogs'];
function seed() {
  for (const k of Object.keys(S)) if (!/^__/.test(k)) delete S[k];
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  for (const col of cols) S[col] = [];
  S.users = [{ _id: 'FAKE_OWNER_ID', _openid: 'FAKE_OWNER', role: 'guest', status: 'active', companyRole: 'owner', companyKey: 'FAKE_CO_A', company: 'FAKE_CO_A', orgUnit: '集采分公司' },
    { _id: 'FAKE_STAFF_ID', _openid: 'FAKE_STAFF', role: 'guest', status: 'pending', companyRole: 'staff', companyKey: 'FAKE_CO_A', company: 'FAKE_CO_A', orgUnit: '集采分公司' },
    { _id: 'FAKE_OTHER_STAFF_ID', _openid: 'FAKE_OTHER_STAFF', role: 'guest', status: 'pending', companyRole: 'staff', companyKey: 'FAKE_CO_B', company: 'FAKE_CO_B', orgUnit: '集采分公司' },
    { _id: 'FAKE_BOSS_ID', _openid: 'FAKE_BOSS', role: 'boss', status: 'active', orgUnit: '集采分公司' }];
}
async function query(id) { as(id); const r = await api.main({ action: 'qTaskIndex' }); assert(r.ok, JSON.stringify(r)); return r.data; }
function rows(d) { return Object.values(d.groups).flatMap(g => g.rows || []); }
async function main() {
  seed(); S.cust_stock_applies = [{ _id: 'FAKE_OWN_APPLY', openid: 'FAKE_OWNER', state: 'writing' }, { _id: 'FAKE_STAFF_APPLY', openid: 'FAKE_STAFF', state: 'writing' }];
  let d = await query('FAKE_OWNER');
  assert(d.groups.mine.rows.some(r => r.objectId === 'FAKE_STAFF_ID' && r.nextAction === 'reviewCompanyJoin'));
  assert(!JSON.stringify(d).includes('FAKE_OTHER_STAFF_ID'));
  assert(d.groups.mine.rows.some(r => r.objectId === 'FAKE_OWN_APPLY'));
  assert(!JSON.stringify(d).includes('FAKE_STAFF_APPLY'), '同公司不能代续交别人的主申请');
  d = await query('FAKE_BOSS'); assert(!rows(d).some(r => /STAFF_ID/.test(r.objectId)), '内部领导不能审批客户员工加入');
  S.requests = [{ _id: 'FAKE_MY_UNIT_REQUEST', status: 'pending', orgUnit: '集采分公司', _openid: 'FAKE_SALES', kind: 'profile', signers: [{ openid: 'FAKE_BOSS' }] },
    { _id: 'FAKE_OTHER_UNIT_REQUEST', status: 'pending', orgUnit: '建材分公司', _openid: 'FAKE_OTHER_SALES', kind: 'profile', signers: [{ openid: 'FAKE_BOSS' }] }];
  d = await query('FAKE_BOSS');
  assert(rows(d).some(r => r.objectId === 'FAKE_MY_UNIT_REQUEST'));
  assert(!JSON.stringify(d).includes('FAKE_OTHER_UNIT_REQUEST'));
  S.__throwOn = { users: 'FAKE_IDENTITY_READ_FAILURE' };
  as('FAKE_BOSS'); const fail = await api.main({ action: 'qTaskIndex' }); assert(!fail.ok, '身份读取失败不能以缓存岗位放行');
  console.log('d717 passed：客户员工同公司审批、主申请仅提交人、内部领导不越界、申请按单位、身份读失败关闭');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
