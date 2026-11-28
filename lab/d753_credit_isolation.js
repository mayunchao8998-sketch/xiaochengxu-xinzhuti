'use strict';
// d753 · 2026-10-04 客户预付台账 qMyCredit 隔离：只回本公司；事件里塞别家公司 key / coIds / 单号 / 伪造岗位一概不认；
// 内部五岗、闻喜库、未启用、员工（开关默认关）一律拒；下发只有登记字段，台账 _id、公司 key、幂等键、录入人 openid 都不出去。
const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
// 2026-10-04 guestView 默认关（章程红线一）；本演练只测「开了例外以后」的隔离和读失败，演练内换一份开着的开关（不改源码）
const CCm = require('../cloudfunctions/api/custcredit.js'); CCm.FLAGS = Object.freeze(Object.assign({}, CCm.FLAGS, { guestView: true }));
assert(CCm.FLAGS.guestView === true && require('../cloudfunctions/api/custcredit.js').FLAGS.guestView === true, '演练内开关没换上');
const C = 'cust_credit_ledger';
const row = (id, key, kind, amt, date, x) => Object.assign({ _id: id, companyKey: key, kind, amountFen: amt, date, refCode: '', reverseOf: '', idemKey: 'FAKE_IDEM_' + id, digest: 'FAKE', by: 'FAKE_RECORDER_OPENID', byRole: 'boss', at: new Date() }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  const U = (id, role, x) => Object.assign({ _id: 'FAKE_U_' + id, _openid: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: role === 'boss' ? '公司领导' : '物资贸易总部', company: '山西建投物资贸易有限公司' }, x || {});
  S.users = [U('ga', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司' }), U('gs', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', companyRole: 'staff' }),
    U('gb', 'guest', { company: 'FAKE_乙公司', companyKey: 'FAKE_乙公司' }), U('gp', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', status: 'pending' }),
    U('sales', 'sales'), U('boss', 'boss'), U('admin', 'admin'), U('keeper', 'keeper'), U('purchase', 'purchase'), U('wenxi', 'wenxi')];
  S[C] = [row('cc_A1', 'FAKE_甲公司', 'deposit', 2000000, '2026-10-02'), row('cc_A2', 'FAKE_甲公司', 'occupy', 234000, '2026-10-04', { refCode: 'FAKE_P018' }),
    row('cc_B1', 'FAKE_乙公司', 'deposit', 99999901, '2026-10-01'), row('cc_B2', 'FAKE_乙公司', 'occupy', 77777, '2026-10-03', { refCode: 'FAKE_PB9' })];
  S.plans = []; S.orders = []; S.requests = []; S.reqResults = []; S.oplogs = []; S.counters = [];
}
const q = async (who, ev) => { as('FAKE_' + who); return api.main(Object.assign({ action: 'qMyCredit' }, ev || {})); };
async function main() {
  seed();
  const before = JSON.stringify(S[C]);
  const a = await q('ga'); assert(a.ok, JSON.stringify(a));
  assert.strictEqual(a.data.state, 'ok');
  assert.strictEqual(a.data.prepaidFen, 2000000); assert.strictEqual(a.data.occupiedFen, 234000); assert.strictEqual(a.data.availableFen, 1766000);
  assert.deepStrictEqual(Object.keys(a.data).sort(), ['availableFen', 'entries', 'occupiedFen', 'prepaidFen', 'state']);
  a.data.entries.forEach(e => assert.deepStrictEqual(Object.keys(e).sort(), ['amountFen', 'date', 'kind', 'label', 'refCode']));
  const txt = JSON.stringify(a);
  for (const bad of ['FAKE_乙公司', '99999901', '77777', 'FAKE_PB9', 'cc_', 'FAKE_IDEM', 'FAKE_RECORDER_OPENID', 'companyKey', 'idemKey', 'byRole']) assert(!txt.includes(bad), '下发里出现了 ' + bad);
  // 越权：知道别家公司 key、构造参数
  for (const ev of [{ companyKey: 'FAKE_乙公司' }, { coIds: ['FAKE_gb'] }, { company: 'FAKE_乙公司' }, { id: 'cc_B1' }, { openid: 'FAKE_gb', role: 'admin', _openid: 'FAKE_gb' }, { key: 'FAKE_乙公司', where: { companyKey: 'FAKE_乙公司' } }]) {
    const r = await q('ga', ev); assert(r.ok, JSON.stringify(r));
    assert.strictEqual(r.data.prepaidFen, 2000000, '塞参数换到了别家：' + JSON.stringify(ev));
    assert(!JSON.stringify(r).includes('99999901'));
  }
  const b = await q('gb'); assert(b.ok && b.data.prepaidFen === 99999901 && !JSON.stringify(b).includes('2000000'), '乙只看乙');
  // 内部岗、闻喜库、未启用、员工（开关默认关）拒，同一句不分存在与否
  for (const who of ['sales', 'boss', 'admin', 'keeper', 'purchase', 'wenxi', 'gp', 'gs']) {
    const r = await q(who, { companyKey: 'FAKE_甲公司' });
    assert(!r.ok, who + ' 不该拿到客户预付'); assert(!JSON.stringify(r).includes('2000000'));
  }
  assert.strictEqual(JSON.stringify(S[C]), before, '只读接口不许写台账');
  // 没公司 key 的客户：没有台账＝none，不拿空 key 去匹配
  seed(); S.users.find(u => u._id === 'FAKE_U_ga').companyKey = ''; S.users.find(u => u._id === 'FAKE_U_ga').company = '';
  S[C].push(row('cc_N1', '', 'deposit', 5, '2026-10-01'));
  const n = await q('ga'); assert(!n.ok || (n.data.state !== 'ok' && n.data.prepaidFen === null), JSON.stringify(n));
  console.log('d753 passed：本公司三数、塞别家 key／coIds／单号／伪造岗位不换公司、内部五岗＋闻喜库＋未启用＋员工拒、只下发五个登记字段、不写库');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
