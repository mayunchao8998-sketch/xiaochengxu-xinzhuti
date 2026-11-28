// d3139 · 问088 L300：客户的守则和工具说明里不写进价、价差、保本这类内部口径；其他岗位原样。反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  rule8: ['cloudfunctions/ai/assistant.js', "me.role === 'guest' ? '' : '8. 算保本价", "me.role === 'zzz' ? '' : '8. 算保本价"],
  rule81: ['cloudfunctions/ai/assistant.js', "me.role === 'guest' ? '' : '8-1. 撑几天", "me.role === 'zzz' ? '' : '8-1. 撑几天"],
  cost51: ['cloudfunctions/ai/assistant.js', "(me.role === 'guest' ? '本公司系统里的价（挂牌价、成交价）", "(me.role === 'zzz' ? '本公司系统里的价（挂牌价、成交价）"]
});
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const sys = r => { const t = asst.agentSystem({ role: r, name: '测试', orgUnit: '' }); return Array.isArray(t) ? t.join('\n') : String(t); };
const g = sys('guest'), others = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
L.ok(!/8\. 算保本价或赔赚时/.test(g) && !/8-1\. 撑几天/.test(g), '1 客户守则里没有保本价、资金成本、毛利的算法条');
L.ok(!/（挂牌价、指导价、成交价、进价）/.test(g) && /（挂牌价、成交价）照旧必须查工具/.test(g), '2 客户的 5-1 里不再列进价、指导价');
L.ok(others.every(r => /8\. 算保本价或赔赚时/.test(sys(r)) && /8-1\. 撑几天/.test(sys(r)) && /（挂牌价、指导价、成交价、进价）/.test(sys(r))), '3 其他岗位的守则原样保留算法条和价类说明');
const bad = /进价|价差|采购价|保本|成本|毛利|指导价/;
L.ok(asst.toolsFor('guest').every(t => !bad.test(t.description + JSON.stringify(t.parameters))), '4 客户可见的每个工具说明和参数里没有进价、价差、保本、成本、毛利字样');
const base = { boss: 4448 };
L.ok(sys('boss').length <= base.boss && sys('guest').length < 4519, '5 守则总长不增（领导不超基线，客户变短）');
L.done(__filename, { rule8: 1, rule81: 1, cost51: 1 });
