// d2039 · 2026-10-16 用户令「可用现金就是预付额度」：智能体事实层 cash＝对建龙的预付额度（不是客户预付 custcredit）。
// 额度＝fundLimitOf(millstock/CONFIG)，已用＝price.fundUsed（口径不动），可用＝额度－已用；与预付额度页同一份算法（fundbatch.js、price.js 运行副本）。
// 正例：三个数对、CASH_REVIEW 能出、与页面算法逐数相等。反例：额度源缺失/坏值 → missing 有 cash、不出 0；单位领导、业务经理、客户、保管、物采、运维的投影里没有现金数。
// 反证：临时改源码（不动仓库）撤掉某行，对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const J = x => JSON.stringify(x);
const SPEC = 'Φ20×12000', DAY = '2026-10-16';
const line = (w, amt) => ({ spec: SPEC, weight: w, pieces: 0, settled: true, costPrice: amt / w, costAmount: amt });
const seed = over => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.prices = [];
  S.orders = [
    { _id: 'in1', code: 'in1', mode: 'in', date: '2026-10-01', voided: false, items: [line(10, 40000)] },
    { _id: 'dr1', code: 'dr1', mode: 'direct', date: '2026-10-02', voided: false, items: [line(1, 5000)] },
    { _id: 'inv', code: 'inv', mode: 'in', date: '2026-10-03', voided: true, items: [line(3, 99999)] }
  ];
  S.plans = [{ _id: 'pa', status: 'approved', mode: 'stock', companyKey: 'co-a', rows: [{ spec: 'Φ16×9000', weight: 6, pieces: 0 }] }];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'B1', date: '2026-09-01', amount: 1000000 }] }];
  if (over) over(S);
};
const Q = srcs => ({ scopeKey: 'role:boss', requiredSources: ['orders', 'plans', 'prices'], optionalSources: srcs });
const SFP = path.join(__dirname, '..', 'cloudfunctions/aitrade/source-facts.js');
const CFG = { rev: 1, policyVersion: 'fx-1', stock: { ageDays: 30, noOutboundDays: 14, minAvailableMilli: 1000 }, market: { lookbackDays: 90, minPriceDays: 10, minTradeRows: 5, lowPercentile: 0.25 },
  replenish: { coverDays: 14, leadDays: 3, safetyMilli: 0 }, business: { targetContributionFenPerTon: 3000, maxCommitmentFen: 50000000, cashReserveFen: 10000000, maxSpecExposureFen: 20000000 } };
