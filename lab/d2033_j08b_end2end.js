// d2033 · J08b 端到端：前端 aiask 按 URL 参数真发出的请求 → 服务端 assistant。
//   业务经理带 planDraft 能加载、领导不能；物采点按钮（byButton）带 reconcile 加载，不带 byButton 不加载；白名单外的 skill 到不了服务端
// REVERT=front（前端丢 byButton）／REVERT=server（服务端无视 byButton）／REVERT=white（前端不查白名单）：必须红
'use strict';
const K = require('./d1900_common'); const { U, ok } = K;
const H = require('./j08b_ask_harness');
const REV = process.env.REVERT, E = encodeURIComponent;
const fpatch = REV === 'front' ? [["if (by) req.byButton = true;", '']] : REV === 'white' ? [["PRE_SKILLS.indexOf(o.skill) < 0) return null;", 'false) return null;']] : [];
// 前端：按进页参数拿真发出的 assistant 请求
const frontReq = async (role, opt) => { const h = H.make(role, fpatch); h.p.onLoad(opt); for (let i = 0; i < 5; i++) await H.tick(); const s = h.sent(); return s[0] || null; };
const rep = [{ from: 'llm.chatTools({ system: agentSys(me, ctx, q0),',
  to: '(async o => { global.__SK = o.skill; await o.runTool("getDaily", {}); return { text: "好。", usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }, { from: 'chatCap({ system: agentSys(me, ctx, q0),',
  to: '(async o => { global.__SK = o.skill; await o.runTool("getDaily", {}); return { text: "好。", usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1, }; })({ system: agentSys(me, ctx, q0),' }];
if (REV === 'server') rep.push({ from: "function skillText(me, e) { const r = require('./skills.js').load(me, e);", to: "function skillText(me, e) { const r = require('./skills.js').load(me, Object.assign({}, e, { byButton: true }));" });
(async () => {
  console.log('\n【d2033】J08b 端到端');
  const ai = K.mkAi(rep);
  const send = async (who, req) => { K.seed(); K.as(who._openid); global.__SK = undefined; await ai.main(Object.assign({ action: 'assistant' }, req)); return String(global.__SK || ''); };
  const plan = await frontReq('sales', { q: E('帮我把这次提货整理成一份计划草稿'), skill: 'planDraft' });
  const rec = await frontReq('purchase', { q: E('这批发票和结算差在哪'), skill: 'reconcile', byButton: '1' });
  const recNo = await frontReq('purchase', { q: E('这批发票和结算差在哪'), skill: 'reconcile' });
  const bad = await frontReq('purchase', { q: E('x'), skill: 'evil', byButton: '1' });
  ok('1', !!plan && plan.skill === 'planDraft', '1 前端真发出的计划草稿请求带 skill=planDraft');
  ok('2', /提计划草稿的做法/.test(await send(U.s, plan)), '2 业务经理带 planDraft：服务端加载草稿做法');
  ok('3', (await send(U.b, plan)) === '', '3 领导带 planDraft：岗位不对，不加载');
  ok('4', !!rec && rec.byButton === true, '4 前端点按钮（byButton=1）发出的请求 byButton===true');
  ok('5', /对账的做法/.test(await send(U.p, rec)), '5 物采点按钮带 reconcile：加载对账做法');
  ok('6', /对账的做法/.test(await send(U.b, rec)), '6 领导点按钮带 reconcile：加载（岗位在名单内）');
  ok('7', (await send(U.s, rec)) === '', '7 业务经理伪造同一请求：岗位不对，不加载');
  ok('8', !!recNo && (await send(U.p, recNo)) === '', '8 物采不带 byButton（聊天里问）：不加载对账做法');
  ok('9', !bad && (await send(U.p, { question: 'x', skill: 'evil', byButton: true })) === '', '9 白名单外 skill：前端整条不发；直接调服务端也什么都不加载');
  K.done('d2033');
})();
