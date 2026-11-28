// AI 贸易 T04 · 确定性规则（手册 03、04 R01～R11、D09～D11；2026-10-03）
// 纯函数测试：加载实际 rules.js，不重写算法。配置值是 04 §2 的合成启用值，只用于测试。
'use strict';
const path = require('path');
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const R = () => require(path.join(F.FN_DIR, 'rules.js'));
const NOW = '2026-10-03';
const TON = 1000;
const CFG = () => ({ rev: 1, policyVersion: 'fx-1',
  stock: { ageDays: 30, noOutboundDays: 14, minAvailableMilli: 1000 }, market: { lookbackDays: 90, minPriceDays: 10, minTradeRows: 5, lowPercentile: 0.25 },
  replenish: { coverDays: 14, leadDays: 3, safetyMilli: 0 }, business: { targetContributionFenPerTon: 3000, maxCommitmentFen: 50000000, cashReserveFen: 10000000, maxSpecExposureFen: 20000000 } });
const S1 = 'HRB400E|16|12';
function stock(over) { return Object.assign({ specKey: S1, displaySpec: 'HRB400E Φ16×12', availableMilli: 20 * TON, frozenApplicable: false, inTransitMilli: 0, ageBasis: 'accounting_layer', oldestDays: 31 }, over || {}); }
function facts(over) { return Object.assign({ scopeKey: 'role:boss', asOfBJ: NOW, complete: true, stock: [stock()], trades: [], tradesFromDay: '2026-07-05', tradesWindowDays: 90,
  demand: [], quotes: [], saleQuotes: [], market: [], cash: null, signals: [], missing: [] }, over || {}); }
const out = (day, milli, cust) => ({ specKey: S1, day: day, outMilli: milli, returnMilli: 0, customerRef: cust || 'c1', salesUserId: 'S1' });
const typesOf = list => list.map(c => c.type);

T('R01', '老库存：30 天且 14 天无出库触发；29/13 不触发；阈值 null 只观察', async ck => {
  const r = R();
  const hit = r.detectCases(facts({ stock: [stock({ oldestDays: 30 })], trades: [out('2026-09-19', TON)] }), CFG(), NOW).filter(c => c.type === 'OLD_STOCK_SALE');
  ck(hit.length === 1 && hit[0].priorityClass === 'ordinary', '30 天/14 天 → 触发 ordinary');
  ck(r.detectCases(facts({ stock: [stock({ oldestDays: 29 })], trades: [out('2026-09-19', TON)] }), CFG(), NOW).filter(c => c.type === 'OLD_STOCK_SALE').length === 0, '29 天 → 不触发');
  ck(r.detectCases(facts({ stock: [stock({ oldestDays: 30 })], trades: [out('2026-09-20', TON)] }), CFG(), NOW).filter(c => c.type === 'OLD_STOCK_SALE').length === 0, '13 天内有出库 → 不触发');
  const c0 = CFG(); c0.stock.ageDays = null;
  const w = r.detectCases(facts({ stock: [stock({ oldestDays: 99 })] }), c0, NOW).filter(c => c.type === 'OLD_STOCK_SALE');
  ck(w.length === 1 && w[0].priorityClass === 'watch' && w[0].missing.indexOf('CONFIG:stock.ageDays') >= 0, '生产阈值 null → 只 watch 并列配置缺口，不派清库');
  ck(r.detectCases(facts({ stock: [stock({ ageBasis: 'unknown' })] }), CFG(), NOW).filter(c => c.type === 'OLD_STOCK_SALE').length === 0, 'ageBasis unknown 不判老货');
  ck(r.detectCases(facts({ stock: [stock({ availableMilli: 999, oldestDays: 40 })] }), CFG(), NOW).filter(c => c.type === 'OLD_STOCK_SALE').length === 0, '可售不足 minAvailable 不触发');
});

