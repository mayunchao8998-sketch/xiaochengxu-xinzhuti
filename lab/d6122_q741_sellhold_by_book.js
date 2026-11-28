// 演练 d6122（问741 S1／问726 一）：getSellOrHold 寄存账的待审、已锁计划只取本单位计划
//   集采、本部的物采问卖还是压：自营有 100 吨待审计划压在同规格上，结果不变（不再把自营计划吨数扣到寄存库存上）；本单位自己的待审计划照扣；自营物采照旧
// 反证：撤掉寄存账取本单位计划（改回全库计划）→ 集采、本部必须变红
// -*- coding: utf-8 -*-
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, SPEC, reset, meOf, books, fresh, ok, as, S } = F;
const ROOT = require('./load').ROOT;
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
async function run(X, id, intent, args) {
  const me = typeof id === 'string' ? meOf(id) : id; as(me._openid);
  try { return await X.a.answer(me, intent, args || {}, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
}
function seed() {
  reset();
  // 入库补结算标记（才有成本层）；寄存账各自一张待审计划吨数 2；自营另有一张待审计划压在寄存规格上（100 吨），本不该扣到寄存库存上
  S.orders.filter(o => o.mode === 'in').forEach(o => o.items.forEach(i => { i.settled = true; i.costAmount = i.costPrice * i.weight; }));
  [J, H].forEach(ow => { const p = S.plans.find(x => x.stockOwner === ow); p.rows = [{ spec: SPEC[ow], weight: 2 }]; });
  S.plans.push({ _id: 'pSELF-BIG', status: 'pending', createTime: new Date(2026, 9, 21), orgUnit: '贸易分公司', rows: [{ spec: SPEC[J], weight: 100 }, { spec: SPEC[H], weight: 100 }] });
  S.plans.push({ _id: 'pSELF-OWN', status: 'pending', createTime: new Date(2026, 9, 21), orgUnit: '贸易分公司', rows: [{ spec: SPEC[''], weight: 3 }] });
}
const MUT = { 'cloudfunctions/ai/assistant.js': { replace: [{ from: "data.ledgerUnit(me) && (me._lv || me.role !== 'admin') && typeof env.plansStrict === 'function'", to: 'false' }] } };
const ADJ = () => Object.assign({}, meOf('a'), { _lv: J });   // 运维点名问集采（问741 审核补：admin 挂 _lv 也按集采账）
const ask = (X, id, ow, tons) => run(X, id, 'sellHold', { spec: SPEC[ow], tons: tons, quote: 3600 });
(async () => {
  console.log('══ ① 修后 ══');
  seed();
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  for (const [id, ow, nm] of [['pj', J, '集采物采'], ['ph', H, '本部物采']]) {
    const r = await ask(X, id, ow, 1), r5 = await ask(X, id, ow, 5);
    ok(r.sellhold && r.sellhold.status === 'ok', nm + ' 问 1 吨：自营 100 吨待审计划不占寄存库存，算得出（实：' + (r.sellhold && r.sellhold.status) + '）');
    ok(r5.sellhold && r5.sellhold.status === 'unavailable' && (r5.sellhold.reasons || []).indexOf('SHORT_STOCK') >= 0, nm + ' 问 5 吨：本单位自己待审 2 吨照扣，在库 6 吨只剩 4 吨 → 吨数不够（实：' + (r5.sellhold && r5.sellhold.reasons) + '）');
    ok(books(r).every(b => b === (ow === J ? '集采' : '本部')), nm + ' 回答只带本账记号');
  }
  { const r = await ask(X, 'pb', '', 3);
    ok(r.sellhold && r.sellhold.status === 'ok', '自营物采 问 3 吨（在库 6、自营待审 3）仍算得出，口径照旧');
    const r2 = await ask(X, 'pb', '', 3.5);
    ok(r2.sellhold && r2.sellhold.status === 'unavailable', '自营物采 问 3.5 吨：自营待审 3 吨照扣 → 吨数不够（自营路径一字未动）'); }
  { const r = await ask(X, ADJ(), J, 1), r5 = await ask(X, ADJ(), J, 5);
    ok(r.sellhold && r.sellhold.status === 'ok', '运维点名集采 问 1 吨：自营 100 吨待审计划不占集采库存，算得出（实：' + (r.sellhold && r.sellhold.status) + '）');
    ok(r5.sellhold && r5.sellhold.status === 'unavailable' && (r5.sellhold.reasons || []).indexOf('SHORT_STOCK') >= 0, '运维点名集采 问 5 吨：集采自己待审 2 吨照扣 → 吨数不够（实：' + (r5.sellhold && r5.sellhold.reasons) + '）'); }
  console.log('\n══ ② 反证：撤掉寄存账取本单位计划 ══');
  seed();
  const X0 = asstOf(fresh('cloudfunctions/ai/index.js', MUT));
  for (const [id, ow, nm] of [['pj', J, '集采物采'], ['ph', H, '本部物采']]) {
    const r = await ask(X0, id, ow, 1);
    ok(r.sellhold && r.sellhold.status === 'unavailable', '撤修后 ' + nm + ' 被自营 100 吨待审计划扣光（反证变红，实：' + (r.sellhold && r.sellhold.status) + '）');
  }
  { const r = await ask(X0, ADJ(), J, 1);
    ok(r.sellhold && r.sellhold.status === 'unavailable', '撤修后 运维点名集采 被自营 100 吨待审计划扣光（反证变红，实：' + (r.sellhold && r.sellhold.status) + '）'); }
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d6122 有 ' + bad + ' 处不对') : '✅ d6122 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6122 异常'); process.exit(1); });
