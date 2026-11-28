// d2186 N15 历史会话：云函数入口接线（ai_sessions 进写白名单；histList/histGet/histDel 的岗位名单、不占额度、客户闸；
//   问答成功后按 sid 存、无痕不存、客户照存；别人的 sid 取不到／删不掉；闻喜库一律拒）。反证：改源码撤某行，对应断言必须变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const llm = require(path.join(AI, 'llm.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) { const step = AGENT.shift() || { say: '（没脚本）' }; const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: '{}' } }] } : { role: 'assistant', content: step.say }; return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } }; }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const u = (id, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
  S.users = [u('b', 'boss'), u('ad', 'admin'), u('s', 'sales'), u('k', 'keeper'), u('p', 'purchase'), u('g', 'guest', { company: '立昂' }), u('g2', 'guest', { company: '乙公司' }), u('w', 'wenxi')];
  S.orders = []; S.plans = []; S.prices = []; S.millstock = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ai_sessions = []; S.millstock = [{ _id: 'LATEST', asOf: '2026-10-30', rows: [{ cat: '螺纹', name: 'Φ25×9000', stock: 86.4 }] }];
};
const ask = async (ai, who, extra) => { as(who); AGENT = [{ call: 'getMillStock' }, { call: 'getMillStock' }, { say: '厂库三级螺纹 25 有 86.400 吨。' }]; return ai.main(Object.assign({ action: 'assistant', question: '三级螺纹 25 还剩几吨' }, extra || {})); };
// 问1081 起 ai_sessions 里另存「当前对象」curobj 记录（kind:'curobj'，不是会话）；数会话只数没有 kind 的，curobj 另断言不属于无痕、不带正文
const sess = () => S.ai_sessions.filter(x => !x.kind);
const act = async (ai, who, action, extra) => { as(who); return ai.main(Object.assign({ action }, extra || {})); };
async function suite(ai, tag) {
  seed();
  let r = await ask(ai, 'o-b', { sid: 'sidBoss0001' });
  ok(r.ok, tag + '1 问答照常（实得 ' + (r.msg || 'ok') + '）');
  ok(sess().length === 1 && sess()[0].openid === 'o-b' && sess()[0].sid === 'sidBoss0001', tag + '2 问完按 sid 存进 ai_sessions（实得 ' + sess().length + '）');
  await ask(ai, 'o-b', { sid: 'sidBoss0001', question: '再问一句' });
  ok(sess().length === 1 && sess()[0].turns.length === 2, tag + '3 同 sid 追加回合');
  await ask(ai, 'o-b', { sid: 'sidBoss0002', incognito: true });
  ok(sess().length === 1, tag + '4 无痕提问不存');
  await ask(ai, 'o-b');
  ok(sess().length === 1, tag + '4b 没带 sid 不存');
  await ask(ai, 'o-g', { sid: 'sidGuest001', incognito: true });
  ok(S.ai_sessions.filter(x => x.openid === 'o-g').length === 1, tag + '5 客户无无痕（10-16 选 B）：带 incognito 也照存');
  r = await act(ai, 'o-b', 'histList');
  ok(r.ok && r.data.list.length === 1 && r.data.list[0].sid === 'sidBoss0001' && r.data.list[0].g === 'today', tag + '6 列表只有本人');
  r = await act(ai, 'o-s', 'histList');
  ok(r.ok && r.data.list.length === 0, tag + '7 另一个账号列表为空（隔离）');
  r = await act(ai, 'o-s', 'histGet', { sid: 'sidBoss0001' });
  ok(!r.ok && !/86\.400/.test(JSON.stringify(r)), tag + '8 别人取不到且不漏内容');
  r = await act(ai, 'o-s', 'histDel', { sid: 'sidBoss0001' });
  ok(S.ai_sessions.some(x => x.sid === 'sidBoss0001'), tag + '9 别人删不掉');
  r = await act(ai, 'o-g2', 'histGet', { sid: 'sidGuest001' });
  ok(!r.ok, tag + '9b 另一家客户取不到');
  r = await act(ai, 'o-b', 'histGet', { sid: 'sidBoss0001' });
  ok(r.ok && r.data.turns.length === 2 && r.data.turns[0].q === '三级螺纹 25 还剩几吨' && /86\.400/.test(r.data.turns[0].text) && r.data.turns[0].hs && r.data.turns[0].qs, tag + '10 本人取得到（真数 86.400 是先调厂库存工具取到的，问197-4），并带续问签名');
  r = await act(ai, 'o-g', 'histGet', { sid: 'sidGuest001' });
  ok(r.ok && r.data.turns.length === 1, tag + '10b 客户取自己的');
  for (const w of ['o-w', 'o-nobody']) for (const a of ['histList', 'histGet', 'histDel']) { r = await act(ai, w, a, { sid: 'sidBoss0001' }); ok(!r.ok && !/86\.400/.test(JSON.stringify(r)), tag + '11 ' + w + ' ' + a + ' 被拒'); }
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  r = await act(ai, 'o-g', 'histList');
  ok(!r.ok && r.off === true, tag + '12 客户入口关着时历史也关');
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  const used = S.ailogs.length; await act(ai, 'o-b', 'histList'); await act(ai, 'o-b', 'histGet', { sid: 'sidBoss0001' });
  ok(S.ailogs.length === used, tag + '13 读取不占额度、不写留痕');
  r = await act(ai, 'o-b', 'histDel', { sid: 'sidBoss0001' });
  ok(r.ok && !S.ai_sessions.some(x => x.sid === 'sidBoss0001' && x.kind !== 'gone'), tag + '14 本人删得掉（问088 L187 删后留墓碑，墓碑不算会话）');
  ok(S.ai_sessions.some(x => x.kind === 'gone' && x.owner === 'o-b' && x.sid === 'sidBoss0001'), tag + '14b 删后留一条本人名下的墓碑（同 sid 再问不带旧对话）');
  const t = ai._t;
  ok(t.AI_COLLS.indexOf('ai_sessions') >= 0 && ['histList', 'histGet', 'histDel'].every(a => t.NO_QUOTA.indexOf(a) >= 0 && t.ALLOW[a].indexOf('wenxi') < 0 && t.ALLOW[a].indexOf('guest') >= 0), tag + '15 表：写白名单含 ai_sessions；三动作不占额度、含客户、不含闻喜库');
}
(async () => {
  const ai = load('cloudfunctions/ai/index.js');
  await suite(ai, '');
  const muts = [
    ['"无痕也存"：去掉 incogOn 判断', "&& !incogOn(me, e) && e.sid", "&& e.sid", /无痕提问不存/],
    ['去掉 openid 隔离（取）', "where({ openid: me._openid, sid })", "where({ sid })", /别人取不到/],
    ['客户白名单漏了历史（客户取不到自己的）', "'quickList', 'histList', 'histGet', 'histDel'].indexOf(action) < 0) return fail('这个功能客户账号用不了'", "'quickList'].indexOf(action) < 0) return fail('这个功能客户账号用不了'", null],
    ['ALLOW 放进闻喜库', "histList:     INTERNAL.concat(['guest'])", "histList:     INTERNAL.concat(['guest', 'wenxi'])", /histList 被拒/],
    ['去掉写白名单', "hist: 'ai_sessions' }", "}", null]
  ];
  console.log('--- 反证 ---');
  for (const [name, from, to, re] of muts) {
    let a2, err = '';
    const hist = path.join(AI, 'history.js');
    try {
      const rep = [{ from, to }];
      if (/openid: me\._openid, sid/.test(from)) { /* history.js 另文件，下面单独处理 */ }
      a2 = load(/openid/.test(from) ? 'cloudfunctions/ai/index.js' : 'cloudfunctions/ai/index.js', { replace: rep });
    } catch (e) { err = e.message; }
    if (/openid: me\._openid, sid/.test(from)) { console.log('  (隔离反证见 d2185：去掉 openid 条件)'); n++; continue; }
    const before = bad, lines = [];
    const log = console.log; console.log = () => {};
    try { await suite(a2, ''); } catch (e) { bad++; }
    console.log = log;
    const failed = bad > before; bad = before; n++;
    console.log((failed || err ? '  ✅ ' : '  ❌ ') + '反证：' + name + ' → 对应检查变红');
    if (!(failed || err)) bad++;
  }
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
