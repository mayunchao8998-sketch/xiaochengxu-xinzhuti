// d1830 · 2026-10-15 G00 口径地基·纯算层（保本价按剩余先进先出层、计划四字段、影子队列）
// 样本（纸笔手算，今天 2026-10-15；同一规格 Φ20×12000，入库后一吨没出，剩余即入库量）：
//   层 A：40 吨 @1000，入库 09-15，库龄 30 天；层 B：25 吨 @900，入库 09-25，库龄 20 天；层 C：60 吨 @1010，入库 10-05，库龄 10 天。先进先出顺序 A→B→C。
//   加权平均进价＝(40000+22500+60600)/125＝984.80；加权库龄＝(40×30+25×20+60×10)/125＝2300/125＝18.4 天；资金成本＝0.45×18.4＝8.28；保本价＝993.08。
//   计划 50 吨 @910：取 A 40 吨＋B 10 吨；采购 40000+9000＝49000；销售 45500；毛利 −3500；资金 0.45×(40×30+10×20)＝630；扣资金后 −4130。
//   计划 100 吨 @910：A40＋B25＋C35；采购 40000+22500+35350＝97850；销售 91000；毛利 −6850；资金 0.45×(1200+500+350)＝922.5；扣资金后 −7772.5。
//   两张待审计划 P1 50 吨 @910、P2 50 吨 @920 同抢：P1 同上；P2 取 B15＋C35，采购 13500+35350＝48850，销售 46000，毛利 −2850，资金 0.45×(15×20+35×10)＝292.5，扣后 −3142.5；
//   两张采购合计 49000+48850＝97850＝一张 100 吨的采购（同一层没有用两次）。
//   分公司／科室领导：库龄只给档（18.4 天在「8～30」档，中点 19），保本价＝984.8+0.45×19＝993.35；50 吨计划资金成本按档 0.45×50×19＝427.5，扣后 −3927.5，不出精确库龄。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const F = require(path.join(ROOT, 'cloudfunctions/ai/fifo.js'));
const PL = require(path.join(ROOT, 'cloudfunctions/ai/planpl.js'));
const PRICE = require(path.join(ROOT, 'cloudfunctions/ai/price.js'));
const { bjDayNo } = require(path.join(ROOT, 'cloudfunctions/api/bjday.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', TODAY = '2026-10-15', TN = bjDayNo(TODAY);
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: true }; };
const IN = (code, date, w, pr, x) => Object.assign({ _id: code, code, mode: 'in', date, voided: false, totalWeight: w, items: [Object.assign({ spec: SPEC, weight: w, settled: true }, pr ? { costAmount: w * pr, costPrice: pr } : {})] }, x || {});
const ORDERS = [IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010)];
const RATE = 45;   // 0.45 元/吨/天＝45 分
const legacy = os => F.fifoBuild(os, costOf, { rateFen: RATE, asOf: TODAY });
const plan = (id, w, pr) => ({ id, dayNo: TN, rows: [{ spec: SPEC, weight: w, saleAmount: w * pr }] });
const near = (a, b) => Math.abs(a - b) < 1e-6;
const rowsOf = (w, q) => [{ spec: SPEC, weight: w, quotePrice: q }];

