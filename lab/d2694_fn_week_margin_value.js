// -*- coding: utf-8 -*-
// d2694 · 问089-2-7／089-2-8／089-2-9：周报差额、毛利多规格合计与对比、库存货值（FIFO）——和看板、现成工具同函数同结果
//   w1 getWeekDiff 的差额句 ＝ getBizSummary 文字里「比上期」那段的同一组数（销售多 102.000 吨、销售额多 29.424 万元、毛利少 1.176 万元）
//   m1 getMarginCompare 全部规格 毛利 -1.176 万元（＝getMargin 按规格的毛利 -11760 元），前一段无销售 0.000，差 1.176
//   m2 指定规格过滤：只 Φ20×12000 时毛利合计 0.000，不把 Φ18 算进去
//   m3 起止日期缺或倒置不算
//   v1 getStockValue 全部 66.000 万元＝getHolding 压款合计 66.000；单规格 Φ18 为 29.400
//   v2 权限：周报差额、毛利对比 业务经理（毛利对比只自己）；货值业务经理、物采给；库管、客户拒；周报差额业务经理给（问737）
//   反证：D2694_MUT=1 差额取绝对值丢方向、=2 毛利取了销售额、=3 货值多乘 2，各自必须变红
const { mutate } = require('./d2690_common');
const MUT = process.env.D2694_MUT || '';
const FN = /cloudfunctions\/ai\/finnum\.js$/;
if (MUT === '1') mutate(FN, [["const q = d.diff, ch = x => (x ? (x.d >= 0 ? '多 ' : '少 ') : '') ;", "const q = d.diff, ch = x => (x ? '多 ' : '');"]]);
if (MUT === '2') mutate(FN, [['gross: sel.reduce((s, x) => s + num(x.gross), 0)', 'gross: sel.reduce((s, x) => s + num(x.sale), 0)']]);
if (MUT === '3') mutate(FN, [['const value = rows.reduce((t, x) => t + num(x.cost), 0)', 'const value = 2 * rows.reduce((t, x) => t + num(x.cost), 0)']]);
const { run, T } = require('./d2690_fn_common');
(async () => {
  const biz = await run('o-bT', 'getBizSummary', {});
  const wk = await run('o-bT', 'getWeekDiff', {});
  const seg = (/比上期（[^）]*）：([^。]*)。/.exec(biz.text || '') || [])[1] || '?';
  T.ok(seg !== '?' && (wk.text || '').indexOf(seg) >= 0, 'w1 差额句和经营汇总「比上期」同一组数：' + seg.slice(0, 60));
  T.ok(/^2026-09-14 至 2026-09-20 比上期（2026-09-07 至 2026-09-13）：销售多 102\.000 吨/.test(wk.text || ''), 'w1 文字先给结论（窗口、比上期）');
  const mg = await run('o-bT', 'getMargin', { groupBy: 'spec', from: '2026-09-01', to: '2026-09-20' });
  const g0 = Number((String(((mg.table || [])[0] || {})['毛利（元）']).replace(/,/g, '')));
  const mc = await run('o-bT', 'getMarginCompare', { start: '2026-09-01', end: '2026-09-20' });
  T.ok(g0 === -11760 && /毛利 -1\.176 万元/.test(mc.text || '') && (mc.table[0] || {}).毛利万元 === '-1.176', 'm1 毛利对比 -1.176 万元 ＝ getMargin 的 -11760 元：' + g0 + ' / ' + String(mc.text).slice(0, 60));
  T.ok(/比前一段 2026-08-12 至 2026-08-31 的 0\.000 万元少 1\.176 万元/.test(mc.text || ''), 'm1 前一段同长度、差额 1.176');
  const m2 = await run('o-bT', 'getMarginCompare', { start: '2026-09-01', end: '2026-09-20', specs: 'Φ20×12000' });
  T.ok(/Φ20×12000 毛利 0\.000 万元/.test(m2.text || ''), 'm2 只算指定规格：' + String(m2.text).slice(0, 50));
  const m3 = await run('o-bT', 'getMarginCompare', { start: '2026-09-20', end: '2026-09-01' });
  T.ok(/请给起止日期/.test(m3.text || '') && !(m3.table || []).length, 'm3 起止倒置不算');
  const hd = await run('o-bT', 'getHolding', {});
  const sv = await run('o-bT', 'getStockValue', {});
  T.ok(/压款合计 66\.000 万元/.test(hd.text || '') && /在库货值 66\.000 万元/.test(sv.text || ''), 'v1 货值 66.000 ＝ 看板压款合计：' + String(sv.text).slice(0, 40));
  const sv1 = await run('o-bT', 'getStockValue', { spec: 'Φ18×9000' });
  T.ok(/在库货值 29\.400 万元/.test(sv1.text || ''), 'v1 单规格 Φ18 为 29.400');
  const W = (r) => !!r.error;
  T.ok(!W(await run('o-sA', 'getStockValue', {})) && !W(await run('o-p', 'getStockValue', {})), 'v2 货值：业务经理、物采给');
  T.ok(W(await run('o-k', 'getStockValue', {})) && W(await run('o-g', 'getStockValue', {})), 'v2 货值：库管、客户拒');
  T.ok(!W(await run('o-sA', 'getWeekDiff', {})) && W(await run('o-p', 'getWeekDiff', {})) && W(await run('o-k', 'getWeekDiff', {})) && W(await run('o-g', 'getWeekDiff', {})), 'v2 周报差额：物采、库管、客户拒；业务经理能看（问737）');
  T.ok(!W(await run('o-a', 'getWeekDiff', {})) && !W(await run('o-sA', 'getMarginCompare', { start: '2026-09-01', end: '2026-09-20' })), 'v2 运维能看周报差额；业务经理能看毛利对比');
  T.ok(W(await run('o-p', 'getMarginCompare', { start: '2026-09-01', end: '2026-09-20' })) && W(await run('o-g', 'getMarginCompare', { start: '2026-09-01', end: '2026-09-20' })), 'v2 毛利对比：物采、客户拒');
  T.end();
})();
