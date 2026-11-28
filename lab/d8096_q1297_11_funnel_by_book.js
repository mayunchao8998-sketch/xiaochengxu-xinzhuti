// -*- coding: utf-8 -*-
// 演练 d8096（问1297-11）：漏斗按登录人当前账取本账——本部、集采领导可看本账漏斗，别家数＝0；山晋照旧；其余分公司领导照旧拒
//   反证：①闸还原（本部、集采领导被拒）必须红；②撤掉账视图（本部领导拿到自营漏斗数）必须红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, TOK, reset, meOf, books, fresh, ok, fails, as, S } = F;
const ROOT = require('./load').ROOT;
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
function seed() { reset(); S.plans.forEach(p => { p.planDate = '2026-10-20'; p.totalWeight = 10; }); }
async function ask(X, me) {
  as(me._openid);
  try { return await X.a.answer(me, 'funnel', { from: '2026-10-01', to: '2026-10-31' }, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
}
const mark = r => ['', J, H].filter(o => JSON.stringify(r).indexOf('PL' + TOK[o]) >= 0);
(async () => {
  console.log('══ ① 修后 ══');
  seed();
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  for (const [nm, id, ow] of [['山晋（贸易分公司）领导', 'bm', ''], ['集采领导', 'bj', J], ['本部领导', 'bh', H]]) {
    const r = await ask(X, id === 'bm' ? Object.assign({}, meOf(id), { bookAll: true }) : meOf(id));
    ok(!r.refused && r.data && r.data.levels && r.data.levels.plan.n === 1, nm + '：拿到本账漏斗，提计划 1 单（实：' + String(r.text).slice(0, 30) + '）');
    const mk = mark(r);
    ok(mk.length === 1 && mk[0] === ow, nm + '：线索单号只有本账（别家数＝0；实记号 ' + JSON.stringify(mk) + '）');
  }
  { const r = await ask(X, meOf('bt')); ok(r.refused === true, '天津分公司领导：仍拒（口径要整周整月吸附）'); }
  { const r = await ask(X, meOf('kh')); ok(r.refused === true, '本部库管：仍拒'); }
  console.log('\n══ ② 反证 ══');
  seed();
  const X1 = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/funnel.js': { replace: [{ from: 'const bookBoss = !!me && me.role === \'boss\' && !!data.ledgerUnit(me);', to: 'const bookBoss = false;' }] } }));
  { const r = await ask(X1, meOf('bh')); ok(r.refused === true, '闸还原 → 本部领导被拒（反证变红）'); }
  seed();
  const X2 = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/data.js': { replace: [{ from: "String((p && p.stockOwner) || '') === lu &&", to: "!(p && p.stockOwner) &&" }] } }));
  { const r = await ask(X2, meOf('bh')), mk = mark(r); ok(!(mk.length === 1 && mk[0] === H), '撤掉按账取计划 → 本部领导拿到自营漏斗数（反证变红，实 ' + JSON.stringify(mk) + '）'); }
  console.log(fails() ? '✗ d8096 红 ' + fails() : '✅ d8096 全过');
  process.exit(fails() ? 1 : 0);
})().catch(e => { console.log('✗ 异常 ' + e.stack); process.exit(1); });
