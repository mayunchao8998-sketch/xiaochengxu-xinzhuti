// d7019 问953-B13 运维问「AI 运行状态」：近 3 天问 AI 次数、失败率、模型调用耗时中位／90 分位、token；只给运维，其他岗位一律拒；程序直答不进模型。
// 反证：撤运维闸（任何岗位可看）、撤失败判断、撤「只算真调模型的耗时」、撤接线（问法认不出），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/capq.js', "  opsState: ['admin'],", "  opsState: ['admin', 'boss', 'sales', 'keeper', 'purchase'],"],
  fail: ['cloudfunctions/ai/aiqc.js', "const fail = rows.filter(l => l.ok === false || (l.err && l.ok !== true)).length;", "const fail = 0;"],
  model: ['cloudfunctions/ai/aiqc.js', "if (c && c.model && c.model !== 'rescue-fallback' && Number(c.ms) > 0) ms.push", "if (c && Number(c.ms) >= 0) ms.push"],
  wire: ['cloudfunctions/ai/capq.js', "  if (CAP.opsState.test(s)) return 'opsState';", ""]
});
require('./load');
const CQ = require('../cloudfunctions/ai/capq.js');
const asst = require('../cloudfunctions/ai/assistant.js');
const data = require('../cloudfunctions/ai/data.js');
const T = '2026-11-12';
const rec = (day, ok, calls, extra) => Object.assign({ action: 'assistant', day, ok, tokens: 1000, calls }, extra || {});
const logs = [
  rec('2026-11-12', true, [{ model: 'hunyuan', ms: 1000 }]),
  rec('2026-11-12', true, [{ model: 'hunyuan', ms: 3000 }, { model: 'hunyuan', ms: 2000 }]),
  rec('2026-11-12', false, [{ model: 'hunyuan', ms: 9000, error: '失败' }], { err: 'timeout' }),
  rec('2026-11-12', true, []),                       // 程序直答，无模型调用
  rec('2026-11-12', true, [{ model: '', ms: 5 }]),    // 程序直答，不计耗时
  Object.assign(rec('2026-11-12', true, [{ model: 'hunyuan', ms: 99999 }]), { pending: true }),   // 占位，不算
  Object.assign(rec('2026-11-12', true, []), { action: 'daily' }),   // 不是问 AI
  rec('2026-11-11', true, [{ model: 'hunyuan', ms: 500 }]),
  rec('2026-11-09', false, [{ model: 'hunyuan', ms: 700 }], { err: 'x' })    // 窗口外
];
(async () => {
  const ask = (role, q, aiRecent) => CQ.answer({ me: { role, name: 'x' }, q, env: {}, asst, data, today: T, aiLogs: async () => [], aiRecent: aiRecent === undefined ? async () => logs : aiRecent });
  const r = await ask('admin', 'AI 运行状态怎么样');
  const rows = (r && r.data && r.data.rows) || [];
  const d0 = rows[0] || {}, d1 = rows[1] || {};
  L.ok(r && r.id === 'opsState' && rows.length === 3 && d0.day === T, '1 运维问得到，近 3 天三行：' + (r && r.text));
  L.ok(d0.n === 5 && d0.fail === 1 && d0.failRate === 20, '2 今日 5 次问 AI（占位、非问 AI 不计）、失败 1、失败率 20%：' + JSON.stringify(d0));
  L.ok(d0.modelCalls === 4 && d0.p50 === 2000 && d0.p90 === 9000, '3 耗时只算真调模型的 4 次，中位 2000、90 分位 9000：' + JSON.stringify(d0));
  L.ok(d1.n === 1 && d1.fail === 0 && d1.failRate === 0, '4 昨日 1 次不失败');
  L.ok(rows[2].n === 0 && rows[2].failRate === null && /失败率（%） —/.test(r.text), '5 前日没有记录写「—」，不编 0');
  L.ok(!/rescue|prompt|output/.test(r.text) && /程序直答不计/.test(r.text), '6 文字交代口径，不带提示词内容');
  for (const q of ['AI 失败率高不高', '智能体最近稳不稳', '助手响应慢不慢', 'AI运行状态', '最近 AI 耗时多少']) {
    const x = await ask('admin', q); L.ok(x && x.id === 'opsState', '7 同一能力不同问法认得：' + q);
  }
  for (const role of ['boss', 'sales', 'keeper', 'purchase']) {
    const x = await ask(role, 'AI 运行状态怎么样');
    L.ok(x && x.refused === true && !x.data, '8 ' + role + ' 被拒，不见运行状态');
  }
  const g = CQ.gate({ role: 'boss' }, 'AI 运行状态怎么样', asst.DENY_TEXT);
  L.ok(g && g.refused === true, '9 入口闸（先于模型）也拦非运维');
  const no = await ask('admin', 'AI 运行状态怎么样', null);
  L.ok(no && /暂时读不到/.test(no.text) && !no.data, '10 读不到留痕如实说，不编');
  const other = await ask('admin', '库存还有多少');
  L.ok(!other || other.id !== 'opsState', '11 不相干的问法不认');
  L.done(__filename, { gate: 1, fail: 1, model: 1, wire: 1 });
})();