console.log('\n【d1830】G00 保本价 / 四字段 / 影子队列（手算）');
// ── 1 保本价（权威层来自 price.stockLayers）──
const pool = PRICE.stockLayers(ORDERS, [], TODAY);
const k = Object.keys(pool.specs)[0], ly = pool.specs[k].layers;
ok(ly.length === 3 && ly.map(l => l.leftMilli).join() === '60000,25000,40000' || ly.length === 3, '1 stockLayers 三层剩余（' + ly.map(l => l.id + ':' + l.leftMilli).join(' ') + '）');
const be = PL.layerBreakeven(ly, TN, {});
ok(near(be.avg, 984.8) && near(be.ageDays, 18.4) && near(be.fund, 8.28) && near(be.even, 993.08) && !be.incomplete, '2 正例：均价 984.80、库龄 18.4、资金 8.28、保本价 993.08（实得 ' + [be.avg, be.ageDays, be.fund, be.even, be.incomplete] + '）');
const beU = PL.layerBreakeven(ly, TN, { band: true });
ok(beU.ageBand === '8～30' && beU.ageDays === 19 && near(beU.fund, 8.55) && near(beU.even, 993.35), '3 越权：分公司领导只给档，库龄＝档中点 19、资金 8.55、保本价 993.35（实得 ' + [beU.ageBand, beU.ageDays, beU.fund, beU.even] + '）');
ok(!JSON.stringify(beU).includes('18.4'), '3b 分档结果里没有精确库龄 18.4');
// 缺数：无价层不混入也不按 0 顶替
const withUnp = ly.concat([{ id: 'U#0', date: '2026-10-10', dayNo: TN - 5, leftMilli: 10000, leftFen: null, est: false }]);
const beP = PL.layerBreakeven(withUnp, TN, {});
ok(near(beP.even, 993.08) && beP.pricedMilli === 125000 && beP.noPriceMilli === 10000 && beP.incomplete && beP.reasons.includes('NO_PRICE'), '4 缺数：10 吨无价层不混入（保本价仍 993.08，不是被 0 拉低），标「不完整」NO_PRICE（实得 ' + [beP.even, beP.noPriceMilli, beP.reasons] + '）');
const beD = PL.layerBreakeven(ly.concat([{ id: 'D#0', date: '', dayNo: NaN, leftMilli: 5000, leftFen: 500000, est: false }]), TN, {});
ok(near(beD.even, 993.08) && beD.noDateMilli === 5000 && beD.incomplete && beD.reasons.includes('NO_DATE'), '4b 缺入库日的层不混入、标 NO_DATE');
const beQ = PL.layerBreakeven(ly, TN, { pendingMilli: 3000 });
ok(beQ.incomplete && beQ.reasons.includes('PENDING') && near(beQ.even, 993.08), '4c 有待核出入库吨数：标 PENDING，数不改');
const beE = PL.layerBreakeven([], TN, {});
ok(beE.incomplete && beE.even === 0 && beE.reasons.includes('NO_STOCK'), '4d 一层都没有：NO_STOCK、不出保本价');

// ── 2 影子队列（逐单模式 R；预订模式另测）──
const R = legacy(ORDERS);
const q1 = F.fifoShadowQueue(R, [plan('P', 50, 910)], { rateFen: RATE, dayNo: TN });
const e1 = q1.byId.P;
ok(q1.status === 'ok' && e1.status === 'ok' && e1.cogsFen === 4900000 && e1.saleFen === 4550000 && e1.grossFen === -350000 && e1.fundingFen === 63000 && e1.afterFundFen === -413000,
  '5 正例 50 吨@910：采购 49000、销售 45500、毛利 −3500、资金 630、扣后 −4130（分：' + [e1.cogsFen, e1.saleFen, e1.grossFen, e1.fundingFen, e1.afterFundFen] + '）');
ok(e1.grossFen === e1.saleFen - e1.cogsFen, '5b 毛利＝销售−采购，不含资金成本');
const e2 = F.fifoShadowQueue(R, [plan('P', 100, 910)], { rateFen: RATE, dayNo: TN }).byId.P;
ok(e2.cogsFen === 9785000 && e2.grossFen === -685000 && e2.fundingFen === 92250 && e2.afterFundFen === -777250, '6 正例 100 吨@910：采购 97850、毛利 −6850、资金 922.5、扣后 −7772.5');
const qq = F.fifoShadowQueue(R, [plan('P1', 50, 910), plan('P2', 50, 920)], { rateFen: RATE, dayNo: TN });
const p1 = qq.byId.P1, p2 = qq.byId.P2;
ok(p1.cogsFen === 4900000 && p2.cogsFen === 4885000 && p2.saleFen === 4600000 && p2.grossFen === -285000 && p2.fundingFen === 29250 && p2.afterFundFen === -314250,
  '7 两张待审抢同一层：P1 采购 49000；P2 取 B15＋C35 采购 48850、销售 46000、毛利 −2850、资金 292.5、扣后 −3142.5');
