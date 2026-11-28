// -*- coding: utf-8 -*-
// 问628 找单演练（d6020～d6029）共用造数：在问452 三本账桩上，给自营业务经理 sb 加一批有规律的单（两张甲家 30 吨、一张乙家 12.5 吨、一张计划），
// 另加：同单位另一位业务经理 sb2 的丙家单（sb 不该看到）、本部 sh 的丁家单、集采 sj 的戊家单（三本账互不可见）。
// 所有期望值由本文件里的 EXPECT 函数从同一份桩数据算出，演练不写死答案。
const F = require('./q452_ai_fixture');
const { S, U, reset, meOf, fresh, as } = F;
const TODAY = '2026-11-20';
function mk(base, x) { return Object.assign({}, base, x); }
function seed() {
  reset();
  S.users.push(U('sb2', 'sales', { orgUnit: '贸易分公司' }));
  const o0 = S.orders.find(x => x._id === 'oZZS'), p0 = S.plans.find(x => x._id === 'pZZS');
  const out = (id, code, party, date, items, who, unit, owner) => mk(o0, { _id: id, code, customer: party, customerName: party, party, date, createTime: new Date(date + 'T08:00:00'), items: items.map(([spec, weight]) => ({ spec, weight, unitPrice: 3500, price: 3500, costPrice: 3100 })), totalWeight: items.reduce((a, b) => a + b[1], 0), _openid: who, salesOpenid: who, orgUnit: unit, stockOwner: owner || undefined });
  S.orders.push(
    out('q1', 'CK-202610-011', '甲家商贸有限公司', '2026-10-10', [['Φ18×9000', 30]], 'o-sb', '贸易分公司'),
    out('q2', 'CK-202610-012', '甲家商贸有限公司', '2026-10-18', [['Φ18×12000', 30]], 'o-sb', '贸易分公司'),
    out('q3', 'CK-202610-021', '乙家物资有限公司', '2026-10-25', [['Φ25×9000', 12.5]], 'o-sb', '贸易分公司'),
    out('q4', 'CK-202610-031', '丙家钢贸有限公司', '2026-10-26', [['Φ20×9000', 8]], 'o-sb2', '贸易分公司'),
    out('q5', 'CK-202610-041', '丁家建材有限公司', '2026-10-27', [['Φ32×9000', 15]], 'o-sh', F.H, F.H),
    out('q6', 'CK-202610-051', '戊家实业有限公司', '2026-10-28', [['Φ28×9000', 9]], 'o-sj', F.J, F.J));
  S.plans.push(mk(p0, { _id: 'qp1', schemeCode: 'JH-202611-005', customerName: '甲家商贸有限公司', planDate: '2026-11-03', createTime: new Date('2026-11-01T08:00:00'), status: 'pending', rows: [{ spec: 'Φ18×9000', weight: 30, pieces: 12 }], totalWeight: 30, _openid: 'o-sb', salesOpenid: 'o-sb', orgUnit: '贸易分公司' }));
}
// 取调用人眼前的 answer：和线上同一份 envLazy
function runner(mods) {
  const ai = fresh('cloudfunctions/ai/index.js', mods);
  const path = require('path'), ROOT = require('./load').ROOT;
  const a = require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports;
  return async (me, args, tool, today) => { as(me._openid); return a.answer(me, tool || 'findDoc', args, today || TODAY, ai._t.envLazy(me)); };
}
// 撤修反证：quiet(fn) 里 ok 失败只数进红条数、不进总失败数；返回红了几条（要求 > 0 才算反证成立）
let quietN = null;
const ok = (c, m) => { if (quietN !== null) { if (!c) quietN++; return; } F.ok(c, m); };
async function quiet(fn) { quietN = 0; try { await fn(); } catch (e) { quietN++; } const n = quietN; quietN = null; return n; }
async function proof(name, fn) { const n = await quiet(fn); ok(n > 0, '撤修 ' + name + ' → 红 ' + n + ' 条'); return n; }
module.exports = Object.assign({}, F, { TODAY, seed, runner, ok, quiet, proof });
