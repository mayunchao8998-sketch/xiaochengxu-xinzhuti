// d1966 · 2026-10-16 J09 长任务断点（周报研判）
//   1 公司领导问本周经营（快捷 week）：aijobs 有一条，五步走完 state=done、done=5
//   2 中途断掉（成文前抛错）：state=running、done=3；aiJobGet 回「第 4 步」，步骤条前三步 done、第四 doing
//   3 隔离：另一位公司领导、业务经理读不到这条（业务经理被岗位拦）
//   4 接着做（resumeJob=true）：沿用同一条（createdAt 不变），走完 state=done
//   5 重新开始（aiJobRestart）：断点作废，aiJobGet 回 null
//   6 无痕提问不留断点
//   8 做完的周报研判进任务中心（只本人那条；没做完的、别人的都不在）
//   7 超过三天的断点不再提示
// 撤修反证：不记检查点、不认 resume、不按本人隔离，套件必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const CUT = { from: 'await job.cp(4); await job.finish();   // 成文、交付', to: "throw new Error('cut');" };
const row = () => K.S.aijobs.filter(r => r.ownerOpenid === U.b._openid)[0];
async function suite(tag, rep) {
  const ai = K.mkAi(rep), cut = K.mkAi([CUT].concat(rep || []));
  K.seed(); K.S.aijobs = []; K.as(U.b._openid);
  const r1 = await ai.main({ action: 'assistant', quick: 'week' });
  ok('1', r1.ok && row() && row().state === 'done' && row().done === 5, tag + '1 走完：state=' + (row() && row().state) + ' done=' + (row() && row().done));
  K.seed(); K.S.aijobs = []; K.as(U.b._openid);
  try { await cut.main({ action: 'assistant', quick: 'week' }); } catch (e) { /* 断了 */ }
  const g = await ai.main({ action: 'aiJobGet' }), j = g.data && g.data.job;
  ok('2a', row() && row().state === 'running' && row().done === 3, tag + '2a 断在成文前：done=' + (row() && row().done));
  ok('2b', j && j.step === 4 && j.steps.map(x => x.s).join() === 'done,done,done,doing,todo' && j.steps.map(x => x.n).join('') === '取数核对研判成文交付', tag + '2b 回第 ' + (j && j.step) + ' 步：' + (j && j.steps.map(x => x.s).join()));
  K.as(U.u._openid);
  const g3 = await ai.main({ action: 'aiJobGet' });
  K.as(U.s._openid);
  const g3s = await ai.main({ action: 'aiJobGet' });
  ok('3', g3.ok && !g3.data.job && !g3s.ok, tag + '3 另一位领导读不到、业务经理被拦');
  K.as(U.b._openid);
  row().createdAt = 12345; const t0 = 12345;
  const r4 = await ai.main({ action: 'assistant', quick: 'week', resumeJob: true });
  ok('4', r4.ok && row().state === 'done' && row().createdAt === t0 && K.S.aijobs.length === 1, tag + '4 接着做：沿用同一条，走完 state=' + row().state);
  K.S.aijobs = []; try { await cut.main({ action: 'assistant', quick: 'week' }); } catch (e) {}
  await ai.main({ action: 'aiJobRestart' });
  const g5 = await ai.main({ action: 'aiJobGet' });
  ok('5', !g5.data.job, tag + '5 重新开始：断点作废');
  K.S.aijobs = []; K.as(U.b._openid);
  await ai.main({ action: 'assistant', quick: 'week', incognito: true });
  ok('6', K.S.aijobs.length === 0, tag + '6 无痕不留断点');
  K.S.aijobs = []; try { await cut.main({ action: 'assistant', quick: 'week' }); } catch (e) {}
  row().updatedAt = Date.now() - 4 * 86400000;
  const g7 = await ai.main({ action: 'aiJobGet' });
  ok('7', !g7.data.job, tag + '7 四天前的断点不再提示');
  K.seed(); K.S.aijobs = []; K.as(U.b._openid);
  await ai.main({ action: 'assistant', quick: 'week' });
  const rowsOf = async u => { K.as(u._openid); const r = await K.api.main({ action: 'qTaskIndex' }); return JSON.stringify((r.data && r.data.groups) || r).indexOf('"aijobs"') >= 0; };
  const mine = await rowsOf(U.b), other = await rowsOf(U.u);
  K.S.aijobs[0].state = 'running'; const run = await rowsOf(U.b);
  ok('8', mine && !other && !run, tag + '8 做完的进任务中心（本人 ' + mine + '，别人 ' + other + '，没做完 ' + run + '）');
}
(async () => {
  console.log('\n【d1966】J09 长任务断点');
  await suite('');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
const rev = async (name, rep) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await suite('', rep); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  await rev('不记检查点', [{ from: 'env.cp = i => job.cp(i);', to: '' }]);
  await rev('不认接着做', [{ from: "resume: e.resumeJob === true", to: 'resume: false' }]);
  await rev('不按本人读', [{ from: "get(me) })", to: "get(Object.assign({}, me, { _openid: 'o-b', role: 'boss' })) })" }]);
  K.done('d1966');
})();
