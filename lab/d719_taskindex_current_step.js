'use strict';
// 权限表第一个可用“更多”动作不等于当前主环节；锁货主环节是去提货，不是申请撤回。
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
async function main() {
  for (const k of Object.keys(S)) if (!/^__/.test(k)) delete S[k];
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  for (const col of ['orders','plans','requests','reqResults','reqVerify','customer_stock_jobs','cust_stock_applies','unit_stock_jobs','unit_stock_fixes','unit_stock_diffs','diff_cases','inbound_holds','pendingReassign','counters','oplogs']) S[col] = [];
  S.users = [{ _id: 'FAKE_OWNER_ID', _openid: 'FAKE_OWNER', role: 'guest', status: 'active', companyKey: 'FAKE_COMPANY', company: 'FAKE_COMPANY', orgUnit: '电商分公司' }];
  S.plans = [{ _id: 'FAKE_LOCKED', _openid: 'FAKE_OWNER', companyKey: 'FAKE_COMPANY', orgUnit: '电商分公司', status: 'locked', rows: [], trucks: [], rev: 0 }];
  as('FAKE_OWNER');
  let r = await api.main({ action: 'qTaskIndex' }); assert(r.ok, JSON.stringify(r));
  let row = r.data.groups.mine.rows.find(x => x.objectId === 'FAKE_LOCKED');
  assert(row && row.nextAction === 'issuePickup', '锁货的当前主环节不能显示申请撤回：' + JSON.stringify(row));
  S.plans[0].status = 'pending';
  r = await api.main({ action: 'qTaskIndex' });
  row = r.data.groups.waiting.rows.find(x => x.objectId === 'FAKE_LOCKED');
  assert(row && row.nextAction === 'reviewPlan', '待批当前动作不是批完后的库管导出');
  // 出库单待传单：库管的主环节不是申请修改（V1-4 口径审）
  S.users.push({ _id: 'FAKE_KEEPER_ID', _openid: 'FAKE_KEEPER', role: 'keeper', status: 'active', orgUnit: '电商分公司' });
  S.orders = [{ _id: 'FAKE_OUT', mode: 'out', status: 'active', orgUnit: '电商分公司', rows: [], rev: 0 }];
  as('FAKE_KEEPER');
  r = await api.main({ action: 'qTaskIndex' }); assert(r.ok, JSON.stringify(r));
  row = Object.values(r.data.groups).flatMap(g => g.rows || []).find(x => x.objectId === 'FAKE_OUT');
  assert(row && row.status === 'keeper_export' && row.nextAction !== 'applyRequest', '出库单待传单不能显示申请修改：' + JSON.stringify(row));
  // 客户行：原始码不当中文状态
  as('FAKE_OWNER'); S.reqResults = [{ _id: 'FAKE_RR', openid: 'FAKE_OWNER', code: 'verify', rev: 0 }];
  r = await api.main({ action: 'qTaskIndex' }); assert(r.ok, JSON.stringify(r));
  row = Object.values(r.data.groups).flatMap(g => g.rows || []).find(x => x.objectId === 'FAKE_RR');
  assert(row && row.statusLabel === '待核实', '客户行：' + JSON.stringify(row));
  assert(r.data.measured === undefined && r.data.noSource === undefined && !JSON.stringify(r.data).includes('elapsedMs'), '客户不收集合名与耗时');
  console.log('d719 passed：锁货去提货、待批等领导、出库单待传单不显示申请修改，不拿更多或下一环冒充当前环节；客户行中文状态、不收集合名');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
