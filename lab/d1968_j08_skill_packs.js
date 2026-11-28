// d1968 · 2026-10-16 J08 技能包（周报、对账、提计划草稿）：用到才加载规则；影响单据的只认按钮
//   1 没点名技能：规则一个字不加（系统提示不变）
//   2 公司领导点名周报：只加载周报那份，不带对账、提计划草稿
//   3 岗位不对不加载（业务经理点周报）
//   4 对账会影响单据：聊天里点名（没带 byButton）不加载；byButton 只认严格 true（字符串 'true' 不算）；按钮发来才加载
//   5 提计划草稿不影响单据：业务经理点名即加载；领导不是这份的用户，不加载
//   6 乱填：未知名、constructor、__proto__ 都不加载；模型工具参数里没有 skill 这个口子
//   7 没点名时规则函数一次都没被调用（真·用到才加载）
// 撤修反证：去掉岗位闸、去掉按钮闸、没点名也加载，套件必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const mk = (rep) => K.mkAi([{ from: 'llm.chatTools({ system: agentSys(me, ctx, q0),',
  to: '(async o => { global.__SK = o.skill; await o.runTool("getDaily", {}); return { text: "好。", usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }, { from: 'chatCap({ system: agentSys(me, ctx, q0),',
  to: '(async o => { global.__SK = o.skill; await o.runTool("getDaily", {}); return { text: "好。", usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }].concat(rep || []));
async function ask(ai, who, extra) {
  K.seed(); K.as(who._openid); global.__SK = undefined;
  await ai.main(Object.assign({ action: 'assistant', question: 'FAKE_做一下' }, extra || {}));
  return String(global.__SK === undefined ? '' : global.__SK);
}
async function suite(tag, rep) {
  const ai = mk(rep);
  const sk = require('../cloudfunctions/ai/skills.js'); let calls = 0;
  Object.keys(sk.PACKS).forEach(k => { const f = sk.PACKS[k].rules; if (!f._w) { sk.PACKS[k].rules = () => { calls++; return f(); }; sk.PACKS[k].rules._w = true; } });
  calls = 0;
  const t1 = await ask(ai, U.b);
  ok('1', t1 === '', tag + '1 没点名：不加任何规则（「' + t1.slice(0, 12) + '」）');
  ok('7', calls === 0, tag + '7 没点名时规则函数调用 ' + calls + ' 次');
  const t2 = await ask(ai, U.b, { skill: 'weekly' });
  ok('2', /周报研判的做法/.test(t2) && !/对账的做法/.test(t2) && !/提计划草稿的做法/.test(t2), tag + '2 只加载周报那份');
  const t3 = await ask(ai, U.s, { skill: 'weekly' });
  ok('3', t3 === '', tag + '3 业务经理点周报：不加载');
  const a = await ask(ai, U.b, { skill: 'reconcile' }), b = await ask(ai, U.b, { skill: 'reconcile', byButton: 'true' }), c = await ask(ai, U.b, { skill: 'reconcile', byButton: true });
  ok('4', a === '' && b === '' && /对账的做法/.test(c), tag + '4 对账：聊天点名不行、字符串 true 不行、按钮才行');
  const d = await ask(ai, U.s, { skill: 'planDraft' }), g = await ask(ai, U.b, { skill: 'planDraft' });
  ok('5', /提计划草稿的做法/.test(d) && g === '', tag + '5 提计划草稿：业务经理点名即加载（不影响单据，不要按钮）、领导不加载');
  const x1 = await ask(ai, U.b, { skill: 'nope' }), x2 = await ask(ai, U.b, { skill: 'constructor' }), x3 = await ask(ai, U.b, { skill: '__proto__' });
  const tools = require('../cloudfunctions/ai/assistant.js').TOOLS;
  ok('6', x1 === '' && x2 === '' && x3 === '' && !Object.keys(tools).some(k => JSON.stringify(tools[k].parameters || {}).indexOf('"skill"') >= 0), tag + '6 乱填不加载，工具参数没有 skill');
}
(async () => {
  console.log('\n【d1968】J08 技能包');
  await suite('');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, rep, src, dst) => {
    const sk = require('../cloudfunctions/ai/skills.js'), fs = require('fs'), f = require('path').join(__dirname, '../cloudfunctions/ai/skills.js'), orig = fs.readFileSync(f, 'utf8');
    if (rep === 'file') { fs.writeFileSync(f, orig.replace(src, dst)); delete require.cache[require.resolve(f)]; }
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await suite('', rep === 'file' ? null : rep); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    if (rep === 'file') { fs.writeFileSync(f, orig); delete require.cache[require.resolve(f)]; }
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  await rev('去掉岗位闸', 'file', "p.roles.indexOf(me.role) < 0", 'false');
  await rev('去掉按钮闸', 'file', "p.affectsDocs && !(e && e.byButton === true)", 'false');
  await rev('没点名也加载', 'file', "if (!id) return { skip: 'none' };", "if (!id) return { id: 'weekly', text: PACKS.weekly.rules() };");
  K.done('d1968');
})();
