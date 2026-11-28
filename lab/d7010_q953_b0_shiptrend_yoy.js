// -*- coding: utf-8 -*-
// d7010 问953-B0 同比：出货同比交 getShipTrend 答（capq 对出货问法放行、毛利金额价格仍说没有）；getShipTrend 每月带去年同月吨和同比，去年没数不当 0 比。
// 反证：撤掉 capq 放行、撤掉去年同月字段，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  capq: ['cloudfunctions/ai/capq.js', "if (CAP.yoyShip.test(q) && !CAP.yoyMoney.test(q)) return null;", ""],
  nodata: ['cloudfunctions/ai/histtrend.js', "else row['去年同月（吨）'] = '无去年数据';", ""],
  last: ['cloudfunctions/ai/histtrend.js', "const lastLines = IN.shipLines(os, yoyFrom, yoyTo,", "const lastLines = IN.shipLines(os, '2099-01-01', '2099-01-02',"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), CQ = require('../cloudfunctions/ai/capq.js'), HT = require('../cloudfunctions/ai/histtrend.js');
const S = 'Φ25×9m';
const O = (id, d, w, x) => Object.assign({ _id: id, code: id, mode: 'out', date: d, items: [{ spec: S, weight: w }] }, x || {});
const orders = [O('a', '2025-09-10', 100), O('b', '2025-09-20', 20, { voided: true }), O('c', '2026-09-12', 150), O('d', '2026-10-05', 80), O('e', '2025-10-09', 0.0001)];
const env = { orders: async () => orders, plans: async () => [], prices: async () => [] };
const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
(async () => {
  const r = await HT.answer(boss, { from: '2026-09-01', to: '2026-10-31' }, '2026-11-12', env);
  const t = r.table || [];
  const sep = t.filter(x => x['月份'] === '2026-09' && x['规格'] === '全部规格')[0] || {};
  L.ok(sep['去年同月（吨）'] === '100.000' && /^\+50\.0%$/.test(sep['同比']), '1 九月出货 150 对去年九月 100（作废不算）同比 +50.0%：' + JSON.stringify(sep));
  const oct = t.filter(x => x['月份'] === '2026-10' && x['规格'] === '全部规格')[0] || {};
  L.ok(/同比 \+/.test(r.text) && oct['去年同月（吨）'] !== undefined, '2 十月有去年同月字段，正文带同比');
  const r2 = await HT.answer(boss, { from: '2025-01-01', to: '2025-10-31' }, '2026-11-12', env);
  const j = (r2.table || []).filter(x => x['月份'] === '2025-03' && x['规格'] === '全部规格')[0] || {};
  L.ok(j['去年同月（吨）'] === '无去年数据' && j['同比'] === undefined, '3 去年那月早于最早出库单：写无去年数据，不当 0 吨比：' + JSON.stringify(j));
  const bad = (r.text || '') + JSON.stringify(t);
  L.ok(!/NaN|undefined|Infinity/.test(bad), '4 无 NaN／undefined');
  const sales = await HT.answer({ role: 'sales', _openid: 'x1', name: '甲' }, { from: '2026-09-01', to: '2026-10-31' }, '2026-11-12', env);
  L.ok(!(sales.table || []).some(x => x['去年同月（吨）'] === '100.000'), '5 业务经理只看本人名下：别人的去年同月不出现');
  // capq：出货同比放行，毛利／金额同比仍直答没有
  const dep = (q, role) => CQ.answer({ me: { role: role || 'boss', orgUnit: '公司领导' }, q, env, asst: A, data: require('../cloudfunctions/ai/data.js'), today: '2026-11-12', aiLogs: async () => [] });
  L.ok((await dep('本月出货和去年同期比怎么样')) === null, '6 出货同比：capq 放行（回原流程）');
  L.ok((await dep('今年九月发货同比去年同月')) === null, '7 发货同比放行');
  const m = await dep('本月毛利和去年同期比'); L.ok(m && m.id === 'yoy' && /没有去年同期的毛利/.test(m.text), '8 毛利同比：仍直答系统没有：' + (m && m.text));
  const p = await dep('指导价同比去年涨了多少'); L.ok(p && p.id === 'yoy', '9 价格同比：仍答没有');
  const mm = await dep('出货毛利同比去年'); L.ok(mm && mm.id === 'yoy', '10 同句带毛利：按没有答（不拿出货吨顶毛利）');
  const TS = require('../cloudfunctions/ai/toolsel.js');
  L.ok(TS.KW.getShipTrend.test('出货同比去年') && /同比/.test(A.TOOLS.getShipTrend.description) && /毛利、金额、价格没有去年/.test(A.TOOLS.getShipTrend.description), '11 选工具词表与工具描述带同比');
  L.done(__filename, { capq: 1, nodata: 1, last: 1 });
})();
