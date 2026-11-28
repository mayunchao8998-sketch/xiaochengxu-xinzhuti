// d1952 · 2026-10-16 J03 结果太长只给前 N 行；问217-3 起回答里不再拼「共 X 行，加规格或仓库可看全」（说明性灰字），more 仍随结果下发
//   1 出库明细 25 行（表只给 20 行）：回答末尾是程序写的那句，X 是真实总行数，模型编的话在前面保留
//   2 不超过上限（1 行）不补这句
//   3 我的计划 15 张（表给 10 张）：补「共 15 行」；快捷问题（不经模型）同样补
//   4 销售成交 25 笔（表给 20 行）：补「共 25 行」
//   3c 我的计划 25 张（先前先切 20 行再数，会写成 20）：模型路径、快捷路径、assistant 层都是 25，不低估
//   5 工具层：outbound／sales／myPlans 的结果带 more.total，没超不带
// 撤修反证：程序不补那句；出库不数总行数；快捷路径不补
const K = require('./d1950_common');
const { U, ok, S: S2 } = K;
const tail = t => String(t || '').split('\n').pop();
const NOLINE = t => !/加规格或仓库可看全/.test(String(t || '')) && !/^共 \d+ 行/.test(tail(t));
const F = { from: K.sh(-30), to: K.today };
async function suite(tag, rep) {
  const r1 = await K.ask(K.mkFake([['getOutbound', Object.assign({ party: 'FAKE_多单' }, F)]], rep.ai), 's', '多单客户出库明细');
  const d1 = r1.data || {};
  ok('1', r1.ok && (d1.table || []).length === 20 && NOLINE(d1.text) && d1.text.indexOf(K.LIE) === 0, tag + '1 出库 25 行：表 ' + (d1.table || []).length + ' 行；末句「' + tail(d1.text) + '」');
  const r2 = await K.ask(K.mkFake([['getOutbound', Object.assign({ party: 'FAKE_欠款客户' }, F)]], rep.ai), 's', '欠款客户出库');
  ok('2', r2.ok && (r2.data.table || []).length === 1 && r2.data.text === K.LIE, tag + '2 一行不补：「' + r2.data.text + '」');
  const r3 = await K.ask(K.mkFake([['getMyPlans', {}]], rep.ai), 's', '我的计划');
  ok('3a', r3.ok && (r3.data.table || []).length === 10 && NOLINE(r3.data.text), tag + '3a 我的计划 15 张：表 ' + (r3.data.table || []).length + ' 行；末句「' + tail(r3.data.text) + '」');
  K.seed(); K.as(U.s._openid);
  const rq = await K.mkAi(rep.ai).main({ action: 'assistant', quick: 'myPlans' });
  ok('3b', rq.ok && NOLINE(rq.data.text), tag + '3b 快捷问题不经模型也补：「' + tail(rq.data && rq.data.text) + '」');
  const r4 = await K.ask(K.mkFake([['getSales', Object.assign({ party: 'FAKE_多单' }, F)]], rep.ai), 's', '多单客户销售');
  ok('4', r4.ok && NOLINE(r4.data.text), tag + '4 销售 25 笔：末句「' + tail(r4.data.text) + '」');
  // 3c 25 张计划：总数取截断前的真实条数
  const more25 = () => { K.seed(); for (let i = 0; i < 10; i++) S2.plans.push(Object.assign({}, S2.plans.find(x => x._id === 'p1'), { _id: 'x' + i, schemeCode: 'FA-x' + i })); K.as(U.s._openid); };
  more25();
  const rq25 = await K.mkAi(rep.ai).main({ action: 'assistant', quick: 'myPlans' });
  ok('3c1', rq25.ok && NOLINE(rq25.data.text) && /共 25 张计划/.test(rq25.data.text), tag + '3c1 快捷 25 张：「' + tail(rq25.data && rq25.data.text) + '」');
  more25();
  const mf = K.mkFake([['getMyPlans', {}]], rep.ai); K.as(U.s._openid);
  const rm25 = await mf.main({ action: 'assistant', question: '我的计划' });
  ok('3c2', rm25.ok && NOLINE(rm25.data.text), tag + '3c2 模型路径 25 张：「' + tail(rm25.data && rm25.data.text) + '」');
  more25();
  const as25 = await (rep.asst || K.mkAsst()).answer(Object.assign({}, U.s), 'myPlans', {}, K.today, K.mkAi()._t.envLazy(Object.assign({}, U.s)));
  ok('3c3', as25.more && as25.more.total === 25 && as25.more.shown === 10 && as25.table.length === 10, tag + '3c3 assistant 层 more=' + JSON.stringify(as25.more));
  // 5 工具层
  const me = Object.assign({}, U.s), ai = K.mkAi();
  const T2 = rep.t2 || K.load('cloudfunctions/ai/tools2.js');
  K.seed(); K.as(U.s._openid);
  const o1 = await T2.ANSWER.outbound(me, Object.assign({ party: 'FAKE_多单' }, F), K.today, ai._t.envLazy(me));
  const o2 = await T2.ANSWER.outbound(me, Object.assign({ party: 'FAKE_欠款客户' }, F), K.today, ai._t.envLazy(me));
  ok('5', o1.more && o1.more.total === 25 && o1.more.shown === 20 && !o2.more, tag + '5 工具层 outbound more=' + JSON.stringify(o1.more) + '，一行时 ' + JSON.stringify(o2.more));
}
(async () => {
  console.log('\n【d1952】J03 超长只给前 N 行');
  await suite('', {});
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('程序又拼回那句', async () => { await suite('', { ai: [{ from: '// 问217-3：截断不再拼「共 N 行」句', to: "if (last && last.result.more && last.result.more.total > 0) text = text.replace(/\\s+$/, '') + '\\n共 ' + last.result.more.total + ' 行，加规格或仓库可看全';" }] }); });
  await K.rev('出库不数总行数', async () => { await suite('', { t2: K.load('cloudfunctions/ai/tools2.js', { replace: [{ from: 'more: mo({ length: nRows }, 20)', to: 'more: undefined' }] }) }); });
  await K.rev('快捷路径又拼回', async () => { await suite('', { ai: [{ from: '// 问217-3：不再在回答末尾拼', to: "if (out && out.more && out.more.total > 0 && out.text) out = Object.assign({}, out, { text: out.text + '\\n共 ' + out.more.total + ' 行，加规格或仓库可看全' });\n    // " }] }); });
  // 10-19 修红：「我的计划」的筛选已抽成 minePlans 函数（assistant.js 第 212 行附近），撤修锚点跟到那里：筛完再 slice(0, 20) 就是先切 20 行再数总数
  await K.rev('我的计划先切 20 行再数（改回去）', async () => { await suite('', { asst: K.mkAsst([{ from: '!data.handedAway(me, p)); }', to: '!data.handedAway(me, p)).slice(0, 20); }' }]), ai: [] }); });
  K.done('d1952');
})();
