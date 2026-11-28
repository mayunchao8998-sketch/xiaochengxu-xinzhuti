// 演练 d5612（问452 第7条）：AI 取数环境 envLazy 在源头按本单位账收窄
//   两单位（集采、本部）的人：orders／ordersAll／ownOrders／ledgerOrders 四种视图只有本单位寄存单（judgex 补研判、nameenv 认名、qMine 等直接拿 envLazy 的都走这里）
//   点名问（_lv）的人：只有被点名那家（问454 起运维除外：运维点名问也不在源头收窄，三家全看）；自营岗位不受影响（照旧见自营账）
// 反证：envLazy 出口换回直接返回原环境，本部、集采的人必须见到别家单
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { H, J, reset, meOf, books, fresh, ok, as } = F;
const FIX_NEW = "return data.ledgerUnit(me) && me.role !== 'admin' ? asst.ledgerEnv(me, E) : E;";   // 问454：运维点名问也不在源头收窄
const VIEWS = ['orders', 'ordersAll', 'ownOrders', 'ledgerOrders'];
async function seenOf(ai, me) {
  as(me._openid);
  const env = ai._t.envLazy(me), out = {};
  for (const v of VIEWS) out[v] = books(await env[v]());
  return out;
}
(async () => {
  reset();
  console.log('══ ① 修后：两单位各岗位四种视图只见本单位 ══');
  const ai = fresh('cloudfunctions/ai/index.js');
  const plan = { sh: '本部', ph: '本部', kh: '本部', bh: '本部', sj: '集采', pj: '集采', kj: '集采', bj: '集采' };
  for (const id of Object.keys(plan)) {
    const s = await seenOf(ai, meOf(id));
    VIEWS.forEach(v => ok(s[v].every(b => b === plan[id]), id + ' ' + v + ' 见到 [' + s[v].join('、') + ']'));
  }
  const sbh = await seenOf(ai, meOf('kh'));
  ok(sbh.ordersAll.indexOf('本部') >= 0, '本部库管 ordersAll 仍有本部自己的单（不是一律清空）');
  const lv = await seenOf(ai, Object.assign({}, meOf('a'), { _lv: J }));
  // 问454 改判据（原判据：运维点名集采四种视图只见集采）：运维点名问不在源头收窄——orders／ordersAll／ownOrders 与不点名时一字不差，ordersAll 三家都在；
  //   ledgerOrders 是「点名那本账」视图（问200，按 _lv 取被点名单位的寄存账），点名集采就只出集采，判据照旧
  const lv0 = await seenOf(ai, meOf('a'));
  VIEWS.filter(v => v !== 'ledgerOrders').forEach(v => ok(lv[v].join() === lv0[v].join(), '运维点名集采（_lv）' + v + ' 与不点名一样 [' + lv[v].join('、') + ']'));
  ok(lv.ledgerOrders.length > 0 && lv.ledgerOrders.every(b => b === '集采'), '运维点名集采（_lv）ledgerOrders 是集采那本账 [' + lv.ledgerOrders.join('、') + ']');
  ok(['自营', '集采', '本部'].every(b => lv.ordersAll.indexOf(b) >= 0), '运维点名集采（_lv）ordersAll 三家都在：' + lv.ordersAll.join('、'));
  const pb = await seenOf(ai, meOf('pb'));
  ok(pb.orders.indexOf('自营') >= 0, '自营物采 orders 照旧有自营单');

  console.log('\n══ ② 反证：envLazy 出口换回直接返回原环境 ══');
  reset();
  const ai0 = fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/index.js': { replace: [{ from: FIX_NEW, to: 'return E;' }] } });
  const kh0 = await seenOf(ai0, meOf('kh')), sj0 = await seenOf(ai0, meOf('sj'));
  ok(kh0.ordersAll.some(b => b !== '本部'), '撤掉修复后本部库管 ordersAll 见到 [' + kh0.ordersAll.join('、') + ']');
  ok(sj0.orders.some(b => b !== '集采'), '撤掉修复后集采业务经理 orders 见到 [' + sj0.orders.join('、') + ']');

  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d5612 有 ' + bad + ' 处不对') : '✅ d5612 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5612 异常'); process.exit(1); });
