'use strict';
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const req = x => 'fixture-request-' + x + '-0000000000000000';
async function main() {
  S.users = [
    { _id: 'fixture-sales', _openid: 'fixture-sales-token', name: 'fixture', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'fixture-purchase', _openid: 'fixture-purchase-token', name: 'fixture', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'fixture-keeper', _openid: 'fixture-keeper-token', name: 'fixture', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'fixture-guest', _openid: 'fixture-guest-token', name: 'fixture', role: 'guest', status: 'active' }
  ];
  for (const n of ['unit_stock_jobs', 'unit_stock_bal', 'unit_stock_ledger', 'unit_stock_fixes', 'unit_stock_diffs', 'counters', 'orders', 'plans', 'prices', 'requests', 'reqResults']) S[n] = [];
  as('fixture-sales-token');
  const entry = { action: 'submitUnitIn', _fv: 2, reqId: req('in'), unit: '贸易分公司', date: '2026-10-04',
    truck: 'FAKE_TRUCK', driver: 'fixture', driverPhone: '', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 1 }] };
  const r = await api.main(entry); assert(r.ok && r.data.id, JSON.stringify(r));
  const again = await api.main(entry); assert(again.ok && again.data.id === r.data.id && S.unit_stock_jobs.length === 1);
  assert(S.unit_stock_jobs[0].code === 'DW-RK-20261004-001', '事务计数器按业务日发号');
  as('fixture-purchase-token');
  const beforeCheck = await api.main({ action: 'qUnitStockDoc', id: r.data.id });
  assert(beforeCheck.ok && Number.isInteger(beforeCheck.data.rev), '版本必须由真实读接口下发');
  const check = await api.main({ action: 'checkUnitIn', _fv: 2, reqId: req('check'), id: r.data.id, seenRev: beforeCheck.data.rev });
  assert(check.ok, JSON.stringify(check));
  as('fixture-keeper-token');
  const beforeConfirm = await api.main({ action: 'qUnitStockDoc', id: r.data.id });
  assert(beforeConfirm.ok && Number.isInteger(beforeConfirm.data.rev), '不偷读DB中的版本');
  const confirm = await api.main({ action: 'confirmUnitIn', _fv: 2, reqId: req('confirm'), id: r.data.id, seenRev: beforeConfirm.data.rev, actualRows: [{ spec: 'Φ16×9000', pieces: 2, weight: 1 }] });
  assert(confirm.ok, JSON.stringify(confirm));
  assert(S.unit_stock_bal[0].book === 1 && S.unit_stock_bal[0].bookPieces === 2 && S.unit_stock_ledger.length === 1);
  assert(S.orders.length === 0 && S.plans.length === 0, '不写自营贸易单');
  as('fixture-guest-token'); const denied = await api.main({ action: 'qUnitStockJobs' }); assert(!denied.ok);
  console.log('d680 真实API：通过10、失败0');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