const derive = async (nf, srcs) => {
  const src = load('cloudfunctions/aitrade/source.js'), res = {};
  for (const n of ['orders', 'plans', 'prices'].concat(srcs)) res[n] = await src.readAll(n, {}, { maxRows: 100 });
  return nf.derive(res, DAY);
};
const hasCash = f => f.missing.some(m => m.source === 'cash');
(async () => {
  console.log('\n【d2039】智能体可用现金＝预付额度');
  const real = load('cloudfunctions/aitrade/source-facts.js');
  // 1 正例
  seed();
  const src = load('cloudfunctions/aitrade/source.js');
  let f = await src.readFacts(Q(['users', 'millstock']), { maxRows: 100 });
  console.log('  原值 ' + J(f.cash));
  ok(f.cash && f.cash.limitFen === 100000000 && f.cash.usedFen === 4500000 && f.cash.availableFen === 95500000, '2 额度 100 万元、已用 4.5 万元（入库 4 万＋直发 0.5 万，作废单不计）、可用 95.5 万元（分：' + (f.cash && [f.cash.limitFen, f.cash.usedFen, f.cash.availableFen].join('/')) + '）');
  ok(f.cash && f.cash.source === 'prepay_fund' && f.cash.asOf === f.asOfBJ, '3 来源标 prepay_fund、asOf＝事实日');
  ok(!hasCash(f), '4 有额度时 missing 里没有 cash');
  // 与页面算法逐数相等（同一份函数：utils 正本）
  const U = n => require(path.join(__dirname, '..', 'miniprogram/utils', n));
  const PR = U('price.js'), FB = U('fundbatch.js');
  const pageUsed = PR.fundUsed(S.orders, PR.expandPrices(S.prices)), pageLimit = FB.fundLimitOf(S.millstock[0]);
  ok(Math.round(pageUsed * 100) === f.cash.usedFen && Math.round(pageLimit * 100) === f.cash.limitFen, '5 与预付额度页同一算法逐数相等（页面口径 已用 ' + pageUsed + '、额度 ' + pageLimit + '）');
  // 2 CASH_REVIEW
  const R = require(path.join(__dirname, '..', 'cloudfunctions/aitrade/rules.js'));
  const cs = R.detectCases(Object.assign({}, f, { complete: true }), CFG, DAY);
  const cr = cs.find(c => c.type === 'CASH_REVIEW');
  ok(!!cr && cr.triggerFacts.availableFen === 95500000, '6 有额度且有采购类候选 → CASH_REVIEW 能出，availableFen＝' + (cr && cr.triggerFacts.availableFen));
  // 3 反例
  seed();
  f = await src.readFacts(Q(['users']), { maxRows: 100 });
  ok(f.cash === null && hasCash(f) && J(f.cash) !== J({ availableFen: 0 }), '7 额度源（millstock）没读 → cash＝null，missing 有 cash，不出 0');
  ok(!R.detectCases(Object.assign({}, f, { complete: true }), CFG, DAY).some(c => c.type === 'CASH_REVIEW'), '8 无现金 → 不出 CASH_REVIEW');
  seed(s => { s.millstock = [{ _id: 'CONFIG', fundLimit: 'abc' }]; });
  f = await derive(real, ['millstock']);
  ok(f.cash === null && hasCash(f), '9 额度字段是坏值 → 额度暂不可用，cash＝null（不走期初、不出 0）');
  seed(s => { s.millstock = [{ _id: 'CONFIG', fundBatches: 'x' }]; });
  f = await derive(real, ['millstock']);
  ok(f.cash === null && hasCash(f), '10 批次记录不是数组 → cash＝null');
  seed(s => { s.prices = []; });
  const noPrice = await (async () => { const res = {}; for (const n of ['orders', 'plans', 'millstock']) res[n] = await src.readAll(n, {}, { maxRows: 100 }); return real.derive(res, DAY); })();
  ok(noPrice.cash === null && hasCash(noPrice), '11 价格源没读（已用会少算）→ cash＝null');
  seed(s => { s.millstock = []; });
  f = await derive(real, ['millstock']);
  ok(f.cash && f.cash.limitFen === 4800000 * 100, '12 CONFIG 文档确实不存在（读取完整）→ 同页面与 AI 的期初 480 万：' + (f.cash && f.cash.limitFen));
  // 4 无权岗位：投影
  seed();
  f = await src.readFacts(Q(['users', 'millstock']), { maxRows: 100 });
  const V = load('cloudfunctions/aitrade/view.js');
  const an = { type: 'CASH_REVIEW', priorityClass: 'ordinary', facts: { trigger: { availableFen: f.cash.availableFen, limitFen: f.cash.limitFen, usedFen: f.cash.usedFen, candidates: 1 }, missing: [] }, scenarios: [] };
  const NUM = /95500000|100000000|4500000|955000|1000000|45000|可用现金/;
  const actors = { 单位领导: { role: 'boss', scopeKey: 'unit:华东分公司', orgUnit: '华东分公司' }, 业务经理: { role: 'sales', scopeKey: 'user:s1' },
    客户: { role: 'guest', scopeKey: 'co:co-a', companyKey: 'co-a' }, 保管: { role: 'keeper', scopeKey: 'user:k1' }, 物采: { role: 'purchase', scopeKey: 'user:p1' } };
  for (const k of Object.keys(actors)) { const o = V.projectForActor(actors[k], an); ok(!NUM.test(J(o)), '13 ' + k + ' 的投影里没有现金数（' + (o ? '有投影' : '无投影') + '）'); }
  const adm = V.projectForActor({ role: 'admin', scopeKey: 'role:admin' }, an);
  // 2026-10-17：3f3937f3 A21（用户 10-11 原令「额度运维看和改都放开」）运维投影放开可用现金 availableFen 一项；改判：运维只多这一项，额度上限、已用等别的经营金额仍不给
  const admF = (adm && adm.facts || []).map(x => x.field);
  ok(admF.join() === 'availableFen' && !/100000000|4500000|1000000|45000/.test(J(adm.facts.filter(x => x.field !== 'availableFen'))) && !/limitFen|usedFen/.test(J(adm)), '14 运维（诊断岗）投影只多可用现金一项（A21），别的经营金额没有');
  const bo = V.projectForActor({ role: 'boss', scopeKey: 'role:boss' }, an);
  ok(bo && bo.facts.some(x => x.field === 'availableFen' && x.value === 95500000), '15 公司领导看得到可用现金');
  // 5 反证
  const orig = require('fs').readFileSync;
  const mut = (file, from, to, fn) => {
    const pairs = Array.isArray(from) ? from : [[from, to]], t0 = orig.call(require('fs'), file, 'utf8');
    pairs.forEach(pr => { if (t0.indexOf(pr[0]) < 0) throw new Error('找不到原文：' + pr[0]); });
    require('fs').readFileSync = function (p) { let t = orig.apply(this, arguments); if (String(p) === file && typeof t === 'string') pairs.forEach(pr => { t = t.split(pr[0]).join(pr[1]); }); return t; };
    try { return fn(); } finally { require('fs').readFileSync = orig; }
  };
  let red = 0;
  const flag = (c, m) => { ok(c, m); if (c) red++; };
  seed();
  // a 已用不算（撤掉 fundUsed 一行）→ 正例 2 变红
  await mut(SFP, "const used = PRICE.fundUsed(orderRows, PRICE.expandPrices(res.prices.rows), book);", "const used = 0;", async () => {
    const g = await derive(load('cloudfunctions/aitrade/source-facts.js'), ['millstock']);
    flag(g.cash && g.cash.usedFen === 0 && g.cash.availableFen !== 95500000, '16 反证：撤掉已用 → 可用变成 ' + (g.cash && g.cash.availableFen) + '（断言 2 会红）');
  });
  // b 撤掉「额度源必须读到」守卫 → 反例 7 变红（没读 millstock 却凭期初 480 万出了现金）
  const noMs = async nf => { const res = {}; for (const n of ['orders', 'plans', 'prices']) res[n] = await src.readAll(n, {}, { maxRows: 100 }); return nf.derive(res, DAY); };
  await mut(SFP, [["!ok('millstock') || ", ""], ["res.millstock.rows.filter(", "((res.millstock || {}).rows || []).filter("]], null, async () => {
    const g = await noMs(load('cloudfunctions/aitrade/source-facts.js'));
    flag(g.cash !== null && !hasCash(g), '17 反证：撤掉额度源守卫 → 没读额度也出现金 ' + J(g.cash) + '（断言 7 会红）');
  });
  // c 坏值当 0 冒充 → 反例 9 变红
  await mut(SFP, "const limit = FB.fundLimitOf(cfg);", "const limit = FB.fundLimitOf(cfg) || 0;", async () => {
    seed(s => { s.millstock = [{ _id: 'CONFIG', fundLimit: 'abc' }]; });
    const g = await derive(load('cloudfunctions/aitrade/source-facts.js'), ['millstock']);
    flag(g.cash && g.cash.limitFen === 0, '18 反证：坏值当 0 → 额度 0 冒充（断言 9 会红）');
  });
  // d 现金数对单位领导放开 → 13 变红
  await mut(path.join(__dirname, '..', 'cloudfunctions/aitrade/view.js'), "availableFen: ['可用现金', 'fen', ['boss']]", "availableFen: ['可用现金', 'fen', ['boss', 'unit', 'sales']]", async () => {
    seed();
    const V2 = load('cloudfunctions/aitrade/view.js');
    const o = V2.projectForActor(actors['单位领导'], an);
    flag(NUM.test(J(o)), '19 反证：现金字段放开给单位领导 → 投影里出现现金数（断言 13 会红）');
  });
  ok(red === 4, '20 反证红数＝4（实际 ' + red + '）');
  console.log(bad ? '\n❌ d2039 有 ' + bad + ' 处不对' : '\n✅ d2039 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
