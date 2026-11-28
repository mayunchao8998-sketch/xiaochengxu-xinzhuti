// d1960 · 2026-10-16 J07 无痕提问（服务端）
//   1 普通提问：ailogs 里有问句（calls[].prompt）、工具参数（toolArgs）——对照组
//   2 无痕提问（e.incognito === true）：照样占一次额度、记 token，但问句／回答／工具参数／意图一律不落库，留痕标 incog:true
//   3 无痕留痕不进运维审计（aiAudit 搜不到问句）
//   4 「上次来是哪天」读留痕时跳过无痕那条（否则无痕提问会留下「来过」的痕迹）
//   5 incognito 只认严格 true：字符串 'true'、1 都按普通提问
// 撤修反证：去掉落库前的清洗、去掉读留痕时的跳过，套件必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const Q = 'FAKE_查一下三级螺纹25的库存';
const mkFake = (rep) => K.mkAi([{ from: 'llm.chatTools({ system: agentSys(me, ctx, q0),',
  to: '(async o => { await o.runTool("getDaily", {}); return { text: "库存正常。", usage: { total_tokens: 7 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }, { from: 'chatCap({ system: agentSys(me, ctx, q0),',
  to: '(async o => { await o.runTool("getDaily", {}); return { text: "库存正常。", usage: { total_tokens: 7 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }].concat(rep || []));
const last = () => K.S.ailogs.filter(l => l.action === 'assistant').pop() || {};
async function suite(tag, rep) {
  const ai = mkFake(rep);
  K.seed(); K.as(U.b._openid);
  const r1 = await ai.main({ action: 'assistant', question: Q });
  const l1 = last();
  ok('1', r1.ok && JSON.stringify(l1.calls || []).indexOf('三级螺纹25') >= 0 && !l1.incog, tag + '1 普通提问：留痕里有问句，不带 incog');
  K.seed(); K.as(U.b._openid);
  const r2 = await ai.main({ action: 'assistant', question: Q, incognito: true });
  const l2 = last(), js = JSON.stringify(l2);
  ok('2a', r2.ok && l2.incog === true && js.indexOf('三级螺纹25') < 0 && js.indexOf('库存正常') < 0, tag + '2a 无痕提问：留痕标 incog，问句和回答都不在里面');
  ok('2b', l2.pending === false && l2.tokens === 7 && l2.ok === true && (l2.toolArgs || []).length === 0 && !l2.intent, tag + '2b 次数和 token 照记（tokens=' + l2.tokens + '），工具参数、意图清空');
  const used = K.S.ailogs.filter(l => l.openid === U.b._openid && !l.refunded).length;
  ok('2c', used === 1, tag + '2c 占了一次当日次数（' + used + '）');
  const au = await ai.main({ action: 'aiAudit', from: K.today, to: K.today });
  ok('3', au.ok && au.data.rows.length === 0, tag + '3 运维审计里搜不到这条无痕提问（行数 ' + (au.data && au.data.rows.length) + '）');
  // 4：造一条更晚的无痕留痕和一条 3 天前的普通留痕，上次来应取 3 天前
  K.seed(); K.as(U.b._openid);
  K.S.ailogs.push({ _id: 'old', openid: U.b._openid, action: 'assistant', at: new Date(Date.now() - 3 * 86400000), day: 'x' });
  K.S.ailogs.push({ _id: 'inc', openid: U.b._openid, action: 'assistant', at: new Date(), day: K.today, incog: true });
  const ql = await ai.main({ action: 'quickList' });
  ok('4', ql.ok && /欢迎回来/.test(String(ql.data.hello || '')), tag + '4 上次来按 3 天前算（出「欢迎回来」），不被无痕留痕刷新：「' + (ql.data && ql.data.hello) + '」');
  K.seed(); K.as(U.b._openid);
  await ai.main({ action: 'assistant', question: Q, incognito: 'true' });
  ok('5', !last().incog && JSON.stringify(last()).indexOf('三级螺纹25') >= 0, tag + '5 incognito 只认严格 true，字符串 "true" 按普通提问');
}
(async () => {
  console.log('\n【d1960】J07 无痕提问');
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
  await rev('不清洗无痕留痕', [{ from: 'isIncog(action, e, me) ? incogRec(rec0) : rec0', to: 'rec0' }]);
  await rev('读留痕不跳过无痕', [{ from: ', incog: db().command.neq(true) }', to: ' }' }]);
  K.done('d1960');
})();
