// d2013 · 2026-10-16 审查补口 D：J04 候选名单＝该意图给这个岗位看的行
//   1 业务经理只在自己名下找（乙问姓张：只拿到自己的 1 个）；2 分公司领导只在本单位（inUnit）；
//   3 库管问出库：出库明细本来带客户名，候选从全部出库单找；库管问别的带客户意图：不给候选；4 物采：不给候选
// 撤修反证：恢复成「非业务/领导一律用全部单据」
const K = require('./d1950_common');
const { U, ok } = K;
const Q = '张二三';
async function suite(tag, rep) {
  const asst = rep.asst || K.mkAsst();
  K.seed();
  const env = me => K.mkAi()._t.envLazy(me);
  const run = async (u, intent) => { K.as(U[u]._openid); const me = Object.assign({}, U[u]); return asst.answer(me, intent, { party: Q, start: K.sh(-30), end: K.today }, K.today, env(me)); };
  const t = await run('t', 'outbound');
  ok('1', (t.cands || []).join() === 'FAKE_张三', tag + '1 业务乙只在自己名下找：' + (t.cands || []).join('、'));
  const e = await run('e', 'outbound');
  ok('2', !(e.cands || []).some(n => /FAKE_张/.test(n)), tag + '2 电商分公司业务看不到别单位的客户名：' + (e.cands || []).join('、'));
  const k = await run('k', 'outbound');
  ok('3a', (k.cands || []).slice().sort().join() === 'FAKE_张三,FAKE_张二,FAKE_张尔', tag + '3a 库管问出库（明细带客户名）：' + (k.cands || []).join('、'));
  const k2 = await run('k', 'customer');
  ok('3b', !k2.cands, tag + '3b 库管问客户档案（他看不到客户名）：不给候选');
  const p = await run('p', 'outbound');
  ok('4', !p.cands, tag + '4 物采：不给候选');
}
(async () => {
  console.log('\n【d2013】J04 候选名单范围');
  await suite('', {});
  console.log('\n── 撤修反证（应当出现 ❌）──');
  await K.rev('库管、物采也用全部单据（改前口径）', async () => { await suite('', { asst: K.mkAsst([{ from: "&& (me.role === 'sales' || me.role === 'boss' || me.role === 'admin' || (me.role === 'keeper' && intent === 'outbound'))) {", to: ') {' }, { from: "me.role === 'keeper' ? await env.orders() : await ownOrdersOf(env, me)", to: "(me.role === 'sales' || me.role === 'boss') ? await ownOrdersOf(env, me) : await env.orders()" }]) }); });
  K.done('d2013');
})();
