'use strict';
const assert = require('assert'), W = require('../cloudfunctions/api/weeklyreport');
let read = 0, count = 0;
const deps = { today: '2026-10-03', readSnapshot: async () => { read++; return null; }, loadSources: async () => { throw Error('should_not_read'); } };
async function main() {
  for (const role of ['guest', 'wenxi', 'sales', 'purchase', 'keeper', 'constructor', undefined]) {
    const r = await W.serve({ role, status: 'active', orgUnit: '集采分公司' }, {}, deps);
    assert(r.code === 'NO_PERMISSION' && read === 0); count++;
  }
  const stopped = await W.serve({ role: 'boss', status: 'disabled', orgUnit: '集采分公司' }, {}, deps);
  assert(stopped.code === 'NO_PERMISSION' && read === 0); count++;
  // 问094-6-13：单位领导自选区间一律拒（不读库、不借快照）；只认上周（读封存）／本周／本月（本单位实时）
  const cu = await W.serve({ role: 'boss', status: 'active', orgUnit: '集采分公司' }, { period: { kind: 'custom', start: '2026-10-03', end: '2026-10-03' }, scopeKey: 'role:boss' }, deps);
  assert(cu.code === 'NO_PERMISSION' && read === 0); count++;
  const u = await W.serve({ role: 'boss', status: 'active', orgUnit: '集采分公司' }, { period: { kind: 'lastWeek' }, scopeKey: 'role:boss' }, deps);
  assert(u.code === 'WEEK_NOT_SEALED' && u.period.current.join('|') === '2026-09-21|2026-09-27' && read === 1); count++;
  const invalid = await W.serve({ role: 'boss', status: 'active', orgUnit: 'fake-unit' }, {}, deps);
  assert(invalid.code === 'NO_PERMISSION' && read === 1); count++;
  const snap = { ready: true, complete: true, scopeKey: 'unit:集采分公司', snapshotStatus: 'sealed', revision: 1, calculationVersion: W.VERSION,
    period: { kind: 'lastWeek', current: ['2026-09-21', '2026-09-27'], compare: ['2026-09-14', '2026-09-20'] },
    summary: { quantityMilli: 10000, pendingMilli: 0, saleFen: 3322222, cogsFen: 3012345, fundingFen: 12345, grossFen: 309877 },
    specs: [{ specKey: 'Φ16×9000', quantityMilli: 10000, saleFen: 3322222, cogsFen: 3012345, fundingFen: 12345, details: [{ inRef: 'PRIVATE' }] }],
    inventory: { quantityMilli: 10000, bookValueFen: 3123456, fundUsedFen: 5123456, fundLimitFen: 20000000 }, blocks: [], bottlenecks: [], managers: [], sourceHash: 'secret-source-hash', factors: { exact: 'private' } };
  const s = await W.serve({ role: 'boss', status: 'active', orgUnit: '集采分公司' }, {}, Object.assign({}, deps, { readSnapshot: async () => snap }));
  assert(s.ready && !/PRIVATE|details|sourceHash|exact|private/.test(JSON.stringify(s)) && s.summary.saleFen === 3322222 && s.summary.cogsFen === 3012345 && s.summary.fundingFen === 12345 && s.summary.grossFen === 309877   // 问094-8-05/07（Fable 裁定 A）：单位领导盈亏四项到分
    && s.inventory.bookValueFen === 3100000);   // 库存货值照旧取整到千元（不放宽） count++;
  const cross = await W.serve({ role: 'boss', status: 'active', orgUnit: '集采分公司' }, {}, Object.assign({}, deps, { readSnapshot: async () => Object.assign({}, snap, { scopeKey: 'unit:贸易分公司' }) }));   // 别单位的封存快照不得借给集采领导
  assert(!cross.ready && cross.code === 'SNAPSHOT_SCOPE_INVALID'); count++;
  // 问1081-34：周报闸是白名单，已撤的电商分公司（及天津、拼错名）领导取周报必拒，即使手里有封存快照也不出数、不读库
  const before = read;
  for (const ou of ['电商分公司', '天津分公司', '集采分公司X']) {
    const g = await W.serve({ role: 'boss', status: 'active', orgUnit: ou }, {}, Object.assign({}, deps, { readSnapshot: async () => { read++; return Object.assign({}, snap, { scopeKey: 'unit:' + ou }); } }));
    assert(g.code === 'NO_PERMISSION' && !g.ready && !g.summary && read === before); count++;
  }
  console.log('d601：通过 ' + count + '、失败 0');
}
module.exports = main;
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
