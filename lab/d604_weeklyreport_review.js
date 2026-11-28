'use strict';
const assert = require('assert'), W = require('../cloudfunctions/api/weeklyreport');
const src = rows => ({ rows, complete: true, stable: true });
const q = { today: '2026-10-03', asOfMs: Date.parse('2026-10-03T01:00:00Z'), period: { kind: 'lastWeek' }, scopeKey: 'unit:集采分公司', inScope: o => o.orgUnit === '集采分公司',
  sources: { orders: src([{ _id: 'fake-in', code: 'IN-FAKE', date: '2026-09-01', mode: 'in', orgUnit: '天津分公司', items: [{ spec: 'Φ16×9000', weight: 12 }] }]), prices: src([]), plans: src([]), users: src([]), millstock: src([{ _id: 'CONFIG', fundBatches: [], fundLimit: 200000 }]) } };
async function main() {
  const r = W.build(q);
  // 2026-10-10 K-2：库存区改全库实物（入库 12 吨照算），额度仍不夹带
  assert(r.ready && r.inventory.fundLimitFen === null && r.inventory.quantityMilli === 12000 && r.inventory.stockScope === 'book', '单位快照不夹带全公司额度；库存区在库数取全库实物，口径标本账 book（问1004-115：集采不属全库白名单）');
  assert(!r.bottlenecks.some(x => x.code === 'ESTIMATE_NOT_SETTLED'), '不出其他单位纯入库事项');
  const snap = Object.assign({}, r, { snapshotStatus: 'sealed', revision: 1, bottlenecks: [{ code: 'SALE_SETTLEMENT_PENDING', count: 2 }, { code: 'APPROVAL_DELAYED', count: 3 }] });
  const actor = { role: 'boss', orgUnit: '集采分公司', status: 'active' };
  const deps = { today: q.today, readSnapshot: async () => snap };
  const out = await W.serve(actor, {}, deps);
  assert(out.bottlenecks[0].count === 2 && out.bottlenecks[1].count === 3, '事项单数不能丢');
  let bad = await W.serve(actor, {}, { today: q.today, readSnapshot: async () => Object.assign({}, snap, { summary: null }) });
  assert(!bad.ready && bad.code === 'SNAPSHOT_SCHEMA_INVALID', '坏快照不声称完整');
  bad = await W.serve(actor, {}, { today: q.today, readSnapshot: async () => Object.assign({}, snap, { specs: [{ specKey: { privateSupplier: 'fake-hidden-ref' }, quantityMilli: 0 }] }) });
  assert(!bad.ready && !/privateSupplier|fake-hidden-ref/.test(JSON.stringify(bad)), '投影字段禁止嵌套夹带');
  // 问1081-34：已撤的电商分公司领导取周报必拒，手里有封存快照也不出数
  const gone = await W.serve({ role: 'boss', orgUnit: '电商分公司', status: 'active' }, {}, { today: q.today, readSnapshot: async () => Object.assign({}, snap, { scopeKey: 'unit:电商分公司' }) });
  assert(gone.code === 'NO_PERMISSION' && !gone.ready && !gone.summary && !gone.inventory, '已撤单位领导取周报必拒、不出数');
  console.log('d604：通过 6、失败 0');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
