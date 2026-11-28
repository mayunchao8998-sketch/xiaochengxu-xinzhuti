// d1901 · 2026-10-16 E01 隔离：AI 导出不比直接导宽
//   1 业务经理只列得出、只导得了自己名下的单（o1 属 s；o2 属 t）：选单卡里没有别人的单；硬传别人的 orderId，export 拒
//   2 分公司领导 u（贸易分公司）选单卡只有 o4，导 o1 被拒
//   3 客户（guest）、闻喜库（wenxi）经工具与 exportDo 都拿不到文件，且 export 没被调
//   4 库管选单卡看得到全部出库单（同 export 库管口径）
// 撤修反证：选单卡改用全量 orders、export 删掉归属闸，套件必须变红
const K = require('./d1900_common');
const { U, ok, calls } = K;
// 问1123-27：电商分公司已删，换成贸易分公司；贸易分公司领导看自营账，故把 o1～o3 记到总部账（物资贸易总部），隔离强度不降
const toHq = () => { ['o1', 'o2', 'o3'].forEach(id => { K.S.orders.find(o => o._id === id).orgUnit = '物资贸易总部'; K.S.orders.find(o => o._id === id).stockOwner = '物资贸易总部'; }); };
async function suite(tag, mk) {
  const mkEnv = async me => mk.ai._t.envLazy(me);
  const pick = async (who, kind, extra, tweak) => {
    K.seed(); if (tweak) tweak(); K.as(U[who]._openid);
    const me = Object.assign({}, U[who]);
    return mk.X.answer(me, Object.assign({ kind }, extra || {}), K.today, await mkEnv(me));
  };
  // 1
  const r1 = await pick('s', 'salebill');
  const ids1 = ((r1.pick || {}).items || []).map(x => x.id).sort();
  ok('1', ids1.join() === 'o1,o3', tag + '1 业务甲的选单卡只有自己的 o1、o3（实得 ' + ids1.join() + '）');
  K.seed(); K.as(U.s._openid);
  const hard = await mk.ai.main({ action: 'exportDo', kind: 'salebill', orderIds: ['o2'] });
  ok('1b', hard.ok && hard.data.files.length === 0 && hard.data.fails.length === 1, tag + '1b 业务甲硬传别人的 o2：没导出（' + (hard.data && hard.data.fails[0] && hard.data.fails[0].msg) + '）');
  const own = await mk.ai.main({ action: 'exportDo', kind: 'salebill', orderIds: ['o1'] });
  ok('1c', own.ok && own.data.files.length === 1, tag + '1c 业务甲导自己的 o1：成');
  // 2
  const r2 = await pick('u', 'salebill', null, toHq);
  const ids2 = ((r2.pick || {}).items || []).map(x => x.id).sort();
  ok('2', ids2.join() === 'o4', tag + '2 贸易分公司领导的选单卡只有 o4（实得 ' + ids2.join() + '）');
  K.seed(); toHq(); K.as(U.u._openid);
  const h2 = await mk.ai.main({ action: 'exportDo', kind: 'salebill', orderIds: ['o1'] });
  ok('2b', h2.ok && h2.data.files.length === 0, tag + '2b 贸易分公司领导硬传总部的 o1：没导出（' + (h2.data && h2.data.fails[0] && h2.data.fails[0].msg) + '）');
  // 3
  let leak = 0;
  for (const who of ['g', 'w']) {
    K.seed(); K.as(U[who]._openid);
    const a = await mk.ai.main({ action: 'exportDo', kind: 'flow' });
    const b = await mk.ai.main({ action: 'exportDo', kind: 'salebill', orderIds: ['o1'] });
    if ((a.ok && a.data && a.data.files && a.data.files.length) || (b.ok && b.data && b.data.files && b.data.files.length)) leak++;
    if (calls.length) leak++;
  }
  ok('3', leak === 0, tag + '3 客户、闻喜库拿不到文件、export 没被调（漏 ' + leak + '）');
  // 4
  const r4 = await pick('k', 'outbill');
  const ids4 = ((r4.pick || {}).items || []).map(x => x.id).sort();
  ok('4', ids4.join() === 'o1,o2,o3,o4', tag + '4 库管的出库单选单卡看到全部 4 张（实得 ' + ids4.join() + '）');
}
(async () => {
  console.log('\n【d1901】E01 隔离');
  K.setExport();
  await suite('', { ai: K.mkAi(), X: K.mkX() });
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  await rev('选单卡改用全量订单', async () => { K.setExport(); await suite('', { ai: K.mkAi(), X: K.mkX([{ from: "await (env.ownOrders ? env.ownOrders() : env.orders())", to: "await env.orders()" }]) }); });
  await rev('export 删掉归属闸', async () => { K.setExport([{ from: "if (!mineOwn) return { ok: false, msg: '无权限或不存在' };", to: "" }]); await suite('', { ai: K.mkAi(), X: K.mkX() }); });
  await rev('exportDo 放进客户、闻喜库', async () => { K.setExport(); await suite('', { ai: K.mkAi([{ from: "  exportDo:     INTERNAL,", to: "  exportDo:     INTERNAL.concat(['guest', 'wenxi'])," }]), X: K.mkX() }); });
  K.setExport();
  K.done('d1901');
})();
