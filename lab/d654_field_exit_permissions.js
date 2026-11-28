'use strict';
const assert = require('assert'), FR = require('../cloudfunctions/api/fieldreg');
const unit = { role: 'boss', orgUnit: '电商分公司', status: 'active' };
const full = { role: 'boss', orgUnit: '公司领导', status: 'active' };
function main() {
  let r = FR.guard('request', 'boss', { base: { driverPhone: 'FAKE_PII_MARKER', driverIdNo: 'FAKE_ID_MARKER' }, reason: 'fixture' }, { actor: full, action: 'listRequests' });
  assert(r.base === undefined && r.reason === 'fixture', '审批base只服务端，不下发');
  const original = { changes: { items: [{ spec: 'Φ16×9000', weight: 1, costPrice: 391177, brandNewCostFen: 39117700 }] }, snap: { items: [{ costAmount: 391177 }] }, diffs: [{ field: 'costPrice', from: 391177, to: 491177 }] };
  r = FR.guard('request', 'boss', original, { actor: unit, action: 'listRequests' });
  assert(!/391177|491177|costPrice|costAmount|brandNewCostFen/i.test(JSON.stringify(r)), '单位领导不能从申请容器取得成本');
  assert(original.changes.items[0].costPrice === 391177, '不能改原审批数据');
  r = FR.guard('request', 'boss', { diffs: [{ field: '采购成本', from: 391177, to: 491177 }], fields: { inner: { costPrice: 391177 } } }, { actor: unit, action: 'listRequests' });
  assert(!/391177|491177/.test(JSON.stringify(r)), '仅通用from/to的成本对比也不能绕过');
  r = FR.guard('request', 'guest', { changes: { items: [{ costPrice: 391177, spec: 'Φ16×9000' }] } }, { actor: { role: 'guest' }, action: 'fixture' });
  assert(!/391177|costPrice/.test(JSON.stringify(r)), '嵌套叶子真正剔除，不删字面点路径');
  r = FR.guard('newkind', 'admin', { hidden: 'FAKE_SECRET_MARKER' }, { actor: { role: 'admin' }, action: 'newAction' });
  assert(Object.keys(r).length === 0 && FR.ALARMS.some(x => x.includes('kind_unregistered')), '新kind失败关闭且报警');
  r = FR.guard('request', 'boss', original, { actor: full, action: 'listRequests' });
  assert(r.changes.items[0].costPrice === 391177, '公司领导已定权限不误删');
  console.log('d654：通过 7、失败 0');
}
module.exports = main;
if (require.main === module) { try { main(); } catch (e) { console.error(e); process.exitCode = 1; } }
