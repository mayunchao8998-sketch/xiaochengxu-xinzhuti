// d2029 · 2026-10-16 J08 接到现有入口：领导「帮我写段汇报」建议条带 skill:'weekly'，点了才加载周报研判；不加新界面
//   1 服务端欢迎建议：boss/admin 的写汇报条带 skill=weekly，其他岗位的建议都不带 skill
//   2 前端：建议条把 data-skill 透传，tapQuick 带 skill 发出；没 skill 的建议原样只发 question
//   3 端到端：领导带着这条发问，规则里有「周报研判的做法」；业务经理伪造同样请求，不加载
// 撤修反证：去掉服务端 skill 字段、去掉 tapQuick 透传，必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const fs = require('fs'), path = require('path');
const AI = path.join(__dirname, '../cloudfunctions/ai/index.js');
const JS = path.join(__dirname, '../miniprogram/pages/aiask/index.js');
const WX = path.join(__dirname, '../miniprogram/pages/aiask/index.wxml');
function checks(tag, aiSrc, jsSrc, wxSrc) {
  const wr = (aiSrc.match(/const WRITE_REPORT = \{[^\n]*\};/) || [''])[0];
  const others = (aiSrc.match(/const WELCOME_ASK = \{[\s\S]*?\n\};/) || [''])[0].replace(/\[WRITE_REPORT\]/g, '');
  ok('1', /skill: 'weekly'/.test(wr) && !/skill:/.test(others), tag + '1 写汇报条带 skill=weekly，其他建议不带');
  const tq = (jsSrc.match(/tapQuick\(e\) \{[\s\S]*?\n  \},/) || [''])[0];
  ok('2', /data-skill="\{\{item\.skill\}\}"/.test(wxSrc) && /dataset\.skill/.test(tq) && /question: ask, skill/.test(tq) && /: \{ question: ask \}/.test(tq), tag + '2 建议条透传 skill，没 skill 原样');
}
(async () => {
  console.log('\n【d2029】J08 接现有入口');
  const a = fs.readFileSync(AI, 'utf8'), j = fs.readFileSync(JS, 'utf8'), w = fs.readFileSync(WX, 'utf8');
  checks('', a, j, w);
  const ai = K.mkAi([{ from: 'llm.chatTools({ system: agentSys(me, ctx, q0),',
    to: '(async o => { global.__SK = o.skill; await o.runTool("getDaily", {}); return { text: "好。", usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }, { from: 'chatCap({ system: agentSys(me, ctx, q0),',
    to: '(async o => { global.__SK = o.skill; await o.runTool("getDaily", {}); return { text: "好。", usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }]);
  const send = async who => { K.seed(); K.as(who._openid); global.__SK = undefined; await ai.main({ action: 'assistant', question: '帮我把本周经营情况写成一段汇报，150 字左右', skill: 'weekly' }); return String(global.__SK || ''); };
  const tb = await send(U.b), ts = await send(U.s);
  ok('3', /周报研判的做法/.test(tb) && ts === '', '3 领导点写汇报加载周报研判，业务经理伪造不加载');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, a2, j2) => { const b0 = K.badN(), log = console.log, lines = []; console.log = x => lines.push(x); checks('', a2, j2, w); console.log = log; const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0); ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条'); };
  rev('去掉服务端 skill', a.replace(", skill: 'weekly' }", ' }'), j);
  rev('去掉 tapQuick 透传', a, j.replace("skill ? { question: ask, skill } : { question: ask }", '{ question: ask }'));
  K.done('d2029');
})();