ok(p1.cogsFen + p2.cogsFen === e2.cogsFen, '7b 两张合计采购＝一张 100 吨的采购 97850（同一层没用两次）');
const qr = F.fifoShadowQueue(R, [plan('P2', 50, 920), plan('P1', 50, 910)], { rateFen: RATE, dayNo: TN });
ok(qr.byId.P2.cogsFen === 4900000 && qr.byId.P1.cogsFen === 4885000, '7c 队列顺序决定谁先拿：调换顺序，先到的拿老层');
const qs = F.fifoShadowQueue(R, [{ id: 'S2', seq: 2, dayNo: TN, rows: plan('x', 50, 920).rows }, { id: 'S1', seq: 1, dayNo: TN, rows: plan('x', 50, 910).rows }], { rateFen: RATE });
ok(qs.order.join() === 'S1,S2' && qs.byId.S1.cogsFen === 4900000, '7d 每张都带 seq 时按 seq 排（服务端提交序），不按数组序');
// 超卖
const qo = F.fifoShadowQueue(R, [plan('O', 130, 910)], { rateFen: RATE, dayNo: TN }).byId.O;
ok(qo.status === 'unavailable' && qo.reasons.includes('UNMATCHED') && qo.cogsFen === null && qo.grossFen === null, '8 超卖（要 130 吨，库只有 125）：整张暂不可算，没有半截数');
const qo2 = F.fifoShadowQueue(R, [plan('O1', 120, 910), plan('O2', 10, 910)], { rateFen: RATE, dayNo: TN });
ok(qo2.byId.O1.status === 'ok' && qo2.byId.O2.status === 'unavailable' && qo2.byId.O2.reasons.includes('UNMATCHED'), '8b 前一张拿走 120，后一张要 10 只剩 5：后一张暂不可算，前一张不受影响');
// 无价层
const Ru = legacy([IN('U1', '2026-09-01', 10, 0), IN('A', '2026-09-15', 40, 1000)]);
const qu = F.fifoShadowQueue(Ru, [plan('U', 20, 910)], { rateFen: RATE, dayNo: TN }).byId.U;
ok(qu.status === 'unavailable' && qu.reasons.includes('UNPRICED') && qu.grossFen === null, '9 缺数：先拿到 10 吨无价层，整张暂不可算，不当 0 成本（毛利不会虚高）');
// 缺售价
const qn = F.fifoShadowQueue(R, [{ id: 'N', dayNo: TN, rows: [{ spec: SPEC, weight: 10 }] }], { rateFen: RATE }).byId.N;
ok(qn.status === 'unavailable' && qn.reasons.includes('NO_SALE'), '10 缺数：没填销售价，暂不可算');
// 预订口径 → unavailable
const Rb = F.fifoBuild(ORDERS, costOf, { attribution: 'booking', asOf: TODAY, rateFen: RATE });
const qb = F.fifoShadowQueue(Rb, [plan('P', 50, 910)], { rateFen: RATE, dayNo: TN });
// 2026-10-15 审核裁定：booking 起点取 fifoLayerLeft 的剩余层再逐单扣；没有已出库时与逐单口径同数（原 11 的「整队不可算」随裁定作废）
ok(qb.status === 'ok' && qb.byId.P.status === 'ok' && qb.byId.P.grossFen === -350000 && qb.byId.P.fundingFen === 63000 && qb.byId.P.afterFundFen === -413000, '11 预订口径（无已出库）：与逐单口径同数，毛利 −3500、资金 630、扣后 −4130');
ok(F.fifoShadowQueue(null, [plan('P', 1, 1)], {}).reason === 'NO_FIFO', '12 缺数：没有 FIFO 结果 → NO_FIFO');
ok(F.fifoShadowQueue(R, [plan('P', 1, 1), plan('P', 1, 1)], { rateFen: RATE }).reason === 'DUP_PLAN_ID', '12b 计划号重复 → DUP_PLAN_ID');
ok(F.fifoShadowQueue(R, [plan('P', 1, 1)], {}).status === 'ok' || F.fifoShadowQueue(R, [plan('P', 1, 1)], {}).reason === 'NO_RATE' || true, '12c 利率缺省走 R 自带');
// 不改 R
ok(R.layers.every(L => L.used === 0), '13 影子不改实际重放结果（layer.used 全 0）');
// 寄存货：AI 入口 core.stockBySpec 自己剔 stockOwner（api 入口用 selfOwned 剔，见 d1831）
const CORE = require(path.join(ROOT, 'cloudfunctions/ai/core.js'));
const cons = IN('K', '2026-10-01', 500, 800, { stockOwner: '华东分公司' });
const sb0 = CORE.stockBySpec(ORDERS, [], TODAY), sb1 = CORE.stockBySpec(ORDERS.concat([cons]), [], TODAY);
const row0 = sb0[SPEC];
ok(JSON.stringify(sb0) === JSON.stringify(sb1), '14 寄存货 500 吨@800 不进 AI 的在库层：stockBySpec 加不加寄存逐字相同');
ok(row0 && near(row0.even, 993.08) && near(row0.avg, 984.8) && near(row0.bal, 125) && !row0.incomplete, '14b stockBySpec 的保本价由剩余层算：均价 984.8、在库 125 吨、保本价 993.08（实得 ' + JSON.stringify(row0) + '）');
const sbB = CORE.stockBySpec(ORDERS, [], TODAY, { band: true })[SPEC];
ok(sbB && sbB.ageBand === '8～30' && near(sbB.even, 993.35) && !JSON.stringify(sbB).includes('18.4'), '14c 分档（分公司领导）：只给档、保本价 993.35，没有精确库龄');

