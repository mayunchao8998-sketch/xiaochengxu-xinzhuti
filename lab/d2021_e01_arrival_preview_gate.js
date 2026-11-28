// d2021 · 2026-10-16 到货通知单确认卡先判权再取数：业务经理、分公司领导拿不到全公司到货车数、吨数
//   1 业务经理（sales）：回「该单据由物采或库管导出」，无 confirm 卡、env.orders 没被调
//   2 分公司领导（有单位范围的 boss）：回「无权限或不存在」，同上
//   3 库管、公司领导、运维、物采：照旧回确认卡（2 车 21 吨）
// 撤修反证：去掉前置判权
const K = require('./d1900_common');
const { U, ok } = K;
// 2026-11-17 问1126-02：共用 U.u 自问1123-27 起是贸易分公司领导（orgunits.FULL_UNITS＝公司领导口径，到货确认卡本就该给）；
// 「有单位范围的 boss」改用集采分公司领导（非 FULL_UNITS）本地构造，判据不动；贸易领导另加 3t 照旧回确认卡（只更严）
const UJ = Object.assign({}, U.u, { _id: 'uj', _openid: 'o-uj', name: '集采领导', orgUnit: '集采分公司' });
const PEER = { s: U.s, u: UJ };
async function suite(tag, rep) {
  const X = K.mkX(rep), ai = K.mkAi();
  const range = { start: K.sh(-10), end: K.today };
  for (const [k, msg] of [['s', '该单据由物采或库管导出。'], ['u', '无权限或不存在。']]) {
    K.seed(); K.as(PEER[k]._openid);
    const me = Object.assign({}, PEER[k]), env = ai._t.envLazy(me);
    let n = 0; const o0 = env.orders; env.orders = async (...a) => { n++; return o0.apply(env, a); };
    const r = await X.answer(me, Object.assign({ kind: 'arrival' }, range), K.today, env);
    ok('1' + k, !r.confirm && r.text === msg && n === 0 && !JSON.stringify(r).match(/21|cars|tons/), tag + k + ' 被拦：' + r.text + '，取数 ' + n + ' 次，confirm=' + JSON.stringify(r.confirm || null));
  }
  for (const k of ['k', 'b', 'a', 'p', 'u']) {
    if (!U[k]) continue;
    K.seed(); K.as(U[k]._openid);
    const me = Object.assign({}, U[k]), env = ai._t.envLazy(me);
    const r = await X.answer(me, Object.assign({ kind: 'arrival' }, range), K.today, env);
    ok(k === 'u' ? '3t' : '3' + k, r.confirm && r.confirm.cars === 2 && Number(r.confirm.tons) === 21, tag + k + '(' + me.role + (k === 'u' ? '·' + me.orgUnit : '') + ') 照旧回确认卡：' + (r.confirm ? r.confirm.cars + ' 车 ' + r.confirm.tons + ' 吨' : r.text));
  }
}
(async () => {
  console.log('\n【d2021】到货确认卡先判权');
  K.setExport();
  await suite('', undefined);
  console.log('\n── 撤修反证（应当出现 ❌）──');
  const b0 = K.badN(), log = console.log, lines = [];
  console.log = x => lines.push(x);
  try { await suite('', [{ from: 'const deny = arrivalDenied(me);', to: "const deny = '';" }]); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
  console.log = log;
  const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
  ok('r', red.length > 0, '反证 去掉前置判权：红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 70) + '…）');
  K.done('d2021');
})();
