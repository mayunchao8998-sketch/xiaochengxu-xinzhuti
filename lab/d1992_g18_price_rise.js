// d1992 · G18 挂牌上涨没跟
const { ok, run } = require('./remind_h');
const q = { spec: 'Φ20×12000', quoteFen: 91000, milli: 30000 };
const suite = async R => {
  const g = R.g18({ quote: q, markNowFen: 94000, markAt: '今日 09:10' });
  ok(g && g.title === '挂牌已上涨，这单还按老价报' && !/\d/.test(g.title) && g.grid.map(c => c.v).join() === '910.00,940.00,30.00,900.00', '1 910 对 940：差 30、30 吨少赚 900 元（实得 ' + (g && g.grid.map(c => c.v)) + '）');
  ok(g && g.source === '价格库 今日 09:10' && g.advice === '改价后再审' && g.action === 'reprice', '2 出处写价格库时间、建议「改价后再审」');
  ok(R.g18({ quote: { spec: q.spec, quoteFen: 91200, milli: 30000 }, markNowFen: 91200 }) === null, '3 报价不低于现挂牌（912 对 912）不提醒');
  const lo = { spec: q.spec, quoteFen: 91000, milli: 30000 };
  ok(R.g18({ quote: lo, markNowFen: 91200 }) === null && R.g18({ quote: lo, markNowFen: 92000 }) !== null && R.g18({ quote: lo, markNowFen: 91900 }) === null, '3b 默认门槛 10 元/吨：910 对 912 不出（预览没触发帧）、对 920（差恰 10）出、对 919 不出');
  ok(R.g18({ quote: lo, markNowFen: 91200 }, { g18MinDiff: 1 }) !== null, '3c 门槛可配：调成 1 则 910 对 912 出');
  ok(R.g18({ quote: q, markNowFen: null }) === null && R.g18({ quote: null, markNowFen: 94000 }) === null, '4 现挂牌读不到或没有报价就不出，不编');
  const s = R.build({ quote: q, markNowFen: 94000 }, 'sales'), p = R.build({ quote: q, markNowFen: 94000 }, 'purchase');
  ok(s.items.length === 1 && s.items[0].id === 'G18' && p.items.length === 0, '5 业务经理看得到 G18、采购岗不看（实得 ' + s.items.length + '/' + p.items.length + '）');
};
run('d1992 G18', suite, [
  ['默认门槛改回 1', 'g18MinDiff: 10, g30_nearDays: 7 };', 'g18MinDiff: 1, g30_nearDays: 7 };'],
  ['差额不判正负', 'if (dFen <= 0 || dFen < minD * 100) return null;', ''],
  ['少赚不乘吨数', 'Math.round(dFen * q.milli / 1000)', 'dFen'],
  ['采购岗也给', "res.items = [].concat(g19(inp), g20(inp, 'purchase'));", "res.items = [].concat(g19(inp), g20(inp, 'purchase'), g18(inp) || []);"]
]);