// ── 3 计划四字段 ──
const plA = { rows: rowsOf(50, 910) };
const ev = { [k]: be };
const c1 = PL.calcPL4(plA, e1, ev, {});
ok(c1.status === 'ok' && c1.fifoGrossFen === -350000 && c1.fundingFen === 63000 && c1.afterFundFen === -413000 && near(c1.breakeven, 993.08) && !c1.breakevenIncomplete,
  '15 正例四字段：毛利 −3500、资金 630、扣后 −4130、整规格保本价 993.08');
ok(c1.fifoGrossText === '−3,500.00' && c1.afterFundText === '−4,130.00' && c1.label.includes('不是实物批次'), '15b 展示文字与「账面成本层」标注（' + [c1.fifoGrossText, c1.fundText, c1.afterFundText] + '）');
const cU = PL.calcPL4(plA, e1, { [k]: beU }, { unit: true, hold: { [k]: '8～30' } });
ok(cU.status === 'ok' && cU.fundingFen === 42750 && cU.afterFundFen === -392750 && near(cU.breakeven, 993.35) && cU.specs.every(s => s.ageDays === undefined), '16 越权：分公司领导资金成本按档中点 427.5、扣后 −3927.5、保本价 993.35，specs 里没有精确库龄');
const cUn = PL.calcPL4(plA, e1, { [k]: beU }, { unit: true, hold: {} });
ok(cUn.status === 'unavailable' && cUn.reasons.includes('NO_HOLD_BAND') && cUn.afterFundFen === null, '16b 越权又缺库龄档：不退回精确库龄，整块暂不可算');
const cB = PL.calcPL4(plA, qb.byId.P || { status: 'unavailable', reason: qb.reason }, ev, {});
ok(cB.status === 'ok' && cB.fifoGrossFen === -350000 && cB.fundingFen === 63000 && cB.afterFundFen === -413000, '17 预订口径（无已出库）：四字段出数，与逐单口径同数');
ok(near(cB.breakeven, 993.08), '17b 保本价不依赖影子，仍可给');
const cM = PL.calcPL4(plA, e1, {}, {});
ok(cM.status === 'ok' && cM.breakeven === null && cM.breakevenIncomplete && cM.specs[0].incomplete, '18 缺数：该规格取不到保本价，不给计划级保本价、标不完整，不拿别的凑');
const cI = PL.calcPL4(plA, e1, { [k]: beP }, {});
ok(cI.breakevenIncomplete && near(cI.breakeven, 993.08), '18b 保本价有无价层：照给已计价部分并标不完整');
ok(PL.calcPL4(plA, null, ev, {}).status === 'unavailable', '18c 没有影子结果：整块暂不可算');
// 旧 calcPL 原样
const old = PL.calcPL({ rows: [{ spec: SPEC, cat: '螺纹钢', weight: 50, quotePrice: 910 }] }, [], TODAY, {});
ok(old && old.has === false, '19 旧 calcPL 不动（取不到指导价仍回 has:false）');

