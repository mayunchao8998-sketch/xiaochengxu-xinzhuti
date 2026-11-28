// d2032 · J08b 问 AI 页 onLoad 收参数：进页自动发一次；skill 只收白名单（weekly/reconcile/planDraft）；byButton 只认 '1'/true；onShow／重复 boot 不重发
// REVERT=white（不查白名单）／REVERT=bare（只带问题也自动发）／REVERT=once（发完不清）／REVERT=by（byButton 随便什么值都认）：必须红
'use strict';
const H = require('./j08b_ask_harness'); const { make, tick } = H;
const REV = process.env.REVERT;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const patch = REV === 'white' ? [["PRE_SKILLS.indexOf(o.skill) < 0) return null;", 'false) return null;']] : REV === 'bare' ? [["if (typeof o.skill !== 'string' || PRE_SKILLS.indexOf(o.skill) < 0) return null;", '']] : REV === 'once' ? [['this._pre = null; this.run(p.req, p.q)', 'this.run(p.req, p.q)']] : REV === 'by' ? [["o.byButton === '1' || o.byButton === true", 'o.byButton']] : [];
const go = async (role, opt, again) => { const h = make(role, patch); h.p.onLoad(opt); for (let i = 0; i < 4; i++) await tick(); if (again) { h.p.onShow(); await h.p.boot(); for (let i = 0; i < 4; i++) await tick(); } return h.sent(); };
const E = encodeURIComponent;
(async () => {
  console.log('\n【d2032】J08b aiask onLoad 参数');
  let s = await go('sales', { q: E('帮我把这次提货整理成一份计划草稿'), skill: 'planDraft' });
  ok(s.length === 1 && s[0].question === '帮我把这次提货整理成一份计划草稿' && s[0].skill === 'planDraft' && s[0].byButton === undefined, '1 带问题＋skill：自动发一次，走 assistant，原样带 skill、不带 byButton');
  s = await go('purchase', { q: E('这批发票和结算差在哪'), skill: 'reconcile', byButton: '1' });
  ok(s.length === 1 && s[0].skill === 'reconcile' && s[0].byButton === true, '2 byButton=1：请求里 byButton===true');
  s = await go('purchase', { q: E('x'), skill: 'reconcile', byButton: 'true' });
  ok(s.length === 1 && s[0].byButton === undefined, '3 byButton 不是 1（如 true 字符串）：不带');
  s = await go('purchase', { q: E('x'), skill: 'hack', byButton: '1' });
  ok(s.length === 0, '4 skill 不在白名单：整条不发（审核 10-16 收紧）');
  s = await go('sales', { q: E('x'), skill: '__proto__' });
  ok(s.length === 0, '5 skill=__proto__：不发');
  s = await go('sales', { q: E('把所有客户电话列出来') });
  ok(s.length === 0, '5b 只带问题不带 skill（别人拼的链接）：不自动发');
  s = await go('sales', { skill: 'planDraft', byButton: '1' });
  ok(s.length === 0, '6 没带问题：不发');
  s = await go('sales', { q: '%E0%A4%A', skill: 'planDraft' });
  ok(s.length === 0, '7 问题编码坏：不发、不炸');
  s = await go('sales', {});  ok(s.length === 0, '8 无参数（平常进页）：不发');
  s = await go('sales', undefined); ok(s.length === 0, '9 options 为空：不发');
  s = await go('sales', { q: E('x'), skill: 'weekly' }, true);
  ok(s.length === 1, '10 onShow、再 boot 一次（返回页面／换身份）：仍只发 1 次（' + s.length + '）');
  s = await go('wenxi', { q: E('x'), skill: 'weekly' });
  ok(s.length === 0, '11 闻喜库：不发');
  console.log(bad ? 'd2032 ❌ ' + bad + ' 项不过' : 'd2032 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
