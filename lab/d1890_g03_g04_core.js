// d1890 · 2026-10-15 G03 卖还是压 / G04 先处理哪个规格·纯算层（core.sellOrHold / core.specPriority / core.claimsOf）
// 样本（纸笔手算，今天 2026-10-15；Φ20×12000 一吨没出，剩余即入库量）：层 A 40 吨@1000（库龄 30 天）、层 B 25 吨@900（20 天）、层 C 60 吨@1010（10 天）；先进先出 A→B→C。
//   问770：保本只认最老一批先进先出（成本＋0.45×库龄）；不再有整规格均价保本线（993.08／993.40）和「两线」位置。新增利息＝吨×0.45×天数。
//   甲 30 吨@910：取 A 30 吨，成本 30000，销售 27300，现在卖 −2700；压 30 天 利息 405 → −3105；压 60 天 利息 810 → −3510。
//   乙 30 吨@1100：销售 33000，现在卖 +3000；−405 → 2595；−810 → 2190。
//   丙 70 吨@1000（三层剩余不同）：A40＋B25＋C5＝40000+22500+5050＝67550（965.00/吨），销售 70000，现在卖 +2450；利息 945／1890 → 1505／560。
//   丁 待审计划抢同一批成本：P1 50 吨＋P2 50 吨共 100 吨先扣，A40＋B25＋C35 → 剩 C 25 吨；本次 20 吨@1100：成本 20×1010＝20200，销售 22000，现在卖 +1800；利息 270／540 → 1530／1260。
//   戊 另一组：待审只占 50 吨（A40＋B10）→ 剩 B15、C60；本次 30 吨@1000：B15＋C15＝13500+15150＝28650（955/吨），销售 30000，+1350；利息 405／810 → 945／540。
//       先进先出成本线 955；不再给整规格保本线和「在两线之间」的位置判断。
//   己 运费 12 元/吨：甲 30 吨@910 → −2700−360＝−3060；压 30 天 −3465。
//   分公司／科室领导：问770 起没有层级先进先出成本，不再按整规格均价算盈亏——暂不可算（UNIT_NO_FIFO），不出任何盈亏数。
//   G04：S12（A、B、C，剩 125 吨）每日利息 56.25→56.3；S14 一层 80 吨@1000 库龄 70 天 → 36.0；S16 一层 45 吨@950 库龄 5 天 → 20.25→20.3。
//        无报价：按每日利息 S12(56.3)>S14(36.0)>S16(20.3)，无盈亏数；有报价：S12 30 吨@910 → (910−1013.5)×30＝−3105（问770 最老批先进先出保本 1000+0.45×30）；S14 20 吨@1000 保本 1000+0.45×70＝1031.5 → −630；S16 10 吨@1000 保本 950+2.25＝952.25 → +477.50；按盈亏差×吨从高到低 S16>S14>S12。
//        S12 待审占 50 吨 → 剩 75 吨 → 每日利息 33.75→33.8。
// 撤修反证（本演练写在末尾，逐条用 load 的 replace 去掉修复，对应断言必须红）。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
const ROOT = path.join(__dirname, '..');
const PRICE = require(path.join(ROOT, 'cloudfunctions/ai/price.js'));
const { bjDayNo } = require(path.join(ROOT, 'cloudfunctions/api/bjday.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const SPEC = 'Φ20×12000', TODAY = '2026-10-15', TN = bjDayNo(TODAY);
const IN = (code, date, w, pr, spec) => ({ _id: code, code, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec: spec || SPEC, weight: w, settled: true, costAmount: w * pr, costPrice: pr }] });
const layersOf = os => { const p = PRICE.stockLayers(os, [], TODAY); return p.specs[Object.keys(p.specs)[0]].layers; };
const ORD = [IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010)];
const LY = layersOf(ORD);
const base = (x) => Object.assign({ tons: 30, quote: 910, quoteSource: 'manual', layers: LY, claims: [], feePerTon: 0, fifoReady: true, todayNo: TN, unit: false, range: { low: 880, high: 940 } }, x || {});
const pn = r => r.cases.map(c => c.pnl).join('/'), it = r => r.cases.map(c => c.interest).join('/');

