// d1902 · 2026-10-16 E01 到货通知单先确认再导
//   1 工具路径（说「导到货表」）：只回确认卡（车数、合计吨），export 没被调，入库单没被打已导戳
//   2 exportDo 不带 confirmed：拒，export 没被调，没打戳
//   3 exportDo 带 confirmed：导出成功，入库单打戳
//   4 库管能到确认卡、业务经理到确认卡后点确认仍被 export 拒（岗位判定仍在 export）
// 撤修反证：去掉 exportDo 的确认检查；工具路径改成直接导
const K = require('./d1900_common');
const { U, ok, calls, S } = K;
const stamped = () => S.orders.filter(o => o.arrivalExported === true).length;
async function suite(tag, mk) {
  const range = { start: K.sh(-10), end: K.today };
  K.seed(); K.as(U.k._openid);
  const me = Object.assign({}, U.k), env = mk.ai._t.envLazy(me);
  const r1 = await mk.X.answer(me, Object.assign({ kind: 'arrival' }, range), K.today, env);
  ok('1', r1.confirm && r1.confirm.cars === 2 && Number(r1.confirm.tons) === 21 && !r1.file && calls.length === 0 && stamped() === 0, tag + '1 工具路径只回确认卡（' + (r1.confirm && r1.confirm.cars) + ' 车 ' + (r1.confirm && r1.confirm.tons) + ' 吨），export 调 ' + calls.length + ' 次，戳 ' + stamped());
  K.seed(); K.as(U.k._openid);
  const r2 = await mk.ai.main(Object.assign({ action: 'exportDo', kind: 'arrival' }, range));
  ok('2', r2.ok === false && calls.length === 0 && stamped() === 0, tag + '2 不带 confirmed 被拒：' + (r2.msg || ''));
  const r3 = await mk.ai.main(Object.assign({ action: 'exportDo', kind: 'arrival', confirmed: true }, range));
  ok('3', r3.ok && r3.data.files.length === 1 && calls.length === 1 && stamped() === 2, tag + '3 带 confirmed 导出成功，打戳 ' + stamped() + ' 张');
  K.seed(); K.as(U.s._openid);
  const r4 = await mk.ai.main(Object.assign({ action: 'exportDo', kind: 'arrival', confirmed: true }, range));
  ok('4', r4.ok && r4.data.files.length === 0 && r4.data.fails[0].msg === '该单据由物采或库管导出' && stamped() === 0, tag + '4 业务经理确认后仍被 export 拒：' + (r4.data && r4.data.fails[0] && r4.data.fails[0].msg));
}
(async () => {
  console.log('\n【d1902】E01 到货表确认');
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
  await rev('exportDo 不查确认', async () => { K.setExport(); await suite('', { ai: K.mkAi([{ from: "if (c.confirm && e.confirmed !== true) return fail('到货通知单导出前要先确认');", to: "" }]), X: K.mkX() }); });
  await rev('工具路径直接导', async () => { K.setExport(); await suite('', { ai: K.mkAi(), X: K.mkX([{ from: "if (c.confirm) {", to: "if (false) {" }]) }); });
  K.setExport();
  K.done('d1902');
})();