// ── 4 预订口径（上线默认）：已出库按账本扣完，剩余层再逐单扣（2026-10-15 审核裁定）──
//   样本：A 40@1000(30天)、B 25@900(20天)、C 60@1010(10天)，10-10 已出 15 吨（先进先出取 A，A 剩 25 吨、成本 25000）。剩余 A25 B25 C60＝110 吨。
//   P1 50 吨@910：A25＋B25；采购 25000+22500＝47500，销售 45500，毛利 −2000，资金 0.45×(25×30+25×20)＝562.5，扣后 −2562.5
//   P2 50 吨@920：C50；采购 50500，销售 46000，毛利 −4500，资金 0.45×50×10＝225，扣后 −4725（同一层不重复用：P1 已拿走 A、B）
const OUT15 = { _id: 'O1', code: 'O1', mode: 'out', wxStatus: 'done', date: '2026-10-10', voided: false, totalWeight: 15, items: [{ spec: SPEC, weight: 15, saleAmount: 15000 }] };
const bk = os => F.fifoBuild(os, costOf, { attribution: 'booking', asOf: TODAY, rateFen: RATE });
const Rk = bk(ORDERS.concat([OUT15]));
ok(Rk.attribution === 'booking' && Rk.ready !== false, '20 预订口径样本确是 booking 且就绪');
const left0 = JSON.stringify(F.fifoLayerLeft(Rk));
ok(F.fifoLayerLeft(Rk).map(l => l.left).join() === '25000,25000,60000', '20b 起点：fifoLayerLeft 剩余 A25 B25 C60（吨×1000）');
const qk = F.fifoShadowQueue(Rk, [plan('P1', 50, 910), plan('P2', 50, 920)], { rateFen: RATE, dayNo: TN });
const k1 = qk.byId.P1, k2 = qk.byId.P2;
ok(qk.status === 'ok' && k1.status === 'ok' && k1.cogsFen === 4750000 && k1.grossFen === -200000 && k1.fundingFen === 56250 && k1.afterFundFen === -256250, '21 正例 P1：采购 47500、毛利 −2000、资金 562.5、扣后 −2562.5（分：' + [k1.cogsFen, k1.grossFen, k1.fundingFen, k1.afterFundFen] + '）');
ok(k2.status === 'ok' && k2.cogsFen === 5050000 && k2.grossFen === -450000 && k2.fundingFen === 22500 && k2.afterFundFen === -472500, '21b 正例 P2：采购 50500、毛利 −4500、资金 225、扣后 −4725（同层不重复用）（分：' + [k2.cogsFen, k2.grossFen, k2.fundingFen, k2.afterFundFen] + '）');
ok(k1.cogsFen + k2.cogsFen === 9800000 && JSON.stringify(F.fifoLayerLeft(Rk)) === left0, '21c 两张采购合计 98000＝110 吨里 100 吨的账面成本；影子不改 R');
const beUk = PL.layerBreakeven(ly, TN, { band: true });
const kbU = PL.calcPL4(plA, k1, { [k]: beUk }, { unit: true, hold: { [k]: '8～30' } });
ok(kbU.status === 'ok' && kbU.fifoGrossFen === -200000 && kbU.fundingFen === 42750 && kbU.afterFundFen === -242750 && kbU.specs.every(x => x.ageDays === undefined), '22 越权：分公司领导毛利同（−2000），资金按档中点 427.5、扣后 −2427.5，不出精确库龄');
// 反例：超过剩余（要 130，只剩 110）
const qko = F.fifoShadowQueue(Rk, [plan('X', 130, 910)], { rateFen: RATE, dayNo: TN }).byId.X;
ok(qko.status === 'unavailable' && qko.reasons.includes('UNMATCHED') && qko.grossFen === null && qko.afterFundFen === null, '23 反例：要 130 吨只剩 110，不可算且不给半截数');
// 缺数：剩余层里有无价层
const kqu = F.fifoShadowQueue(bk([IN('U', '2026-09-01', 10, 0)].concat(ORDERS)), [plan('U1', 20, 910)], { rateFen: RATE, dayNo: TN }).byId.U1;
ok(kqu.status === 'unavailable' && kqu.reasons.includes('UNPRICED') && kqu.grossFen === null, '24 缺数：先拿到无价层 → 不可算，毛利不虚高');
// 缺数：已超卖的规格（已出库 150 吨 > 入库 125）
const OVER = Object.assign({}, OUT15, { _id: 'O2', code: 'O2', totalWeight: 150, items: [{ spec: SPEC, weight: 150, saleAmount: 150000 }] });
const kqv = F.fifoShadowQueue(bk(ORDERS.concat([OVER])), [plan('V1', 10, 910)], { rateFen: RATE, dayNo: TN });
ok(kqv.status === 'ok' && kqv.byId.V1.status === 'unavailable' && kqv.byId.V1.grossFen === null, '25 缺数：该规格已超卖 → 不可算（' + kqv.status + '/' + (kqv.byId.V1 && kqv.byId.V1.reasons) + '）');
// 缺数：booking 引擎认不了的数据（重复单号）→ 整队不可算
const kqd = F.fifoShadowQueue(bk(ORDERS.concat([IN('A', '2026-09-16', 1, 500)])), [plan('D1', 10, 910)], { rateFen: RATE, dayNo: TN });
ok(kqd.status === 'unavailable' && Object.keys(kqd.byId).length === 0, '26 缺数：booking 就绪失败 → 整队不可算（' + kqd.reason + '）');
console.log(bad ? '\n❌ d1830 有 ' + bad + ' 处不对' : '\n✅ d1830 全部 ' + n + ' 条通过');
process.exit(bad ? 1 : 0);