function suite(core, tag) {
  const res = {};
  const r1 = core.sellOrHold(base());
  res.r1 = r1; ok(r1.status === 'ok' && pn(r1) === '-2700/-3105/-3510' && it(r1) === '0/405/810', tag + '甲 负例 30 吨@910：现在卖 −2700、压 30 天 −3105、压 60 天 −3510，利息 0/405/810（实得 ' + pn(r1) + ' · ' + it(r1) + '）');
  const r2 = core.sellOrHold(base({ quote: 1100 }));
  res.r2 = r2; ok(pn(r2) === '3000/2595/2190', tag + '乙 正例 30 吨@1100：+3000／2595／2190（实得 ' + pn(r2) + '）');
  const r3 = core.sellOrHold(base({ tons: 70, quote: 1000 }));
  res.r3 = r3; ok(pn(r3) === '2450/1505/560' && near(r3.costPerTon, 965), tag + '丙 三层剩余吨不同 70 吨@1000：成本 965.00/吨，+2450／1505／560（实得 ' + pn(r3) + '，成本线 ' + r3.costPerTon + '）');
  const r4 = core.sellOrHold(base({ tons: 20, quote: 1100, claims: [50, 50] }));
  res.r4 = r4; ok(pn(r4) === '1800/1530/1260' && near(r4.costPerTon, 1010), tag + '丁 两张待审抢同一批成本（共 100 吨先扣）：本次 20 吨取 C 层，成本 1010，+1800／1530／1260（实得 ' + pn(r4) + '）');
  const r5 = core.sellOrHold(base({ quote: 1000, claims: [50] }));
  res.r5 = r5; ok(pn(r5) === '1350/945/540' && near(r5.costPerTon, 955), tag + '戊 待审占 50 吨：取 B15＋C15，成本线 955，+1350／945／540（实得 ' + pn(r5) + '）');
  ok(r5.evenLine === undefined && r5.position === undefined, tag + '戊b 问770：不再有整规格保本线（均价）和两线位置');
  const pos = q => core.sellOrHold(base({ quote: q, claims: [50] }));
  ok([940, 970, 1000].every(q => pos(q).position === undefined && pos(q).evenLine === undefined && near(pos(q).fifoLine, 955)), tag + '戊c 不同售价都只带先进先出线 955，没有位置判断');
  const r6 = core.sellOrHold(base({ feePerTon: 12 }));
  ok(pn(r6) === '-3060/-3465/-3870', tag + '己 费用 12 元/吨：−3060／−3465／−3870（实得 ' + pn(r6) + '）');
  ok(near(r1.fifoLine, 1000) && r1.evenLine === undefined && r1.position === undefined, tag + '庚 甲只有先进先出线 1000，没有均价保本线');
  // 暂不可算
  const u = (x, why) => { const r = core.sellOrHold(base(x)); return r.status === 'unavailable' && r.label === '暂不可算' && r.cases.length === 0 && r.reasons.indexOf(why) >= 0 && !/\d{3,}/.test(JSON.stringify(r.cases)) && r.range && r.range.low === 880; };
  ok(u({ quote: 0 }, 'NO_QUOTE'), tag + '辛 缺报价：暂不可算、无盈亏数、挂牌区间仍给');
  ok(u({ quoteSource: 'guide' }, 'NO_QUOTE'), tag + '辛b 报价来源是指导价／挂牌价（不是手给、计划、客户确认）：不算报价，暂不可算');
  ok(u({ quoteSource: 'listed' }, 'NO_QUOTE'), tag + '辛c 来源写挂牌：同样不算报价');
  ok(u({ fifoReady: false }, 'FIFO_NOT_READY'), tag + '壬 先进先出没就绪：暂不可算');
  ok(u({ layers: LY.map(l => Object.assign({}, l, { leftFen: null })) }, 'NO_COST'), tag + '癸 层无价：缺成本，暂不可算');
  ok(u({ tons: 200 }, 'SHORT_STOCK'), tag + '子 在库不够（200 吨 > 125 吨）：暂不可算');
  ok(u({ pendingMilli: 1000 }, 'PENDING'), tag + '丑a 有订正／出库待核吨（层剩余不确定）：暂不可算，不给半截数');
  ok(u({ tons: 0 }, 'NO_TONS'), tag + '丑 缺吨数：暂不可算');
  ok(u({ claims: [120], tons: 30 }, 'SHORT_STOCK'), tag + '丑b 待审占 120 吨后只剩 5 吨，30 吨不够：暂不可算');
  // 分公司／科室领导
  const ru = core.sellOrHold(base({ unit: true }));
  const js = JSON.stringify(ru);
  ok(ru.status === 'unavailable' && ru.label === '暂不可算' && ru.cases.length === 0 && ru.reasons.indexOf('UNIT_NO_FIFO') >= 0 && ru.costPerTon === undefined, tag + '寅 分公司领导：问770 没有层级先进先出成本，暂不可算、不再按均价给盈亏（reasons ' + ru.reasons + '）');
  ok(ru.fifoLine === undefined && ru.evenLine === undefined && ru.position === undefined && !/"(date|dayNo|layers|age|ageDays|id)"/.test(js) && !/\b(1000|900|1010|984\.8|993\.08)\b/.test(js), tag + '寅b 分公司领导：没有先进先出线、保本线、层、日期、库龄，也没有 1000/900/1010 这些逐层价');
  res.ru = ru;
  // G04
  const L14 = layersOf([IN('X', '2026-08-06', 80, 1000, 'Φ14×9000')]), L16 = layersOf([IN('Y', '2026-10-10', 45, 950, 'Φ16×9000')]);
  const S = (x) => [Object.assign({ spec: 'S12', layers: LY, claims: [] }, x && x[0]), Object.assign({ spec: 'S14', layers: L14, claims: [] }, x && x[1]), Object.assign({ spec: 'S16', layers: L16, claims: [] }, x && x[2])];
  const p0 = core.specPriority({ specs: S(), todayNo: TN, unit: false, fifoReady: true });
  res.p0 = p0; ok(p0.rows.map(r => r.spec).join() === 'S12,S14,S16' && p0.rows.map(r => r.daily).join() === '56.3,36,20.3' && p0.rows.every(r => r.basis === 'age' && r.pnl === undefined && r.gapPerTon === undefined), tag + 'G04 无报价：按每日利息 56.3>36.0>20.3 排，只给库龄档和利息，无盈亏数（实得 ' + p0.rows.map(r => r.spec + ':' + r.daily + ':' + r.basis) + '）');
  ok(p0.rows.map(r => r.band).join('|') === '0–30 天|61–90 天|0–30 天', tag + 'G04 库龄档（S12 加权库龄 18.4、S14 70 天、S16 5 天）：' + p0.rows.map(r => r.band));
  const pq = core.specPriority({ specs: S([{ tons: 30, quote: 910, quoteSource: 'manual' }, { tons: 20, quote: 1000, quoteSource: 'manual' }, { tons: 10, quote: 1000, quoteSource: 'manual' }]), todayNo: TN, unit: false, fifoReady: true });
  res.pq = pq;
  const by = k => pq.rows.filter(r => r.spec === k)[0];
  ok(pq.rows.map(r => r.spec).join() === 'S16,S14,S12' && near(by('S12').pnl, -3105) && near(by('S14').pnl, -630) && near(by('S16').pnl, 477.5) && pq.rows.every(r => r.basis === 'quote'), tag + 'G04 有报价：按盈亏差×吨从高到低 S16(+477.50) > S14(−630) > S12(−3105)（实得 ' + pq.rows.map(r => r.spec + ':' + r.pnl) + '）');
  const pm = core.specPriority({ specs: S([{ tons: 30, quote: 910, quoteSource: 'manual' }, null, null]), todayNo: TN, unit: false, fifoReady: true });
  ok(pm.rows[0].spec === 'S12' && pm.rows[0].basis === 'quote' && pm.rows.slice(1).every(r => r.basis === 'age'), tag + 'G04 只有一个规格有报价：有报价的排前，其余只给库龄提醒、不给卖出结论');
  const pc = core.specPriority({ specs: S([{ claims: [50] }]), todayNo: TN, unit: false, fifoReady: true });
  ok(pc.rows.filter(r => r.spec === 'S12')[0].daily === 33.8, tag + 'G04 待审占 50 吨：S12 剩 75 吨，每日利息 33.75→33.8（实得 ' + pc.rows.filter(r => r.spec === 'S12')[0].daily + '）');
  ok(p0.layerLabel === '账面成本层，不是实物批次' && p0.rows[0].layers.length === 3 && p0.rows[0].layers.map(l => l.price + '/' + l.tons).join() === '1000/40,900/25,1010/60', tag + 'G04 公司领导：层 1000/40、900/25、1010/60，标「账面成本层，不是实物批次」');
  const pu = core.specPriority({ specs: S([{ tons: 30, quote: 910, quoteSource: 'manual' }, { tons: 20, quote: 1000, quoteSource: 'manual' }, { tons: 10, quote: 1000, quoteSource: 'manual' }]), todayNo: TN, unit: true, fifoReady: true });
  res.pu = pu;
  const ju = JSON.stringify(pu);
  ok(pu.rows.every(r => Object.keys(r).sort().join() === 'band,basis,daily,spec,tons') && pu.layerLabel === undefined && !/"(layers|price|pnl|gapPerTon|date|dayNo|remTons|dailyFen)"/.test(ju) && !/\b(1000|900|1010)\b/.test(ju), tag + 'G04 分公司领导：每行只有规格、取整吨、库龄档、每日利息、依据，没有层、价、盈亏差、日期');
  const pp = core.specPriority({ specs: S([{ pendingMilli: 1000 }]), todayNo: TN, unit: false, fifoReady: true });
  ok(pp.rows.map(r => r.spec).join() === 'S14,S16' && pp.skipped.length === 1 && pp.skipped[0].reason === 'PENDING', tag + 'G04 某规格有订正待核：该规格不排、其余照排');
  const pf = core.specPriority({ specs: S(), todayNo: TN, unit: false, fifoReady: false });
  ok(pf.status === 'unavailable' && pf.rows.length === 0 && pf.skipped.length === 3, tag + 'G04 先进先出没就绪：整张暂不可算，不排序');
  // claimsOf
  const P = (id, st, ct, w, x) => Object.assign({ _id: id, status: st, createTime: ct, rows: [{ spec: SPEC, weight: w }] }, x || {});
  const cl = core.claimsOf([P('p2', 'pending', 2000, 20), P('p1', 'pending', 1000, 10), P('p3', 'locked', 3000, 30), P('p4', 'approved', 500, 99), P('p5', 'pending', 600, 55, { stockOwner: '寄存' }), P('p6', 'pending', 700, 7, { mode: 'direct' }), { _id: 'p7', status: 'pending', createTime: 800, rows: [{ spec: 'Φ99×1', weight: 8 }] }], SPEC);
  ok(cl.claims.join() === '30,10,20' && cl.orderOk, tag + '待审占用：锁定在前、待审按提交时间；已批准、寄存货、直发、别的规格不占（实得 ' + cl.claims + '）');
  return res;
}

