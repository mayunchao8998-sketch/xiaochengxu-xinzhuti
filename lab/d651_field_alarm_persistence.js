'use strict';
const assert = require('assert'), path = require('path');
const file = path.resolve(__dirname, '../cloudfunctions/api/fieldreg');
const rows = new Map(); let failWrite = false;
const db = { collection: name => { assert.strictEqual(name, 'field_registry_alarms'); return {
  doc: id => ({ set: async ({ data }) => { if (failWrite) throw Error('FAKE_FAILURE'); rows.set(id, data); } }),
  orderBy: () => ({ limit: () => ({ get: async () => ({ data: [...rows.values()] }) }) })
}; } };
function cold() { delete require.cache[require.resolve(file)]; return require(file); }
async function main() {
  let fr = cold();
  assert(typeof fr.flush === 'function', '必须有可等待的持久化完成点');
  fr.guard('order', 'boss', { fakeNewField: 'DO_NOT_STORE_VALUE' });
  let r = await fr.flush(db); assert(r.ok && rows.size === 1);
  fr = cold(); assert(fr.ALARMS.length === 0);
  r = await fr.list({ role: 'admin', status: 'active' }, db);
  assert(r.ok && r.data.length === 1 && r.data[0].field === 'fakeNewField');
  assert(!JSON.stringify(r).includes('DO_NOT_STORE_VALUE'));
  for (const role of ['boss', 'keeper', 'sales', 'purchase', 'wenxi', 'guest']) assert(!(await fr.list({ role, status: 'active' }, db)).ok);
  assert(!(await fr.list({ role: 'admin', status: 'disabled' }, db)).ok);
  fr.guard('order', 'boss', { fakeNewField: 'ANOTHER_VALUE' }); await fr.flush(db); assert(rows.size === 1);
  fr.guard('request', 'guest', { reqId: 'FAKE_RID' }); failWrite = true;
  r = await fr.flush(db); assert(!r.ok && r.failed > 0);
  failWrite = false; r = await fr.flush(db); assert(r.ok && rows.size === 2);
  console.log('d651：通过 7、失败 0');
}
module.exports = main;
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