T('R02', '库龄口径显示：账面成本层不称实物批次；新入库不重置旧层', async ck => {
  const r = R();
  const c = r.detectCases(facts({ trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  ck(c && c.triggerFacts.ageLabel === '账面成本层库龄' && c.missing.indexOf('实物批次对应关系未核') >= 0, '标「账面成本层库龄」并写实物对应未核');
  const p = r.detectCases(facts({ stock: [stock({ ageBasis: 'physical_lot' })], trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  ck(p && p.triggerFacts.ageLabel === '实物批次库龄', 'physical_lot → 实物批次库龄');
  ck(c.triggerFacts.oldestDays === 31, '用最老剩余层年龄（输入 oldestDays 原样），不因新入库归零');
});

T('R03', '需求去重：重复询价算一次；已被原计划代表的核实不再加；取消不算', async ck => {
  const r = R();
  const mk = (id, lv, q, over) => Object.assign({ id: id, level: lv, specKey: S1, quantityMilli: q * TON, customerRef: 'c1', salesUserId: 'S1' }, over || {});
  const m = r.matchDemand([stock({ availableMilli: 100 * TON })], [mk('i1', 'inquiry', 5), mk('i2', 'inquiry', 5), mk('i3', 'inquiry', 5), mk('i4', 'inquiry', 5), mk('i5', 'inquiry', 5)], [], null, CFG(), NOW);
  ck(m.length === 1, '同客户同规格询价 5 次只计 1 条（' + m.length + '）');
  const m2 = r.matchDemand([stock({ availableMilli: 100 * TON })], [mk('p1', 'confirmed_order', 10, { planRef: 'PL1' }), mk('v1', 'verified_intent', 10, { planRef: 'PL1' })], [], null, CFG(), NOW);
  ck(m2.length === 1 && m2[0].demandId === 'p1', '核实记录关联已有计划 → 不再额外加');
  const m3 = r.matchDemand([stock()], [mk('c1', 'confirmed_order', 10, { cancelled: true }), mk('d1', 'confirmed_order', 10, { deliveredMilli: 10 * TON })], [], null, CFG(), NOW);
  ck(m3.length === 0, '取消/已交付不再形成需求');
  const m4 = r.matchDemand([stock()], [mk('s1', 'verified_intent', 10, { customerRef: 'c9' }), mk('s2', 'verified_intent', 10, { customerRef: 'c9' })], [], null, CFG(), NOW);
  ck(m4.length === 2 && m4.every(x => x.possibleDuplicate), '无关联编号的相似需求标可能重复，不自动合并');
  const m5 = r.matchDemand([stock()], [mk('n1', 'confirmed_order', 10, { noNeedUntil: '2026-10-10' })], [], null, CFG(), NOW);
  ck(m5.length === 0, '客户暂缓未到期 → 不再推同条件');
});

T('R04', '补货缺口：可售 20＋在途 10，确认 40，历史 30，安全 0 → target 40、gap 10；不是 40+30', async ck => {
  const r = R();
  const f = facts({ stock: [stock({ inTransitMilli: 10 * TON })], tradesWindowDays: 17, tradesFromDay: '2026-09-16',
    trades: [out('2026-09-17', 6 * TON), out('2026-09-20', 6 * TON), out('2026-09-24', 6 * TON), out('2026-09-28', 6 * TON), out('2026-10-01', 6 * TON)],
    demand: [{ id: 'd', level: 'confirmed_order', specKey: S1, quantityMilli: 40 * TON, customerRef: 'c1', salesUserId: 'S1' }] });
  const m = r.matchDemand(f.stock, f.demand, f.trades, null, CFG(), NOW);
  const g = r.replenishGap(S1, f.stock[0], m, f, CFG(), NOW);
  ck(g.confirmedUncoveredMilli === 40 * TON && g.forecastNeedMilli === 30 * TON, 'confirmed 40t，forecast 30t');
  ck(g.targetNeedMilli === 40 * TON && g.gapMilli === 10 * TON, 'target=max(40,30)=40t；gap=' + g.gapMilli + '（10t）');
  const c = r.detectCases(f, CFG(), NOW).find(x => x.type === 'REPLENISH_GAP');
  ck(c && c.missing.indexOf('cash') >= 0 && c.requiredChecks[0].indexOf('核实补货') >= 0, '资金/费用未齐 → 建议核实补货，不宣称确定可采购吨数');
});

T('R05', '历史日均分母是完整观察区间（90 天只有 10 天有销量仍除 90）', async ck => {
  const r = R();
  const tr = []; for (let i = 0; i < 10; i++) tr.push(out('2026-09-' + String(10 + i), 9 * TON));
  const f = facts({ trades: tr, stock: [stock({ availableMilli: 0 })] });
  const g = r.replenishGap(S1, f.stock[0], [], f, CFG(), NOW);
  ck(g.forecastNeedMilli === Math.floor(90 * TON * 17 / 90), '90t/90 天×17 天＝' + g.forecastNeedMilli + '（不是按 10 天除）');
  const f2 = facts({ trades: tr.slice(0, 3), stock: [stock({ availableMilli: 0 })] });
  const g2 = r.replenishGap(S1, f2.stock[0], [], f2, CFG(), NOW);
  ck(g2.forecastNeedMilli === null && g2.missing.indexOf('forecast_insufficient') >= 0, '成交行不足 minTradeRows → 不外推，只剩 confirmedUncovered 和核实');
});

T('R06', '有需求没报价 → 物采核实；有报价没需求 → sales 核实；无资金不出可采购', async ck => {
  const r = R();
  const dm = { id: 'd1', level: 'confirmed_order', specKey: S1, quantityMilli: 50 * TON, customerRef: 'c1', salesUserId: 'S1' };
  const a = r.detectCases(facts({ demand: [dm] }), CFG(), NOW).find(c => c.type === 'QUICK_TRADE');
  ck(a && a.needs.some(n => n.role === 'purchase') && a.missing.indexOf('quote') >= 0 && a.missing.indexOf('cash') >= 0, '无报价发物采，缺 quote/cash 列明');
  const b = r.detectCases(facts({ stock: [], quotes: [{ id: 'q1', specKey: S1, priceFenPerTon: 300000, valid: true }] }), CFG(), NOW).find(c => c.type === 'QUICK_TRADE');
  ck(b && b.needs.some(n => n.role === 'sales') && b.missing.indexOf('demand') >= 0, '有报价无需求发 sales 核实');
  const sc = await r.evaluateCase(a, facts({ demand: [dm] }), CFG(), null, NOW);
  ck(sc.scenarios.length === 3 && sc.scenarios[1].contributionFen === null, '三个方案在，缺报价则收益 null，不出确定数');
});

T('R07', '价格低位只观察；样本不足说缺口；低位线=升序 ceil(p*N)-1', async ck => {
  const r = R();
  const series = []; for (let i = 0; i < 12; i++) series.push({ day: '2026-09-' + String(10 + i), priceFenPerTon: 400000 - i * 1000 });
  const L = r.lowLine(series, CFG(), NOW);
  ck(L.n === 12 && L.line === 391000 + 0 && L.current === 389000, '12 个价：位置 ceil(3)-1=2 → ' + L.line);
  const c = r.detectCases(facts({ market: [{ specKey: S1, series: series }] }), CFG(), NOW).find(x => x.type === 'HOLD_OPPORTUNITY');
  ck(c && c.priorityClass === 'watch' && c.needs.every(n => n.taskKind === 'decide'), '当前≤低位线 → HOLD_OPPORTUNITY 且只是观察');
  const hs = JSON.stringify(await r.buildScenarios(c, facts({ market: [{ specKey: S1, series: series }] }), CFG(), null, NOW, []));
  const pos = x => x.replace(/不自动采购/g, '');       // 「观察，不自动采购」是否定句，允许；肯定式「自动采购」不许
  ck(JSON.stringify(c).indexOf('上涨') < 0 && pos(JSON.stringify(c)).indexOf('自动采购') < 0 && hs.indexOf('上涨') < 0 && pos(hs).indexOf('自动采购') < 0, '不输出上涨判断、不写肯定式自动采购（含情景输出）');
  const L2 = r.lowLine(series.slice(0, 5), CFG(), NOW);
  ck(L2.line === null && L2.missing.indexOf('price_samples') >= 0, '样本 5<10 → 数据不足');
  const dup = series.concat(series);       // 同日重复不当样本
  ck(r.lowLine(dup, CFG(), NOW).n === 12, '同日重复按日期去重');
  const hi = series.map(p => Object.assign({}, p, { priceFenPerTon: 500000 })); hi[11].priceFenPerTon = 600000;
  ck(!r.detectCases(facts({ market: [{ specKey: S1, series: hi }] }), CFG(), NOW).some(x => x.type === 'HOLD_OPPORTUNITY' && !x.missing.length), '当前价高于低位线 → 不触发');
});

T('R08', '囤货方案：卖 40 吨、未卖 60 吨——只算 40 吨收入，60 吨参考值单列', async ck => {
  const r = R();
  const c = { type: 'HOLD_OPPORTUNITY', scopeKey: 'role:boss', specKey: S1, primaryBusinessRef: null, triggerFacts: {}, requiredChecks: [], missing: [], priorityClass: 'watch', needs: [] };
  const f = facts({ scenarioInputs: [{ specKey: S1, label: 'base', source: '领导手填', by: 'B0', day: NOW, buyPriceFenPerTon: 300000, quantityMilli: 100 * TON, soldMilli: 40 * TON, salePriceFenPerTon: 320000, holdDays: 10 }] });
  const s = (await r.buildScenarios(c, f, CFG(), null, NOW))[0];
  ck(s.saleFen === 12800000 && s.costFen === 12000000 && s.grossFen === 800000, '收入只算 40t=' + s.saleFen + '，成本只结转 40t');
  ck(s.referenceValueFen === 19200000 && s.remainingMilli === 60 * TON, '未卖 60t 参考估值单列 ' + s.referenceValueFen);
  const bad = (await r.buildScenarios(c, facts({ scenarioInputs: [{ specKey: S1, label: 'x', buyPriceFenPerTon: 1, quantityMilli: 1000, soldMilli: 0, salePriceFenPerTon: 1 }] }), CFG(), null, NOW));
  ck(bad.length === 0, '手填情景无来源人/日期 → 不采信');
});

T('R09', '销售与继续持有：累计与增量分列，缺 FIFO 则待核', async ck => {
  const r = R();
  const calls = [];
  const fake = { preview: async a => { calls.push(a); const h = a.holdUntil > 0; return { ready: true, saleFen: 6400000, cogsFen: 6000000, grossFen: 400000, fundingFen: h ? r.fundingOf(a.quantityMilli, a.holdUntil) : 0, knownOtherCostFen: 0, contributionFen: 400000 - (h ? r.fundingOf(a.quantityMilli, a.holdUntil) : 0), costStatus: 'settled' }; } };
  const cfg = CFG(); cfg.stock.holdDays = 14;
  const f = facts({ saleQuotes: [{ specKey: S1, priceFenPerTon: 320000, source: '销售报价', day: NOW }] });
  const c = r.detectCases(facts({ trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  const sc = await r.buildScenarios(c, f, cfg, fake, NOW);
  const hold = sc.find(s => s.id === 'hold');
  ck(sc.map(s => s.id).join() === 'sell_now,sell_alt,hold', '固定三方案');
  const fx = r.fundingOf(calls.find(a => a.holdUntil > 0).quantityMilli, 14);       // 用真实资金成本函数算期望，不手填数
  ck(fx > 0 && hold.cumulativeContributionFen === 400000 - fx && hold.incrementalContributionFen === -fx, '累计 ' + hold.cumulativeContributionFen + ' 与增量 ' + hold.incrementalContributionFen + ' 分列');
  const nofifo = await r.buildScenarios(c, f, cfg, null, NOW);
  ck(nofifo[0].contributionFen === null && nofifo[0].missing.indexOf('FIFO_NOT_READY') >= 0, '无 FIFO 引擎 → 收益待核，不顶替');
  const noq = await r.buildScenarios(c, facts(), cfg, fake, NOW);
  ck(noq[0].contributionFen === null && noq[0].missing.indexOf('saleQuote') >= 0, '无真实成交报价 → 只出待核报价');
});

T('R10', '资金组合：现金保留、单规格敞口、总承诺约束；悲观损失不被乐观掩盖；缺资金不出确定数', async ck => {
  const r = R();
  const mkA = (key, spec, cost, contrib, conf) => ({ type: 'QUICK_TRADE', caseKey: key, specKey: spec, confirmedDemand: conf, scenarios: [{ id: 'none' }, { id: 'confirmed', costFen: cost, contributionFen: contrib }, { id: 'staged', costFen: Math.floor(cost / 3), contributionFen: contrib }] });
  const analyses = [mkA('a', 'S-A', 20000000, 500000, true), mkA('b', 'S-B', 30000000, -400000, true), mkA('c', 'S-C', 9000000, 100000, false)];
  const cash = { type: 'CASH_REVIEW', scopeKey: 'role:boss', specKey: null, triggerFacts: {}, missing: [], requiredChecks: [], needs: [] };
  const sc = await r.buildScenarios(cash, facts({ cash: { availableFen: 60000000 } }), CFG(), null, NOW, analyses);
  const cf = sc.find(s => s.id === 'confirmed_first');
  ck(sc.length === 3 && sc[0].id === 'none' && sc[0].commitmentFen === 0, '三个组合，含不采购');
  ck(cf.commitmentFen === 20000000 && cf.picked.join() === 'a', '总承诺上限 5000 万，b 放不下被跳过：承诺 ' + cf.commitmentFen);
  const cw = sc.find(s => s.id === 'confirmed_plus_watch');
  ck(cw.commitmentFen <= 50000000 - 0 && cw.downsideFen === 0, '加观察后承诺不超限，downside=' + cw.downsideFen + '（只累加不利一侧）');
  const none = await r.buildScenarios(cash, facts({ cash: null }), CFG(), null, NOW, analyses);
  ck(none[1].missing.indexOf('cash') >= 0 && (none[1].commitmentFen === undefined || none[1].commitmentFen === null), '缺资金 → 标缺口，不出可用资金/还能买多少');
});

T('R10b', '组合三方案受同一约束：现金保留、单规格敞口、总承诺都卡；同规格共同下跌的损失逐项累加，乐观收益不抵', async ck => {
  const r = R();
  const mkA = (key, spec, cost, contrib, conf) => ({ type: 'QUICK_TRADE', caseKey: key, specKey: spec, confirmedDemand: conf, scenarios: [{ id: 'none' }, { id: 'confirmed', costFen: cost, contributionFen: contrib }, { id: 'staged', costFen: Math.floor(cost / 3), contributionFen: contrib }] });
  const cash = { type: 'CASH_REVIEW', scopeKey: 'role:boss', specKey: null, triggerFacts: {}, missing: [], requiredChecks: [], needs: [] };
  const run = (avail, analyses, cfgOver) => { const c = CFG(); Object.assign(c.business, cfgOver || {}); return r.buildScenarios(cash, facts({ cash: { availableFen: avail } }), c, null, NOW, analyses); };
  const get = (sc, id) => sc.find(s => s.id === id);
  // 现金保留：可用 2500 万、保留 1000 万 → 只剩 1500 万，2000 万放不下；三方案都不超
  let sc = await run(25000000, [mkA('a', 'S-A', 20000000, 500000, true), mkA('w', 'S-W', 9000000, 100000, false)]);
  ck(get(sc, 'confirmed_first').commitmentFen === 0 && get(sc, 'confirmed_first').picked.length === 0, '现金保留卡住：确认订单优先承诺 0（' + get(sc, 'confirmed_first').commitmentFen + '）');
  ck(get(sc, 'confirmed_plus_watch').commitmentFen === 3000000 && get(sc, 'confirmed_plus_watch').commitmentFen <= 25000000 - 10000000, '加观察只放得下小量 300 万：' + get(sc, 'confirmed_plus_watch').commitmentFen);
  ck(get(sc, 'none').commitmentFen === 0, '不采购始终可选，承诺 0');
  // 单规格敞口：同规格两单，合计超 2000 万 → 第二单被跳过
  sc = await run(90000000, [mkA('a1', 'S-A', 15000000, -200000, true), mkA('a2', 'S-A', 10000000, -300000, true)], { maxCommitmentFen: 90000000 });
  ck(get(sc, 'confirmed_first').picked.join() === 'a1' && get(sc, 'confirmed_first').commitmentFen === 15000000, '同规格敞口 2000 万：第二单跳过（' + get(sc, 'confirmed_first').picked + '）');
  // 总承诺：不同规格合计超 5000 万 → 超的被跳过
  sc = await run(90000000, [mkA('x', 'S-X', 20000000, 10, true), mkA('y', 'S-Y', 20000000, 10, true), mkA('z', 'S-Z', 20000000, 10, true)]);
  ck(get(sc, 'confirmed_first').commitmentFen === 40000000 && get(sc, 'confirmed_first').picked.length === 2, '总承诺 5000 万：最多两单 4000 万（' + get(sc, 'confirmed_first').commitmentFen + '）');
  // 共同下跌：三个不同规格都亏，另有一个乐观盈利 → 悲观损失按亏损项累加，盈利不抵
  sc = await run(90000000, [mkA('p', 'S-P', 10000000, -400000, true), mkA('q', 'S-Q', 10000000, -300000, true), mkA('g', 'S-G', 10000000, 900000, true)], { maxCommitmentFen: 90000000 });
  ck(get(sc, 'confirmed_first').downsideFen === -700000, '共同下跌损失 −70 万，不被 +90 万抵成盈利：' + get(sc, 'confirmed_first').downsideFen);
  ck(get(sc, 'confirmed_plus_watch').downsideFen <= get(sc, 'confirmed_first').downsideFen, '加观察后悲观损失不会比不加更小');
});

T('T04-R11', '缺负责人待分派；不凭模型编客户；读取故障给运维', async ck => {
  const r = R();
  const old = r.detectCases(facts({ trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  ck(old.needs.length === 1 && old.needs[0].role === 'boss' && old.requiredChecks.indexOf('安排销售核实销路') >= 0 && !old.hasClue, '无客户线索 → 给领导「安排销售核实」，不群发、不生成客户');
  const rc = require(path.join(F.FN_DIR, 'recipients.js')).resolve(old.needs, { responsibility: { companyDeciders: [] } }, []);
  ck(rc.length === 1 && rc[0].userId === null, '责任人缺失 → 待分派（userId null）');
  const sf = r.detectCases(facts({ missing: [{ source: 'orders', code: 'SOURCE_READ_FAILED', required: true }, { source: 'stock', code: 'DEPENDENCY_BLOCKED' }] }), CFG(), NOW).filter(c => c.type === 'SYSTEM_FAILURE');
  ck(sf.length === 1 && sf[0].scopeKey === 'role:admin' && sf[0].priorityClass === 'important' && sf[0].needs[0].role === 'admin', '读取故障 → 只给运维一条 SYSTEM_FAILURE，依赖未就绪不算故障');
});

T('D09', '资金成本：80 吨×14 天×0.45 元＝50400 分；非法值 null', async ck => {
  const r = R();
  ck(r.fundingOf(80 * TON, 14) === 50400, '80t×14d=' + r.fundingOf(80 * TON, 14));
  ck(r.fundingOf(80 * TON, -1) === null && r.fundingOf(80 * TON, NaN) === null && r.fundingOf(NaN, 14) === null && r.fundingOf(Infinity, 1) === null, '非法 → null，不出 NaN/0');
});

T('T04-D10', '采购样例：10 吨 3000→3100 持 14 天：毛利 100000、资金 6300、扣已知费用后收益 93700；最高采购价 306370', async ck => {
  const r = R();
  const p = r.purchasePlan(10 * TON, 310000, 300000, 14, 0, 3000);
  ck(p.saleFen === 3100000 && p.costFen === 3000000 && p.grossFen === 100000, '销售/采购/毛利');
  ck(p.fundingFen === 6300 && p.contributionFen === 93700, '资金 6300，扣已知费用后收益 93700');
  ck(p.maxBuyPriceFenPerTon === 306370, '目标 30 元/吨 → 最高采购价 ' + p.maxBuyPriceFenPerTon);
  const q = r.purchasePlan(10 * TON, 310000, 300000, 14, null, 3000);
  ck(q.contributionFen === null && q.maxBuyPriceFenPerTon === null && q.missing.indexOf('otherCost') >= 0, '其他费用未核 → 收益 null，不称净利润，也不给最高价');
});

T('D11', '非法输入不出 NaN/Infinity/假 0', async ck => {
  const r = R();
  ['', 'x', NaN, Infinity, -1, 0, null].forEach(v => {
    const p = r.purchasePlan(10 * TON, v, 300000, 14, 0, 3000);
    ck(p.saleFen === null && p.contributionFen === null && p.maxBuyPriceFenPerTon === null, '售价 ' + String(v) + ' → null');
  });
  const z = r.purchasePlan(0, 310000, 300000, 14, 0, 3000);
  ck(z.saleFen === null && z.missing.indexOf('quantity') >= 0, '吨数 0 → 不出价');
  ck(r.moneyOf(Number.MAX_SAFE_INTEGER, 1e12) === null, '溢出 → null');
});

T('D13', '冻结适用但读不到 → 缺口，不当 0；锁货不进可售', async ck => {
  const r = R();
  const c = r.detectCases(facts({ stock: [stock({ frozenApplicable: true, frozenMilli: null, oldestDays: 40 })], trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  ck(c.priorityClass === 'watch' && c.missing.indexOf('frozen') >= 0, 'frozenApplicable:true 且无冻结量 → watch＋缺口');
  const c2 = r.detectCases(facts({ stock: [stock({ frozenApplicable: true, frozenMilli: 0, oldestDays: 40, availableMilli: 500 })], trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE' && x.priorityClass === 'ordinary');
  ck(!c2, '可售量(已扣锁/冻)不足时不推荐');
});

T('T04-S01', '排序与稳定：同级按期限、确认需求、影响金额、未知置后；material 不随天数变', async ck => {
  const r = R();
  const mk = (k, over) => Object.assign({ caseKey: k, priorityClass: 'ordinary', deadline: null, confirmedDemand: false, impactFen: null, waitingDays: 0 }, over);
  const rk = r.rankCases([mk('z'), mk('a', { impactFen: 100 }), mk('b', { impactFen: 900 }), mk('c', { confirmedDemand: true }), mk('d', { deadline: '2026-10-05' }), mk('e', { deadline: '2026-10-04' }), mk('w', { priorityClass: 'watch', impactFen: 99999 }), mk('i', { priorityClass: 'important' })]);
  ck(rk.map(x => x.caseKey).join() === 'i,e,d,c,b,a,z,w', '排序：' + rk.map(x => x.caseKey).join());
  const c = r.detectCases(facts({ trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  const a1 = await r.evaluateCase(c, facts(), CFG(), null, NOW);
  const c2 = r.detectCases(facts({ stock: [stock({ oldestDays: 45 })], trades: [out('2026-09-01', TON)] }), CFG(), NOW).find(x => x.type === 'OLD_STOCK_SALE');
  const a2 = await r.evaluateCase(c2, facts(), CFG(), null, '2026-10-04');
  ck(JSON.stringify(a1.material) === JSON.stringify(a2.material), '只是天数变化 → material 相同，不产新版本');
  ck(a1.caseKey && a1.ownerScope === 'company' && a1.policyVersion === 'fx-1', '分析带 caseKey/ownerScope/policyVersion，可直接交 upsertCase');
});

T('T04-S02', '分析可直接落库：analyze → upsertCase 同事件两遍不增版本', async ck => {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef'; F.tradeOn({});
  const r = R(), store = require(path.join(F.FN_DIR, 'store.js'));
  const f = facts({ trades: [out('2026-09-01', TON)] });
  const list = await r.analyze(f, CFG(), null, NOW);
  ck(list.length >= 1 && list.every(a => ['important', 'ordinary', 'watch'].indexOf(a.priorityClass) >= 0), '产出 ' + list.length + ' 条分析');
  const cfg = F.S.ai_trade_config.find(d => d._id === 'CONFIG');
  const a = list.find(x => x.type === 'OLD_STOCK_SALE');
  const u1 = await store.upsertCase(a, { cfg: cfg, users: F.S.users });
  const u2 = await store.upsertCase((await r.analyze(f, CFG(), null, '2026-10-04')).find(x => x.type === 'OLD_STOCK_SALE'), { cfg: cfg, users: F.S.users });
  ck(u1.created === true && u2.unchanged === true && (F.S.ai_trade_versions || []).length === 1, '次日再扫：unchanged，版本数 ' + (F.S.ai_trade_versions || []).length);
});


// ───── 2026-10-04 审核返修（T04 返修单 必改 2）
T('T04-D12', '日龄按北京时间：UTC 17:00 已是北京次日；非交易日指导价写来源日', async ck => {
  const r = R();
  const ser = []; for (let i = 0; i < 12; i++) ser.push({ day: '2026-09-' + String(10 + i), priceFenPerTon: 400000 - i * 1000 });
  const L = r.lowLine(ser, CFG(), '2026-10-03T17:00:00Z');           // 北京已是 10-04
  ck(L.currentDay === '2026-09-21' && L.current === 389000, '指导价来源日 ' + L.currentDay + '（周末/节假日沿用上一价，写明来源日）');
  const edge = r.lowLine([{ day: '2026-10-03T17:30:00Z', priceFenPerTon: 100 }].concat(ser), CFG(), '2026-10-03');
  ck(edge.currentDay === '2026-09-21', 'UTC 17:30 属北京 10-04，晚于「今天」10-03 → 不计入');
  const c = r.detectCases(facts({ market: [{ specKey: S1, series: ser }] }), CFG(), NOW).find(x => x.type === 'HOLD_OPPORTUNITY');
  ck(c && c.triggerFacts.priceSourceDay === '2026-09-21', '案例触发事实带 priceSourceDay');
  const a = r.detectCases(facts({ stock: [stock({ oldestDays: 30 })], trades: [out('2026-09-19T16:30:00Z', TON)] }), CFG(), '2026-10-03T01:00:00Z').filter(x => x.type === 'OLD_STOCK_SALE');
  ck(a.length === 0, '出库 09-19T16:30Z＝北京 09-20 → 距 10-03 仅 13 天 → 不触发（若按 UTC 日算会是 14 天误触发）');
});

T('T04-D12b', '同一时刻在 UTC−8/+8/+12 三种设备时区下，北京日龄一致', async ck => {
  const r = R(), saved = process.env.TZ, res = {};
  const ser = []; for (let i = 0; i < 12; i++) ser.push({ day: '2026-09-' + String(10 + i), priceFenPerTon: 400000 - i * 1000 });
  try {
    for (const tz of ['America/Los_Angeles', 'Asia/Shanghai', 'Pacific/Fiji']) {        // 十月初：洛杉矶 UTC−7/−8、上海 +8、斐济 +12
      process.env.TZ = tz;
      const L = r.lowLine(ser, CFG(), '2026-10-03T17:00:00Z');
      const d = r.detectCases(facts({ stock: [stock({ oldestDays: 30 })], trades: [out('2026-09-19T16:30:00Z', TON)] }), CFG(), '2026-10-03T01:00:00Z').filter(x => x.type === 'OLD_STOCK_SALE').length;
      res[tz] = JSON.stringify([L.currentDay, L.current, d]);
    }
  } finally { if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved; }
  const v = Object.keys(res).map(k => res[k]);
  ck(v.length === 3 && v[0] === v[1] && v[1] === v[2], '三档时区结果一致：' + JSON.stringify(res));
  ck(v[0] === JSON.stringify(['2026-09-21', 389000, 0]), '绝对值：序列末日 2026-09-21、现价 389000、案例数 0：' + v[0]);
});

T('T04-D13b', '在途读不到不出确定缺口；锁货后详情更新、案例不自行释放', async ck => {
  const r = R(), store = require(path.join(F.FN_DIR, 'store.js'));
  const tr = []; for (let i = 0; i < 10; i++) tr.push(out('2026-09-' + String(10 + i), 9 * TON));
  const f = facts({ trades: tr, stock: [stock({ availableMilli: 0, inTransitMilli: null, stockoutReason: '正常无货' })] });
  const g = r.replenishGap(S1, f.stock[0], [], f, CFG(), NOW);
  ck(g.gapMilli === null && g.missing.indexOf('inbound') >= 0, '在途为 null → gap null＋缺口 inbound，不当 0 去算');
  ck(!r.detectCases(f, CFG(), NOW).some(x => x.type === 'REPLENISH_GAP'), '不出补货案例（不给确定承诺）');
  F.fresh(); const cfg = F.S.ai_trade_config[0];
  const base = { stock: [stock({ oldestDays: 40, availableMilli: 20 * TON })], trades: [out('2026-09-01', TON)] };
  const one = async fx => (await require(path.join(F.FN_DIR, 'rules.js')).analyze(fx, CFG(), null, NOW)).find(x => x.type === 'OLD_STOCK_SALE');
  const u1 = await store.upsertCase(await one(facts(base)), { cfg: cfg, users: F.S.users });
  const locked = Object.assign({}, base, { stock: [stock({ oldestDays: 40, availableMilli: 12 * TON })] });
  const u2 = await store.upsertCase(await one(facts(locked)), { cfg: cfg, users: F.S.users });
  const cs = F.S.ai_trade_cases[0];
  ck(u1.created === true && u2.version === 2 && F.S.ai_trade_versions.length === 2, '锁货后可售变化 → 新版本（详情更新）');
  // 在途有具体数值：缺口是数，但不把在途算进可售，也不出「可承诺」类字段
  const tr2 = []; for (let i = 0; i < 10; i++) tr2.push(out('2026-09-' + String(10 + i), 9 * TON));
  const f2 = facts({ trades: tr2, stock: [stock({ availableMilli: 0, inTransitMilli: 10 * TON, stockoutReason: '正常无货' })] });
  const g2 = r.replenishGap(S1, f2.stock[0], [], f2, CFG(), NOW);
  ck(typeof g2.gapMilli === 'number' && g2.availableMilli === 0 && g2.inboundMilli === 10 * TON, '在途 10 吨：可售仍是 0、在途单列，不合并成可售：' + JSON.stringify([g2.gapMilli, g2.availableMilli, g2.inboundMilli]));
  const rc = r.detectCases(f2, CFG(), NOW).find(x => x.type === 'REPLENISH_GAP');
  const dump = JSON.stringify(rc || {});
  ck(!!rc && (rc.triggerFacts.availableMilli === 0 && !/commit|promise|可承诺|保证到货|确定可售/.test(dump)), '补货案例不含承诺类字段，可售不含在途');
  // 锁货记录：我们不写它——前后逐字相同
  F.S.stock_locks = [{ _id: 'LK1', specKey: S1, milli: 8 * TON, state: 'locked', owner: 'S1' }];
  const before = JSON.stringify(F.S.stock_locks);
  await store.upsertCase(await one(facts(locked)), { cfg: cfg, users: F.S.users });
  await store.upsertCase(await one(facts(base)), { cfg: cfg, users: F.S.users });
  ck(JSON.stringify(F.S.stock_locks) === before, '锁货记录本身没有被释放或改动');
  ck(cs.state === 'open' && F.S.ai_trade_tasks.every(t => t.state !== 'closed' && t.state !== 'expired' && t.state !== 'invalid'), '案例与任务仍开着，规则不自行释放或关闭');
});

T('T04-R05b', '缺货原因没记的，不判低需求', async ck => {
  const r = R();
  const f = (over) => facts({ trades: [out('2026-09-10', TON)], stock: [stock(Object.assign({ availableMilli: 0 }, over))] });
  const g = r.replenishGap(S1, f().stock[0], [], f(), CFG(), NOW);
  ck(g.lowDemand === null && g.missing.indexOf('stockout_reason') >= 0, '库存 0 且无缺货原因 → lowDemand null＋缺口 stockout_reason');
  const g2 = r.replenishGap(S1, f({ stockoutDays: 20 }).stock[0], [], f(), CFG(), NOW);
  ck(g2.lowDemand === null, '标了缺货天数无原因 → 同样不判');
  const g3 = r.replenishGap(S1, f({ stockoutReason: '供应商断货' }).stock[0], [], f(), CFG(), NOW);
  ck(g3.missing.indexOf('stockout_reason') < 0 && g3.lowDemand === null, '记了原因 → 不再缺该项；成交行不足、预测算不出 → lowDemand 明确是 null（不是 false 也不是 true）');
  // 2026-10-04 审核返修：口径收紧——原先预测算不出也返回 false，等于说「不是低需求」；手册 03:64 要求不把低销量等同低需求，改成 null
  const many = []; for (let i = 0; i < 10; i++) many.push(out('2026-09-' + String(10 + i), TON));
  const g4 = r.replenishGap(S1, stock({ availableMilli: 0, stockoutReason: '供应商断货' }), [], facts({ trades: many }), CFG(), NOW);
  ck(g4.lowDemand === false, '预测有量(>0) → 明确 false');
  const g5 = r.replenishGap(S1, stock({ availableMilli: 0, stockoutReason: '供应商断货' }), [], facts({ trades: many.map(t => Object.assign({}, t, { day: '2025-01-01' })) }), CFG(), NOW);
  ck(g5.lowDemand === true && g5.forecastNeedMilli === 0, '窗口内无量 → 明确 true、预测 0（不是 false）：' + g5.lowDemand + '/' + g5.forecastNeedMilli);
});

T('T04-R03b', '需求已被覆盖的不再新增采购需求', async ck => {
  const r = R();
  const dm = (cov) => ({ id: 'o1', level: 'confirmed_order', specKey: S1, quantityMilli: 10 * TON, coveredMilli: cov, customerRef: 'c1', salesUserId: 'S1' });
  const base = stock({ availableMilli: 0, inTransitMilli: 0 });
  const buy = list => r.detectCases(facts({ stock: [base], demand: list }), CFG(), NOW).filter(x => x.type === 'QUICK_TRADE' || x.type === 'REPLENISH_GAP');
  ck(buy([dm(10 * TON)]).length === 0, '已全覆盖 → 无采购类案例');
  ck(buy([dm(4 * TON)]).length > 0, '覆盖一部分 → 仍按未覆盖部分');
  const m = r.matchDemand([base], [dm(4 * TON)], [], null, CFG(), NOW);
  ck(m.length === 1 && m[0].uncoveredMilli === 6 * TON && m[0].shortMilli === 6 * TON && m[0].coveredMilli === 4 * TON, '部分覆盖：未覆盖量恰为 6 吨（10−4），不是「有就行」：' + JSON.stringify(m[0] && [m[0].uncoveredMilli, m[0].shortMilli]));
  const inq = i => ({ id: 'q' + i, level: 'inquiry', specKey: S1, quantityMilli: 5 * TON, customerRef: 'c1', salesUserId: 'S1' });
  const m5 = r.matchDemand([base], [1, 2, 3, 4, 5].map(inq), [], null, CFG(), NOW);
  ck(m5.length === 1 && m5[0].currentNeedMilli === 5 * TON, '重复询价 5 次只计一次：需求量 5 吨而不是 25 吨：' + (m5[0] && m5[0].currentNeedMilli));
  ck(r.matchDemand([base], [Object.assign(dm(0), { cancelled: true })], [], null, CFG(), NOW).length === 0, '已取消的不计');
  ck(r.matchDemand([base], [Object.assign(dm(0), { deliveredMilli: 10 * TON })], [], null, CFG(), NOW).length === 0, '已交付的不计');
  const part = r.matchDemand([base], [Object.assign(dm(0), { deliveredMilli: 3 * TON })], [], null, CFG(), NOW);
  ck(part.length === 1 && part[0].currentNeedMilli === 7 * TON, '部分交付：只计剩余 7 吨');
});

T('T04-SIG', '信号收件岗白名单：boss 不走核实；guest 只收计划求助且必须带本人与公司', async ck => {
  const r = R();
  const sig = o => Object.assign({ type: 'MATERIALS_CHECK', ref: 'm1', specKey: S1 }, o);
  const USERS = { 'U-G1a': { companyKey: 'co-g1' }, 'U-G2a': { companyKey: 'co-g2' } };
  const PLANS = [{ id: 'm1', companyKey: 'co-g1' }, { id: 'm2', companyKey: 'co-g2' }];   // 口径变化：客户信号现在还要核对计划单属于该公司，夹具补 plans
  const n = list => r.detectCases(facts({ signals: list, users: USERS, plans: PLANS }), CFG(), NOW).filter(x => ['PLAN_CHANGE', 'MATERIALS_CHECK', 'CUSTOMER_PLAN_HELP', 'STOCK_CHECK'].indexOf(x.type) >= 0).length;
  ck(n([sig({ role: 'boss' })]) === 0 && n([sig({ role: 'guest', ownerUserId: 'U-G1a', companyKey: 'co-g1' })]) === 0, 'boss/guest 不能收材料核实');
  ck(n([sig({ type: 'CUSTOMER_PLAN_HELP', role: 'guest' })]) === 0, '客户求助缺本人与公司 → 丢弃');
  ck(n([sig({ type: 'CUSTOMER_PLAN_HELP', role: 'guest', ownerUserId: 'U-G1a', companyKey: 'co-g1' })]) === 1, '带本人与公司 → 通过');
  // 跨公司伪造：A 客户的信号声称属于 B 公司 → 丢弃；合法的信号范围强制为 co:<公司>，不认自带 scopeKey
  const fake = { type: 'CUSTOMER_PLAN_HELP', role: 'guest', ownerUserId: 'U-G1a', companyKey: 'co-g2', scopeKey: 'co:co-g2', ref: 'm1' };
  ck(n([fake]) === 0, '客户 A 的信号挂到 B 公司 → 丢弃');
  ck(n([Object.assign({}, fake, { companyKey: 'co-g1' })]) === 1, '同一个人、公司键一致 → 通过');
  const ok = r.detectCases(facts({ signals: [Object.assign({}, fake, { companyKey: 'co-g1', scopeKey: 'role:boss' })], users: USERS, plans: PLANS }), CFG(), NOW).find(x => x.type === 'CUSTOMER_PLAN_HELP');
  ck(ok && ok.scopeKey === 'co:co-g1' && ok.companyKey === 'co-g1' && ok.triggerFacts.companyKey === 'co-g1', '自带 scopeKey 被忽略，强制 co:co-g1，并写入 companyKey');
  // 返修五：信号自带的核对项在规则入口就只留固定词表，自由文字（含客户甲手机号之类）进不了案例
  const ckd = r.detectCases(facts({ signals: [Object.assign({}, fake, { companyKey: 'co-g1', checks: ['核对单据数量', '客户甲的手机号13800000000', { x: 1 }, '核对申请状态'] })], users: USERS, plans: PLANS }), CFG(), NOW).find(x => x.type === 'CUSTOMER_PLAN_HELP');
  ck(ckd && JSON.stringify(ckd.requiredChecks) === JSON.stringify(['核对单据数量', '核对申请状态']), '入口过滤：requiredChecks 只留词表内：' + JSON.stringify(ckd && ckd.requiredChecks));
  ck(n([Object.assign({}, fake, { companyKey: 'co-g1', ownerUserId: 'U-nobody' })]) === 0, '用户表里查不到本人 → 丢弃');
  ck(n([Object.assign({}, fake, { ownerUserId: '__proto__', companyKey: 'co-g1' })]) === 0, '原型链键不能冒充用户');
  ck(n([Object.assign({}, fake, { companyKey: 'co-g1', ref: 'm2' })]) === 0, '计划单属于别的公司 → 丢弃（反证：m1 属于本公司时通过）');
  ck(n([Object.assign({}, fake, { companyKey: 'co-g1', ref: 'nope' })]) === 0 && n([Object.assign({}, fake, { companyKey: 'co-g1', ref: '__proto__' })]) === 0, '计划单不存在／原型链键 → 丢弃');
  // 返修四：facts.plans 给数组时建成以字符串单号为键的 map；ref='0' 不能命中数组下标，对象原型键也不行
  const arrPlans = [{ _id: 'm1', companyKey: 'co-g1' }, { _id: 'm2', companyKey: 'co-g2' }];
  const na = ref => r.detectCases(facts({ signals: [Object.assign({}, fake, { companyKey: 'co-g1', ref: ref })], users: USERS, plans: arrPlans }), CFG(), NOW).filter(x => x.type === 'CUSTOMER_PLAN_HELP').length;
  ck(na('m1') === 1 && na('m2') === 0, '数组形 plans：按单号命中（m1 本公司通过、m2 别家丢弃）');
  ck(na('0') === 0 && na('1') === 0 && na('length') === 0 && na('constructor') === 0, "ref='0' / '1' / 'length' / 'constructor' 不能命中数组下标或原型键");
  ck(n([sig({}), sig({ type: 'PLAN_CHANGE', role: 'sales', ownerUserId: 'U-S1', ref: 'p1' })]) === 2, '默认岗位仍正常');
});

T('A1-M1', 'A1 合入：事实行无效（FACT_ROW_INVALID）→ 不出经营建议，只给运维一条故障；询价去重键内部计划按计划号', async ck => {
  const r = R();
  const bad = r.detectCases(facts({ stock: [stock({ oldestDays: 99 })], missing: [{ source: 'orders', code: 'FACT_ROW_INVALID', required: true }] }), CFG(), NOW);
  ck(bad.length === 1 && bad[0].type === 'SYSTEM_FAILURE' && bad[0].scopeKey === 'role:admin', '事实行无效：只有一条给运维的 SYSTEM_FAILURE（' + typesOf(bad).join(',') + '）');
  const okc = r.detectCases(facts({ stock: [stock({ oldestDays: 99 })] }), CFG(), NOW);
  ck(typesOf(okc).indexOf('OLD_STOCK_SALE') >= 0, '反证：没有无效行时照常出老库存建议');
  const mk = (id, plan) => ({ id: id, level: 'inquiry', specKey: S1, quantityMilli: 5 * TON, customerRef: null, planRef: plan, salesUserId: 'S1' });
  const two = r.matchDemand([stock({ availableMilli: 100 * TON })], [mk('i1', 'PL-A'), mk('i2', 'PL-B')], [], null, CFG(), NOW);
  const same = r.matchDemand([stock({ availableMilli: 100 * TON })], [mk('i1', 'PL-A'), mk('i2', 'PL-A')], [], null, CFG(), NOW);
  ck(two.length === 2 && same.length === 1, '客户引用为空：不同内部计划的同规格询价各计一条（' + two.length + '），同一计划重复只算一条（' + same.length + '）');
});

T('A1-M2', 'A1 合入：worker 绑定 profit 的 sources/actor/queue/inScope——没给队列回 PLAN_QUEUE_MISSING，非公司级范围回 SCOPE_UNRESOLVED，公司级带 actor 才往下算', async ck => {
  const src = require(path.join(F.FN_DIR, 'source.js')), W = require(path.join(F.FN_DIR, 'worker.js')), keep = src.readAll;
  src.readAll = async () => ({ complete: true, stable: true, rows: [], manifest: { fingerprintAfter: 'lab' } });
  try {
    const q = scope => ({ specKey: S1, quantityMilli: 1000, salePriceFenPerTon: 400000, holdUntil: 0, scope: scope, asOf: NOW });
    const a = W.bindProfit({ sourceMaxRows: 100 }, {});
    let r = await a.preview(q('role:boss'));
    ck(r.ready === false && r.code === 'PLAN_QUEUE_MISSING', '没给 queueOf：PLAN_QUEUE_MISSING，不拿空队列顶替（' + r.code + '）');
    const b = W.bindProfit({ sourceMaxRows: 100 }, { queueOf: async () => [] });
    r = await b.preview(q('unit:集采分公司'));
    ck(r.ready === false && r.code === 'SCOPE_UNRESOLVED', '单位范围不带 actor、不给 inScope：SCOPE_UNRESOLVED（' + r.code + '）');
    r = await b.preview(q('role:boss'));
    ck(r.code !== 'SCOPE_UNRESOLVED' && r.code !== 'PLAN_QUEUE_MISSING' && r.code !== 'SOURCE_INCOMPLETE', '公司级范围：绑了 actor 和队列后越过这三道门（' + r.code + '）');
  } finally { src.readAll = keep; }
});

module.exports = { cases: cases };
