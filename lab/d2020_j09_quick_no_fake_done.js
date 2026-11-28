// d2020 · 2026-10-16 J09 假完成：只有周报研判（quick week/month）才记完成，库存等其他快捷问题不碰 aijobs
//   1 公司领导点 quick:'stock'：aijobs 无写入（空表仍为空）
//   2 已有 running 断点（done=2）：点 quick:'stock' 后该条原样不变（state/done/updatedAt）
//   3 quick:'week' 照旧记完成（state=done、done=5）；quick:'month' 同
// 撤修反证：恢复成无条件 cp(4)+finish，1、2 必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const OLD = { from: "if (intent === 'bizSummary') {", to: 'if (true) {' };
async function suite(tag, rep) {
  const ai = K.mkAi(rep);
  K.seed(); K.S.aijobs = []; K.as(U.b._openid);
  const r1 = await ai.main({ action: 'assistant', quick: 'stock' });
  ok('1', r1.ok && K.S.aijobs.length === 0, tag + '1 点库存：aijobs 条数=' + K.S.aijobs.length);
  const row0 = { _id: U.b._openid + '_weekly', ownerOpenid: U.b._openid, kind: 'weekly', title: '周报研判', steps: 5, done: 2, state: 'running', ask: null, createdAt: 111, updatedAt: Date.now() - 1000 };
  K.S.aijobs = [JSON.parse(JSON.stringify(row0))];
  await ai.main({ action: 'assistant', quick: 'stock' });
  ok('2', K.S.aijobs.length === 1 && JSON.stringify(K.S.aijobs[0]) === JSON.stringify(row0), tag + '2 已有未做完断点不被改：' + JSON.stringify(K.S.aijobs[0]));
  for (const q of ['week', 'month']) {
    K.S.aijobs = []; await ai.main({ action: 'assistant', quick: q });
    const r = K.S.aijobs[0];
    ok('3' + q, r && r.state === 'done' && r.done === 5, tag + '3 ' + q + ' 记完成：' + (r && r.state + '/' + r.done));
  }
}
(async () => {
  console.log('\n【d2020】J09 快捷问题不假完成');
  await suite('', undefined);
  console.log('\n── 撤修反证（应当出现 ❌）──');
  const b0 = K.badN(), log = console.log, lines = [];
  console.log = x => lines.push(x);
  try { await suite('', [OLD]); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
  console.log = log;
  const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
  ok('r', red.length > 0, '反证 还原无条件完成：红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  K.done('d2020');
})();