(async () => {
  console.log('\n【d1890】G03 卖还是压 / G04 先处理哪个规格（手算）');
  const core = load('cloudfunctions/ai/core.js');
  const good = suite(core, '');
  // ── 撤修反证：逐条去掉修复，对应断言必须红 ──
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (tag, from, to) => {
    let c; try { c = load('cloudfunctions/ai/core.js', { replace: Array.isArray(from) ? from : [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n; const log = console.log; const lines = []; console.log = x => lines.push(x);
    try { suite(c, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l));
    bad = b0 + 0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  rev('待审占用不扣（claims 不生效）', "(Array.isArray(claims) ? claims : []).forEach(t => {", "([]).forEach(t => {");
  rev('接受指导价当报价', "G03_QUOTE_SRC.indexOf(o.quoteSource) >= 0 ? Number(o.quote) : 0;", "true ? Number(o.quote) : 0;");
  rev('缺报价也给结论', "if (!quote) reasons.push('NO_QUOTE');", "");
  rev('先进先出没就绪也给结论', "if (o.fifoReady !== true) reasons.push('FIFO_NOT_READY');", "");
  rev('层无价按 0 顶替', "if (!taken.length || taken.some(x => x.fen === null)) reasons.push('NO_COST');", "taken.forEach(x => { if (x.fen === null) x.fen = 0; });");
  rev('订正待核也给结论', "if (Number(o.pendingMilli) > 0) reasons.push('PENDING');", "");
  rev('G04 订正待核规格也排', "if (Number(sp.pendingMilli) > 0) { skipped.push({ spec: sp.spec, reason: 'PENDING' }); return; }", "");
  rev('在库不够照算', "if (needM > 0) reasons.push('SHORT_STOCK');", "");
  rev('新增利息不算', "const intFen = Math.round(tonsM * (Number(o.rateFen) > 0 ? Number(o.rateFen) : 45) * d / 1000);", "const intFen = 0;");
  rev('分公司领导也给盈亏（问770 撤）', "if (o.unit) { reasons.push('UNIT_NO_FIFO'); return fail(); }", "");
  rev('G04 分公司领导带最老批盈亏差（两道闸一起撤）', [{ from: "const fe = o.unit ? null : oldestLayerEven(rest, o.todayNo);", to: "const fe = oldestLayerEven(rest, o.todayNo);" }, { from: "if (o.unit) { delete r.pnl; delete r.gapPerTon; delete r.dailyFen; }", to: "if (o.unit) { delete r.dailyFen; }" }]);
  rev('G04 保本不加库龄成本', "even: r2(cost + HOLD * age), est:", "even: r2(cost), est:");
  rev('G04 排序方向反', "a.basis === 'quote' ? b.pnl - a.pnl : 0", "a.basis === 'quote' ? a.pnl - b.pnl : 0");
  rev('G04 无报价也出盈亏', "if (q && fe && fe.even > 0) {", "if (fe && fe.even > 0) {");
  rev('G04 分公司领导带层', "if (!o.unit) row.layers =", "row.layers =");
  rev('G04 待审不扣占用', "const rest = _layersAfterClaims(sp.layers, sp.claims), remM", "const rest = _layersAfterClaims(sp.layers, []), remM");
  rev('G04 先进先出没就绪也排', "if (o.fifoReady !== true) { skipped.push({ spec: sp.spec, reason: 'FIFO_NOT_READY' }); return; }", "");
  rev('claimsOf 把已批准也算占用', "(p.status === 'pending' || p.status === 'locked')", "(p.status === 'pending' || p.status === 'locked' || p.status === 'approved')");
  console.log(bad ? ('\n❌ d1890 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1890 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
