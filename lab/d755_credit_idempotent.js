'use strict';
// d755 · 2026-10-04 客户预付台账幂等：同公司同幂等键重放只记一次（顺序重放、并发重放都一样）；同键换内容拒；
// 一笔原笔只能冲回一次（换个幂等键也不行）；别家公司的原笔不能冲。录入岗位待用户定，这里用演练开关打开写入。
const assert = require('assert');
const { S, stub } = require('./load');
const CC = require('../cloudfunctions/api/custcredit.js');
const db = stub.database();
const C = 'cust_credit_ledger', K = 'FAKE_甲公司';
const readAll = async (c, w) => db.collection(c).where(w).get();
const ON = Object.freeze(Object.assign({}, CC.FLAGS, { recorders: ['FAKE_ROLE'] }));
const actor = { role: 'FAKE_ROLE', _openid: 'FAKE_RECORDER' };
// 2026-10-04 单号归属核对：录入带单号时按计划 / 出库单查公司，演练里计划归甲公司
const REFS = CC.refOwnersFrom(readAll, d => d.companyKey);
const put = (e) => CC.append(db, readAll, actor, Object.assign({ companyKey: K, date: '2026-10-02' }, e), ON, REFS);
const sum = () => CC.summarize(S[C].filter(x => x.companyKey === K), K);
async function main() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__missing = []; S.__throwOn = null; S[C] = []; S.orders = []; S.plans = [{ _id: 'FAKE_PL_FAKE_P1', schemeCode: 'FAKE_P1', companyKey: K }, { _id: 'FAKE_PL_FAKE_P2', schemeCode: 'FAKE_P2', companyKey: K }, { _id: 'FAKE_PL_FAKE_PB1', schemeCode: 'FAKE_PB1', companyKey: 'FAKE_乙公司' }];
  S.orders = [{ _id: 'FAKE_OR_FAKE_OB1', code: 'FAKE_OB1', companyKey: 'FAKE_乙公司' }];
  const a = await put({ kind: 'deposit', amountFen: 500000, idemKey: 'FAKE_K1' }); assert(a.ok && !a.replay, JSON.stringify(a));
  const a2 = await put({ kind: 'deposit', amountFen: 500000, idemKey: 'FAKE_K1' }); assert(a2.ok && a2.replay && a2.id === a.id, '重放回原结果：' + JSON.stringify(a2));
  assert.strictEqual(S[C].length, 1, '重放不许多记一笔'); assert.strictEqual(sum().prepaidFen, 500000);
  const c = await put({ kind: 'deposit', amountFen: 500001, idemKey: 'FAKE_K1' }); assert(!c.ok && c.code === 'CREDIT_IDEM_CONFLICT', '同键换金额要拒：' + JSON.stringify(c));
  // 并发同键（断网重试两次同时到）
  const [p1, p2, p3] = await Promise.all([1, 2, 3].map(() => put({ kind: 'occupy', amountFen: 1234, refCode: 'FAKE_P1', idemKey: 'FAKE_K2' })));
  assert([p1, p2, p3].every(x => x.ok) && [p1, p2, p3].filter(x => x.replay).length === 2, JSON.stringify([p1, p2, p3]));
  assert.strictEqual(S[C].filter(x => x.kind === 'occupy').length, 1, '并发重放只记一笔'); assert.strictEqual(sum().occupiedFen, 1234);
  // 别家同幂等键互不影响
  const o = await CC.append(db, readAll, actor, { companyKey: 'FAKE_乙公司', date: '2026-10-02', kind: 'deposit', amountFen: 7, idemKey: 'FAKE_K1' }, ON);
  assert(o.ok && !o.replay && o.id !== a.id);
  // 冲回只能一次
  const r1 = await put({ kind: 'reverse', amountFen: 1234, reverseOf: p1.id, idemKey: 'FAKE_R1' }); assert(r1.ok && !r1.replay, JSON.stringify(r1));
  const r2 = await put({ kind: 'reverse', amountFen: 1234, reverseOf: p1.id, idemKey: 'FAKE_R1' }); assert(r2.ok && r2.replay, '同键冲回重放回原结果');
  const r3 = await put({ kind: 'reverse', amountFen: 1234, reverseOf: p1.id, idemKey: 'FAKE_R2' }); assert(!r3.ok && r3.code === 'CREDIT_ALREADY_REVERSED', '换键再冲要拒：' + JSON.stringify(r3));
  assert.strictEqual(S[C].filter(x => x.kind === 'reverse').length, 1); assert.strictEqual(sum().occupiedFen, 0);
  const x = await put({ kind: 'reverse', amountFen: 7, reverseOf: o.id, idemKey: 'FAKE_R3' }); assert(!x.ok && x.code === 'CREDIT_BAD_REVERSE', '不能冲别家的');
  const y = await put({ kind: 'reverse', amountFen: 1234, reverseOf: r1.id, idemKey: 'FAKE_R4' }); assert(!y.ok, '不能冲冲回');
  // 单号归属：甲的占用挂乙的计划单号 / 出库单号、查不到的单号、没注入归属查询、归属读失败，一律拒且不落库
  const n0 = S[C].length;
  assert.deepStrictEqual(await REFS('FAKE_PB1'), ['FAKE_乙公司']); assert.deepStrictEqual(await REFS('FAKE_OB1'), ['FAKE_乙公司']); assert.deepStrictEqual(await REFS('FAKE_NO_SUCH'), []);   // 归属查询本身查得到乙
  for (const ref of ['FAKE_PB1', 'FAKE_OB1', 'FAKE_NO_SUCH']) {
    const w = await put({ kind: 'occupy', amountFen: 50, refCode: ref, idemKey: 'FAKE_W' + ref }); assert(!w.ok && w.code === 'CREDIT_BAD_ENTRY', '甲挂 ' + ref + ' 要拒：' + JSON.stringify(w));
  }
  const w2 = await CC.append(db, readAll, actor, { companyKey: K, date: '2026-10-02', kind: 'occupy', amountFen: 50, refCode: 'FAKE_P1', idemKey: 'FAKE_W_NOREF' }, ON); assert(!w2.ok && w2.code === 'CREDIT_BAD_ENTRY', '没注入归属查询要拒');
  const w3 = await CC.append(db, readAll, actor, { companyKey: K, date: '2026-10-02', kind: 'occupy', amountFen: 50, refCode: 'FAKE_P1', idemKey: 'FAKE_W_RF' }, ON, async () => { throw new Error('FAKE_TIMEOUT'); }); assert(!w3.ok && w3.code === 'CREDIT_READ_FAILED', '归属读失败要拒');
  assert.strictEqual(S[C].length, n0, '被拒的不许落库');
  // 释放不能多于这张单的占用
  await put({ kind: 'occupy', amountFen: 300, refCode: 'FAKE_P2', idemKey: 'FAKE_K3' });
  const rel = await put({ kind: 'release', amountFen: 301, refCode: 'FAKE_P2', idemKey: 'FAKE_K4' }); assert(!rel.ok && rel.code === 'CREDIT_OVER_RELEASE', JSON.stringify(rel));
  const rel2 = await put({ kind: 'release', amountFen: 300, refCode: 'FAKE_P2', idemKey: 'FAKE_K4' }); assert(rel2.ok);
  const s = sum(); assert(s.state === 'ok' && s.prepaidFen === 500000 && s.occupiedFen === 0 && s.availableFen === 500000, JSON.stringify(s));
  console.log('d755 passed：同键重放只记一笔并回原结果、三路并发同键只落一笔、同键换内容拒、别家同键互不影响、冲回只一次（换键也拒）、不冲别家／不冲冲回、释放不超占用、甲的占用挂乙的计划／出库单号或查不到的单号拒、归属读失败拒');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
