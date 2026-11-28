'use strict';
// d758 · 2026-10-04 客户预付台账字段登记：qMyCredit 新出口不吃旧基线，只登记「预付 prepaidFen、已占用 occupiedFen、可用 availableFen、流水 entries、state」
// 和流水五字段，只给客户；严格白名单——台账 _id、公司 key、幂等键、摘要、冲回原笔、录入人 openid / 岗位 / 时间都拿掉，内部岗、闻喜库收不到。
const assert = require('assert');
const fr = require('../cloudfunctions/api/fieldreg');
const TOP = ['state', 'prepaidFen', 'occupiedFen', 'availableFen', 'entries'], ROW = ['kind', 'label', 'amountFen', 'date', 'refCode'];
const SRV = ['_id', 'companyKey', 'idemKey', 'digest', 'reverseOf', 'by', 'byRole', 'at'];
for (const f of TOP) assert(fr.REG.credit[f] && fr.REG.credit[f].c === 'D' && JSON.stringify(fr.REG.credit[f].only) === '["guest"]', '未登记 ' + f);
for (const f of ROW) assert(fr.REG.creditEntry[f] && fr.REG.creditEntry[f].c === 'D' && JSON.stringify(fr.REG.creditEntry[f].only) === '["guest"]', '未登记 ' + f);
for (const f of SRV) assert.strictEqual(fr.REG.creditEntry[f] && fr.REG.creditEntry[f].c, 'S', f + ' 要登记成只服务端');
assert(fr.ENFORCE.credit === true && fr.ENFORCE.creditEntry === true, '新出口严格白名单');
const row = { kind: 'occupy', label: '占用', amountFen: -2340, date: '2026-10-04', refCode: 'FAKE_P018' };
const dirty = Object.assign({}, row, { _id: 'cc_FAKE', companyKey: 'FAKE_乙公司', idemKey: 'FAKE_K', digest: 'FAKE', reverseOf: 'cc_FAKE0', by: 'FAKE_OPENID', byRole: 'boss', at: 'FAKE', costPrice: 999999, unitPrice: 4321 });
assert.deepStrictEqual(fr.guard('creditEntry', 'guest', dirty, { action: 'qMyCredit' }), row, '只留登记的五个');
const top = { state: 'ok', prepaidFen: 1, occupiedFen: 0, availableFen: 1, entries: [] };
assert.deepStrictEqual(fr.guard('credit', 'guest', Object.assign({ companyKey: 'FAKE_乙公司', openid: 'FAKE_OPENID' }, top), { action: 'qMyCredit' }), top);
for (const role of ['admin', 'boss', 'keeper', 'sales', 'purchase', 'wenxi']) {
  assert.deepStrictEqual(fr.guard('credit', role, top, { action: 'qMyCredit', actor: { role, orgUnit: '公司领导' } }), {}, role + ' 收不到');
  assert.deepStrictEqual(fr.guard('creditEntry', role, row, { action: 'qMyCredit', actor: { role, orgUnit: '公司领导' } }), {}, role + ' 收不到流水');
}
console.log('d758 passed：五个顶层＋五个流水字段只登记给客户、八个台账字段登记为只服务端、严格白名单拿掉成本单价 openid 别家 key、六个非客户岗收空');
