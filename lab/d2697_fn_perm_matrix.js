// -*- coding: utf-8 -*-
// d2697 · 问089-2-1：九个成品工具 × 全部岗位的权限矩阵
//   x1 toolsFor(角色) 与 INTENTS.roles 一致：客户、库管一个也没有；额度只给 boss、admin；业务经理有采购价
//   x2 实调：客户、库管调任一成品工具都被拒（无数据）；分公司领导调可用现金被拒，公司领导、运维放行
//   x3 NEVER_FOR 里九个工具对 guest、wenxi 都拒
//   反证：D2697_MUT=1 把可用现金放开给 sales，必须变红
const { mutate } = require('./d2690_common');
if (process.env.D2697_MUT === '1') mutate(/cloudfunctions\/ai\/assistant\.js$/, [["fnCash: { roles: ['boss', 'admin'] }", "fnCash: { roles: ['boss', 'admin', 'sales'] }"]]);
const { asst, run, T } = require('./d2690_fn_common');
const TOOLN = { getPurchasePrice: 'fnPurchase', getQuoteRoom: 'fnQuoteRoom', getBreakevenFifo: 'fnBreakevenFifo', getHoldInterest: 'fnHoldInterest', getLossJudge: 'fnLossJudge', getCashEnough: 'fnCash', getWeekDiff: 'fnWeekDiff', getMarginCompare: 'fnMarginCmp', getStockValue: 'fnStockValue' };
const ARGS = { getPurchasePrice: { spec: 'Φ18×9000' }, getQuoteRoom: { spec: 'Φ18×9000', quote: 3300 }, getBreakevenFifo: { spec: 'Φ18×9000' }, getHoldInterest: { spec: 'Φ18×9000', days: 30, tons: 10 }, getLossJudge: { spec: 'Φ18×9000', quote: 3000 }, getCashEnough: { amountWan: 10 }, getWeekDiff: {}, getMarginCompare: { start: '2026-09-01', end: '2026-09-20' }, getStockValue: {} };
(async () => {
  const names = Object.keys(TOOLN);
  const toolsFor = r => asst.toolsFor(r).map(x => x.name);
  const has = r => toolsFor(r).filter(n => TOOLN[n]);
  T.ok(has('guest').length === 0 && has('keeper').length === 0, 'x1 客户、库管没有任何成品工具');
  T.ok(toolsFor('sales').indexOf('getCashEnough') >= 0 && toolsFor('purchase').indexOf('getCashEnough') < 0 && toolsFor('keeper').indexOf('getCashEnough') < 0 && toolsFor('guest').indexOf('getCashEnough') < 0, 'x1 额度给业务经理（问736 只读），物采、库管、客户仍没有');
  T.ok(toolsFor('boss').indexOf('getCashEnough') >= 0 && toolsFor('admin').indexOf('getCashEnough') >= 0, 'x1 额度给 boss、admin');
  T.ok(toolsFor('sales').indexOf('getPurchasePrice') >= 0, 'x1 业务经理可看采购价');
  T.ok(names.every(n => asst.INTENTS[TOOLN[n]] && asst.INTENTS[TOOLN[n]].roles.every(r => toolsFor(r).indexOf(n) >= 0)), 'x1 工具表与 INTENTS 角色一致');
  const W = r => !!r.error || !!r.raw || (/看不了|不能|无权/.test(r.text || '') && !(r.table || []).length);
  for (const who of ['o-g', 'o-k']) {
    let allDenied = true; for (const n of names) { if (!W(await run(who, n, ARGS[n]))) allDenied = false; }
    T.ok(allDenied, 'x2 ' + who + ' 九个成品工具全部拒');
  }
  const cash = async w => run(w, 'getCashEnough', ARGS.getCashEnough);
  T.ok(W(await cash('o-bE')), 'x2 分公司领导可用现金被拒');
  T.ok(!W(await cash('o-bT')) && !W(await cash('o-a')), 'x2 公司领导、运维放行');
  T.ok(!W(await cash('o-sA')) && W(await cash('o-p')), 'x2 业务经理放行（问736，只看）、物采可用现金被拒');
  T.ok(Object.keys(TOOLN).every(n => asst.INTENTS[TOOLN[n]].roles.indexOf('guest') < 0 && asst.INTENTS[TOOLN[n]].roles.indexOf('keeper') < 0), 'x3 成品工具角色表不含 guest、keeper');
  T.end();
})();
