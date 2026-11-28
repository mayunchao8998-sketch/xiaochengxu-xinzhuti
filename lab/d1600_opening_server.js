'use strict';
// d1600 · E17 路：单位寄存货「期初」服务端口径（规格 §一）——不改 proposeUnitOpening/reviewUnitFix 的业务，只验：
// ① 期初入口权限＝服务端下发 caps.opening（仅 keeper/admin；前端不自判角色）② 非 keeper/admin 调提案被拒
// ③ 已有账报「已有账，请走更正」④ 幂等：同 reqId 同内容回放、同 reqId 异内容拒 ⑤ 提案人≠审批人
// ⑥ 退回必填原因、退回后换新 reqId 重提得新单 ⑦ 单条读回 unit／needsReviewer／等谁（名字，来自 expectedReviewers）
// 用法：node lab/d1600_opening_server.js
const assert = require('node:assert/strict');
const { env, roles } = require('./d670-unitstock-partial');
const U = '贸易分公司', admin = { role: 'admin', _openid: 'fixture-admin', name: '运维甲' };
const who = Object.assign({}, roles, { admin, purchase: { role: 'purchase', _openid: 'fixture-pur' }, boss2: { role: 'boss', orgUnit: '公司领导', _openid: 'fixture-boss-2' } });
let n = 0; const ok = (m) => { n++; console.log('PASS ' + m); };
const mk = (o) => env(Object.assign({ reviewerNames: async ids => Object.fromEntries(ids.map(i => [i, i === 'fixture-boss' ? '领导甲' : '领导乙'])) }, o || {}));
(async () => {
  const x = mk(), call = (a, r, e) => x.svc.execute(a, who[r], e);
  // ① caps.opening
  const cap = async r => { const v = await call('qUnitStockBal', r, { unit: U, limit: 1 }); return v.caps && v.caps.opening; };
  assert.equal(await cap('keeper'), true); assert.equal(await cap('admin'), true);
  assert.notEqual(await cap('sales'), true); assert.notEqual(await cap('boss'), true);
  ok('① caps.opening：库管、运维 true；业务经理、领导不是');
  // ② 非 keeper/admin 调提案被拒
  for (const r of ['sales', 'boss', 'purchase']) await assert.rejects(() => call('proposeUnitOpening', r, { reqId: 'r-x-' + r, unit: U, spec: 'Φ16×9000', after: { pieces: 1, weight: 1 }, reason: '接账期初盘点' }));
  assert.equal(Object.keys(x.db.dump()).filter(k => k.startsWith('unit_stock_fixes/')).length, 0);
  ok('② 业务经理、领导、采购调提案被拒，没有落单');
  // ④ 幂等
  const a = { reqId: 'r-open-1', unit: U, spec: 'Φ16×9000', after: { pieces: 120, weight: 8.64 }, reason: '接账期初盘点' };
  const f1 = await call('proposeUnitOpening', 'keeper', a), f2 = await call('proposeUnitOpening', 'keeper', a);
  assert.equal(f1.fixId, f2.fixId); assert.equal(f2.replay, true);
  assert.equal(Object.keys(x.db.dump()).filter(k => k.startsWith('unit_stock_fixes/')).length, 1);
  await assert.rejects(() => call('proposeUnitOpening', 'keeper', Object.assign({}, a, { after: { pieces: 121, weight: 8.64 } })), /请求编号已用于别的内容/);
  ok('④ 重复提交：同 reqId 同内容回放同一单（只一条），异内容被拒');
  // ⑦ 单条读
  const one = async r => (await call('qUnitStockFixes', r, { fixId: f1.fixId })).rows[0];
  const v = await one('keeper');
  assert.equal(v.kind, 'opening'); assert.equal(v.unit, U); assert.equal(v.needsReviewer, false); assert.deepEqual(v.waitFor, ['领导甲']);
  ok('⑦ 单条读：kind=opening、unit、needsReviewer=false、等谁＝[领导甲]');
  // ③ 已有账：先让 f1 通过，再提同规格
  await assert.rejects(() => call('reviewUnitFix', 'keeper', { fixId: f1.fixId, rev: 0, approve: true }));
  const fa = await call('proposeUnitOpening', 'keeper', { reqId: 'r-open-adm0', unit: U, spec: 'Φ26×9000', after: { pieces: 1, weight: 1 }, reason: '运维直办' });
  await call('reviewUnitFix', 'admin', { fixId: fa.fixId, rev: 0, approve: true });   // 问349：运维不指名原应审批人也能批，不拦
  ok('⑤ 库管自己批不了；运维不带原应审批人照批（问349，记运维直办）');
  const f3 = await call('proposeUnitOpening', 'admin', { reqId: 'r-open-adm', unit: U, spec: 'Φ25×9000', after: { pieces: 1, weight: 1 }, reason: '运维代录期初' });
  await call('reviewUnitFix', 'admin', { fixId: f3.fixId, rev: 0, approve: true, actingFor: 'fixture-boss' });   // 问349：运维全功能，自提自批不拦
  ok('⑤ 运维自己提的单，运维可自批（问349）');
  await call('reviewUnitFix', 'boss', { fixId: f1.fixId, rev: 0, approve: true });
  await assert.rejects(() => call('proposeUnitOpening', 'keeper', Object.assign({}, a, { reqId: 'r-open-2' })), /已有账，请走更正/);
  ok('③ 已有账：同规格再提期初回「已有账，请走更正」');
  // ⑥ 退回
  const g = await call('proposeUnitOpening', 'keeper', { reqId: 'r-open-3', unit: U, spec: 'Φ32×9000', after: { pieces: 5, weight: 2 }, reason: '接账期初盘点' });
  await assert.rejects(() => call('reviewUnitFix', 'boss', { fixId: g.fixId, rev: 0, approve: false, reviewNote: '' }));
  await call('reviewUnitFix', 'boss', { fixId: g.fixId, rev: 0, approve: false, reviewNote: '吨数与盘点单不符' });
  const rj = await one2(g.fixId); function one2(id) { return call('qUnitStockFixes', 'keeper', { fixId: id }).then(r => r.rows[0]); }
  assert.equal(rj.status, 'rejected'); assert.equal(rj.reviewNote, '吨数与盘点单不符');
  const g2 = await call('proposeUnitOpening', 'keeper', { reqId: 'r-open-4', unit: U, spec: 'Φ32×9000', after: { pieces: 5, weight: 2.1 }, reason: '接账期初盘点' });
  assert.notEqual(g2.fixId, g.fixId);
  ok('⑥ 退回必填原因；退回后换新 reqId 重提得新单（旧单不动）');
  // ⑦ 无审批人
  const y = mk({ reviewersForUnit: () => [] }), cy = (a2, r, e) => y.svc.execute(a2, who[r], e);
  const h = await cy('proposeUnitOpening', 'keeper', { reqId: 'r-open-5', unit: U, spec: 'Φ16×9000', after: { pieces: 1, weight: 1 }, reason: '接账期初盘点' });
  assert.equal(h.needsReviewer, true);
  const hv = (await cy('qUnitStockFixes', 'keeper', { fixId: h.fixId })).rows[0];
  assert.equal(hv.needsReviewer, true); assert.deepEqual(hv.waitFor, []);
  ok('⑦ 无授权审批人：needsReviewer=true、等谁为空');
  console.log('d1600 全过 ' + n + ' 组');
})().catch(e => { console.error(e); process.exitCode = 1; });
