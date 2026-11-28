// -*- coding: utf-8 -*-
// 问089-6-01 同账对跑：48 个经营数指标，每个 id 在同一份种子上走两条路——
//   路一：查指标工具（metrics.query）；路二：直接调原工具（row.intent 同参）再用同一取数函数取值、同一单位展示。
// 两条路的展示值必须逐字相同；同名不同窗口的几组（问089-6-07 已裁定）单列：窗口对齐时必须相等，默认窗口不同时必须带窗口说明。
// 反证：①把路二的原工具结果改一个数 → 恰好该指标变红；②把窗口对齐的毛利一边改一天 → 不再相等。
const C = require('./d2690_fn_common');
const { S, asst, T, seed } = C;
const ai = C.ai;
const M = require('../cloudfunctions/ai/metrics.js');
const TODAY = '2026-09-20', SPEC = 'Φ18×9000';
const REP = id => (id === 'stock_spot_guest' ? 'o-g' : 'o-bT');
const meOf = id => S.users.find(u => u._openid === REP(id));
const argsOf = row => {
  const a = { metric: row.id, spec: SPEC, quote: 3400, tons: 10, days: 30, detail: 'full' };
  if (/^margin_(tons|sale|gross|rate)|^margin_cmp/.test(row.id)) a.range = { from: '2026-09-01', to: TODAY };
  if (/^mt_/.test(row.id)) a.month = '2026-09';
  return a;
};
async function both(row, tamper) {
  const me = meOf(row.id), env = ai._t.envLazy(me), spy = {};
  const H = { normDate: asst.normDate, INTENTS: asst.INTENTS, answer: async (m, intent, ia, t, e) => { const r = await asst.answer(m, intent, ia, t, e); spy.intent = intent; spy.ia = JSON.parse(JSON.stringify(ia)); return r; } };
  const q = await M.query(me, argsOf(row), TODAY, env, H);
  // 路二：原工具独立再调一次
  let r2 = await asst.answer(me, spy.intent, spy.ia, TODAY, ai._t.envLazy(me));
  if (tamper) r2 = tamper(r2);
  const v = row.pick(r2, {});
  const disp2 = v === null || v === undefined || !Number.isFinite(Number(v)) ? null : M.UNITS[row.unit].show(Number(v));
  return { q, spy, disp2 };
}
(async () => {
  seed(S);
  const bad = [];
  let n = 0;
  for (const row of M.ROWS) {
    const { q, spy, disp2 } = await both(row);
    n++;
    const same = spy.intent === row.intent && q.display === disp2 && disp2 !== null;
    T.ok(same, row.id + '：查指标 ' + q.display + ' ＝ 原工具(' + spy.intent + ') ' + disp2);
    if (!same) bad.push(row.id);
  }
  T.ok(n === 48 && bad.length === 0, '48 个指标同账对跑全一致（实跑 ' + n + '，不一致 ' + bad.length + '）');
  // 同名不同窗口：问089-6-07 已裁定的窗口差异
  const by = id => M.BY_ID[id];
  const run = async (id, extra) => { const row = by(id), me = meOf(id); const a = Object.assign(argsOf(row), extra || {}); return M.query(me, a, TODAY, ai._t.envLazy(me), { normDate: asst.normDate, INTENTS: asst.INTENTS, answer: asst.answer }); };
  const wk = { from: '2026-09-14', to: TODAY };
  const g1 = await run('biz_gross_wan', { start: wk.from, end: wk.to }), g2 = await run('margin_gross_wan', { range: wk });
  T.ok(g1.display === g2.display, '毛利：经营汇总与毛利工具窗口都设为本周 ' + wk.from + '～' + wk.to + ' → 相等（' + g1.display + '）');
  const gDef = await run('biz_gross_wan'), mDef = await run('margin_gross_wan', { range: undefined });
  T.ok(!!gDef.window && !!mDef.window, '毛利：默认窗口两边都带窗口说明（' + JSON.stringify(gDef.window) + ' / ' + JSON.stringify(mDef.window) + '）');
  T.ok(M.SAME_NAME.some(x => x.name === '毛利') && M.WIN_IDS.indexOf('biz_gross_wan') >= 0, '毛利三入口登在同名表与窗口表里');
  // 反证①：路二原工具结果改一个数 → 恰好该指标变红
  const rowS = by('stock_tons');
  const t1 = await both(rowS, r => { const c = JSON.parse(JSON.stringify(r)); const t = c.table && c.table[0]; if (t) { const k = Object.keys(t).find(x => /吨|重|结存/.test(x) && Number.isFinite(Number(String(t[x]).replace(/,/g, '')))); if (k) t[k] = String(Number(String(t[k]).replace(/,/g, '')) + 0.001); } return c; });
  T.ok(t1.q.display !== t1.disp2, '反证① 原工具结果改 0.001 → 对跑变红：' + t1.q.display + ' ≠ ' + t1.disp2);
  // 反证②：窗口缩到 09-14～09-17 → 不再相等
  const g3 = await run('margin_gross_wan', { range: { from: '2026-09-14', to: '2026-09-17' } });
  T.ok(g3.display !== undefined && g1.display !== g3.display, '反证② 毛利窗口缩到 09-14～09-17 → 与经营汇总不再相等：' + g1.display + ' ≠ ' + g3.display);
  T.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
