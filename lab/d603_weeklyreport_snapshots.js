'use strict';
const assert = require('assert'), W = Object.assign({}, require('../cloudfunctions/api/weeklyreport'), require('../cloudfunctions/api/weeklyseal'));
const docs = Object.create(null); let adds = 0;
const db = { collection: () => ({ add: async ({ data }) => { adds++; if (docs[data._id]) { const e = Error('duplicate'); e.errCode = -502001; throw e; } docs[data._id] = JSON.parse(JSON.stringify(data)); }, doc: id => ({ get: async () => ({ data: docs[id] }) }) }) };
const report = { ready: true, complete: true, scopeKey: 'role:boss', sourceHash: 'hash-one', calculationVersion: W.VERSION,
  period: { kind: 'lastWeek', current: ['2026-09-21', '2026-09-27'] }, summary: { grossFen: 10000 } };
async function main() {
  const a = await W.sealSnapshot(db, report, 'role:boss', 1);
  const again = await W.sealSnapshot(db, report, 'role:boss', 1);
  assert(a.id === again.id && Object.keys(docs).length === 1 && adds === 2);
  let bad = false;
  try { await W.sealSnapshot(db, Object.assign({}, report, { summary: { grossFen: 20000 } }), 'role:boss', 1); } catch (e) { bad = e.message === 'SNAPSHOT_CONFLICT'; }
  assert(bad && docs[a.id].summary.grossFen === 10000);
  const b = await W.sealSnapshot(db, Object.assign({}, report, { summary: { grossFen: 20000 } }), 'role:boss', 2);
  assert(b.id !== a.id && Object.keys(docs).length === 2);
  bad = false; try { await W.sealSnapshot(db, report, 'unit:电商分公司', 1); } catch (e) { bad = true; }
  assert(bad, '不得把全公司结果封成单位');
  console.log('d603：通过 4、失败 0');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
