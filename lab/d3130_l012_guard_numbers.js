// d3130 · 问088 L012：业务数只许出自工具结果、不拿常识补；行情常识放开但不给具体价数（与 assistant.js 行情段并存）。
// 守则只做同长度替换：各岗位 agentSystem 总字数 ≤ 改前，GUIDE_DELTA 总字数 ≤ 改前，示范库条数 = 改前。
// 反证：MUT 撤回任一处替换，对应断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
const F = 'cloudfunctions/ai/assistant.js';
L.mutate({
  rule1: [F, '不拿常识补', '不编'],
  range_boss: [F, '（影响因素、涨跌方向、怎么看）', '（影响因素、大致区间、怎么看）'],
  range_guest: [F, '行情逻辑和涨跌方向，带一句', '行情逻辑和大致区间，带一句'],
  range_51: [F, '讲你了解的方向、影响因素', '讲你了解的区间、影响因素']
});
require('./load');
const a = require('../cloudfunctions/ai/assistant.js'), g = require('../cloudfunctions/ai/guide.js');
const BASE = { boss: 4449, admin: 4265, keeper: 4281, purchase: 4278, sales: 4334, guest: 4520, wenxi: 4190 };   // 改前（HEAD 8190574a）agentSystem 字符数
const BASE_DELTA = 548, BASE_SHOTS = 90;
const sys = r => a.agentSystem({ role: r, name: '测试' });
Object.keys(BASE).forEach(r => L.ok(sys(r).length <= BASE[r], '1 ' + r + ' 守则字数 ' + sys(r).length + ' ≤ 改前 ' + BASE[r]));
L.ok(String(g.GUIDE_DELTA).length <= BASE_DELTA, '2 GUIDE_DELTA 字数不增');
L.ok(JSON.parse(L.fs.readFileSync(L.path.join(L.ROOT, 'cloudfunctions/ai/guide_shots.json'), 'utf8')).length === BASE_SHOTS, '3 示范条数 = 改前 ' + BASE_SHOTS);
L.ok(/本公司的业务数字必须来自工具结果/.test(sys('boss')) && /不拿常识补/.test(sys('boss')), '4 规则 1：业务数字只出自工具结果，不拿常识补');
['boss', 'sales', 'guest'].forEach(r => {
  const s = sys(r);
  L.ok(!/大致区间/.test(s) && !/了解的区间/.test(s), '5 ' + r + ' 行情段不再让模型报价格区间');
  L.ok(/涨跌方向|了解的方向/.test(s), '6 ' + r + ' 行情段改讲方向和影响因素');
});
L.ok(/这些都答，别推/.test(sys('sales')) && /钢材常识、行业概念、市场行情与走势/.test(sys('sales')) && /5-1\. 外部市场的「实时价格」你不知道，不许编/.test(sys('sales')), '7 行情常识放开的现行提示仍在，两者并存');
L.done(__filename, {
  rule1: 1, range_boss: 1, range_guest: 1, range_51: 1
});
