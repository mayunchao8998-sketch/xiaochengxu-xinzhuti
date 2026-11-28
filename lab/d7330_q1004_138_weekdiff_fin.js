// d7330 问1004-138 getWeekDiff：工具给成品差额字段（差额吨／万元带单位、百分比带正负号），数字一位不动。
// 反证：撤掉成品字段输出，断言变红。
const L = require('./lib_d313x');
L.mutate({ fin: ['cloudfunctions/ai/finnum.js', "diff: q, 成品差额: fin }", "diff: q }"] });
require('./load');
const F = require('../cloudfunctions/ai/finnum.js');
const BS = { data: { from: '2026-11-03', to: '2026-11-09', prev: { from: '2026-10-27', to: '2026-11-02' },
  diff: { saleW: { d: 15.5, pct: 35.8 }, sale: { d: 62000, pct: 10 }, gross: { d: -3000, pct: -5 } } }, text: 'x' };
const H = { INTENTS: { bizSummary: { roles: ['boss'] } }, answerCore: async () => BS };
(async () => {
  L.ok(typeof F.answer === 'function', '1 finnum.answer 已导出');
  const r = await F.answer({ role: 'boss' }, 'fnWeekDiff', { start: '2026-11-03', end: '2026-11-09' }, '2026-11-10', {}, H);
  const f = r.data && r.data.成品差额;
  L.ok(Array.isArray(f) && f.length === 3, '2 成品差额三行');
  L.ok(f && f[0].差额 === '15.500 吨' && f[0].百分比 === '+35.8%' && f[0].方向 === '多', '3 销售量 15.500 吨 +35.8%');
  L.ok(f && f[2].方向 === '少' && /0\.300 万元/.test(f[2].差额), '4 毛利少 0.300 万元');
  L.ok(r.data.diff.saleW.d === 15.5 && /15\.500 吨（\+35\.8%）/.test(r.text), '5 原始数与成品句不变');
  L.done(__filename, { fin: 1 });
})();
