'use strict';
// d756 · 2026-10-04 客户预付台账整数分：只收正的安全整数分（小数、串、0、负数、超 2^53 都拒），合计整数相加不漂移；
// 1000 笔 0.1 元＋1000 笔 0.2 元＝300 元整，占用 0.3 元后可用 299.70 元整（浮点元会漂）。
const assert = require('assert');
const { S, stub } = require('./load');
const CC = require('../cloudfunctions/api/custcredit.js');
const db = stub.database();
const C = 'cust_credit_ledger', K = 'FAKE_甲公司';
const readAll = async (c, w) => db.collection(c).where(w).get();
const ON = Object.freeze(Object.assign({}, CC.FLAGS, { recorders: ['FAKE_ROLE'] }));
const actor = { role: 'FAKE_ROLE', _openid: 'FAKE_RECORDER' };
let n = 0;
// 2026-10-04 单号归属核对：录入带单号时按计划 / 出库单查公司，演练里计划归甲公司
const REFS = CC.refOwnersFrom(readAll, d => d.companyKey);
const put = (e) => CC.append(db, readAll, actor, Object.assign({ companyKey: K, date: '2026-10-02', idemKey: 'FAKE_K' + (++n) }, e), ON, REFS);
async function main() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__missing = []; S.__throwOn = null; S[C] = []; S.orders = []; S.plans = [{ _id: 'FAKE_PL_FAKE_P1', schemeCode: 'FAKE_P1', companyKey: K }];
  for (const bad of [10.5, 0.1, '100', 0, -100, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, null, undefined, 1e300]) {
    const r = await put({ kind: 'deposit', amountFen: bad }); assert(!r.ok && r.code === 'CREDIT_BAD_ENTRY', '不该收 ' + String(bad));
  }
  assert.strictEqual(S[C].length, 0);
  for (let i = 0; i < 1000; i++) { assert((await put({ kind: 'deposit', amountFen: 10 })).ok); assert((await put({ kind: 'deposit', amountFen: 20 })).ok); }
  assert((await put({ kind: 'occupy', amountFen: 30, refCode: 'FAKE_P1' })).ok);
  const s = CC.summarize(S[C], K);
  assert.strictEqual(s.prepaidFen, 30000); assert.strictEqual(s.occupiedFen, 30); assert.strictEqual(s.availableFen, 29970);
  assert(Number.isSafeInteger(s.availableFen) && s.entries.every(e => Number.isSafeInteger(e.amountFen)));
  let f = 0; for (let i = 0; i < 1000; i++) { f += 0.1; f += 0.2; } assert.notStrictEqual(f - 0.3, 299.7, '对照：浮点元确实会漂');
  // 已落库的脏数据（元、小数分）不拿来算
  assert.strictEqual(CC.summarize([{ _id: 'cc_x', companyKey: K, kind: 'deposit', amountFen: 0.1, date: '2026-10-02' }], K).state, 'unknown');
  assert.strictEqual(CC.summarize([{ _id: 'cc_x', companyKey: K, kind: 'deposit', amountFen: 2 ** 53, date: '2026-10-02' }], K).state, 'unknown');
  console.log('d756 passed：小数／串／0／负／超安全整数／NaN／空一律拒，2000 笔 0.1＋0.2 元合计 30000 分整、可用 29970 分整，库里小数分与超界数回未知');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
