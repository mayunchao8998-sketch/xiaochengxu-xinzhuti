// 演练 d6126（问741 S2／问726 一）：getSpecPriority 寄存账的待审、已锁计划只取本单位计划
//   集采、本部的物采问先处理哪个规格：建议吨＝在库 6 吨减本单位待审 2 吨 ＝ 4 吨，不被自营 100 吨待审计划扣光；自营物采照旧
// 反证：撤掉寄存账取本单位计划 → 集采、本部必须变红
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
const tonsOf = (r, spec) => { const x = r && r.priority && (r.priority.rows || []).find(y => y.spec === spec); return x ? x.tons : null; };
(async () => {
  console.log('══ ① 修后 ══');
  seed();
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  for (const [id, ow, nm] of [['pj', J, '集采物采'], ['ph', H, '本部物采']]) {
    const r = await run(X, id, 'priority', {});
    ok(tonsOf(r, SPEC[ow]) === 4, nm + ' 建议吨 4（在库 6 − 本单位待审 2），实：' + tonsOf(r, SPEC[ow]));
    ok(books(r).every(b => b === (ow === J ? '集采' : '本部')), nm + ' 回答只带本账记号');
  }
  { const r = await run(X, 'pb', 'priority', {});
    ok(tonsOf(r, SPEC['']) === 3, '自营物采 建议吨 3（在库 6 − 自营待审 3），自营路径照旧，实：' + tonsOf(r, SPEC[''])); }
  { const r = await run(X, ADJ(), 'priority', {});
    ok(tonsOf(r, SPEC[J]) === 4, '运维点名集采 建议吨 4（在库 6 − 集采待审 2），实：' + tonsOf(r, SPEC[J])); }
  console.log('\n══ ② 反证：撤掉寄存账取本单位计划 ══');
  seed();
  const X0 = asstOf(fresh('cloudfunctions/ai/index.js', MUT));
  for (const [id, ow, nm] of [['pj', J, '集采物采'], ['ph', H, '本部物采']]) {
    const r = await run(X0, id, 'priority', {});
    ok(tonsOf(r, SPEC[ow]) === null, '撤修后 ' + nm + ' 该规格被自营 100 吨待审扣光、没有建议吨（反证变红，实：' + tonsOf(r, SPEC[ow]) + '）');
  }
  { const r = await run(X0, ADJ(), 'priority', {});
    ok(tonsOf(r, SPEC[J]) === null, '撤修后 运维点名集采 该规格被自营 100 吨待审扣光、没有建议吨（反证变红，实：' + tonsOf(r, SPEC[J]) + '）'); }
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d6126 有 ' + bad + ' 处不对') : '✅ d6126 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6126 异常'); process.exit(1); });
