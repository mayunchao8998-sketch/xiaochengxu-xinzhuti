// d265 · 经营报告「批次价格涨跌」（规格-周报批次价格涨跌-20260924，审核 09-24 定稿；设计草稿，给代码抄进 lab/）
// 2026-09-24 云会话代码抄进 lab（替换原 lab/d265，原来的报告页那层挪到 d278）：C 层按 D25 ⑥ 改——导出不收前端的行，只认 api.qBatchPnl 存的服务端结果凭证；
// 补 Codex 三个反例（前端把毛利改大、拿旧查询结果导新日期、别人的凭证）；列名、标签按 ③ 改（先进先出测算、测算毛利（未扣资金成本）、匹配方式、取数截至）
// 三层：
//   A 算法：utils/price.js 新函数 batchLots（名字 TODO）——先进先出分摊和 fifoRemain 对得上、一行拆两批、同单同规格合一批、
//     估标记、超卖单列、缺售价不算毛利、作废 / 直发不算、区间挑批次（本期 / 全部在库）
//   B 服务端：api.qBatchPnl 只给公司领导 / 运维（分公司领导、业务经理、库管「无权限或不存在」）；顶上「赚 N 批 · 亏 N 批」，不放总毛利；
//     batchLots 小程序 / api 两份逐字一致；页面静态（标签、导出 Excel 按钮、不写说明句）
//   C 导出：Excel 新类型（名字 TODO）服务端只放公司领导 / 运维；Word 报告分公司领导照导，但服务端把「批次价格涨跌」那一节丢掉
// 先红后绿。09-24 按代码定名对齐：batchLots(orders, prices, {start,end,all,today}) → { specs:[{spec, lots, unmatched}], sum:{n, earn, lose, guide} }；
// Codex 第七八轮正式回复（09-24）补 A2 反证：先出后入进「未对上」、同日先后不明不按单号猜、半批缺成本标「成本待核」不进赚 / 亏批数。
//   lot 字段 code / inDate / inW / cost / est / g0 / gLast / gChg / outs[{code,date,w,sale,g,hi}] / outW / left / gpTon / gpSum；api 动作 qBatchPnl；Excel type 'batchpnl'、rows 是按 17 列顺序的数组
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const XLSX = require('xlsx');
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b, e) => Math.abs(Number(a) - Number(b)) <= (e || 0.01);

// ── 造数（全部工作日，避开 priceOf 周末归周五）──
// 指导价 = mill − spread。Φ20 螺纹钢：09-10 3380、09-16 3440、09-17 3450、09-18 3470、09-22 3500；Φ12 螺纹钢：09-10 3580、09-15 3620
const P = (dia, date, guide) => ({ diameter: dia, category: '螺纹钢', date, mill: guide + 103, spread: 103 });
const PRICES = [P(20, '2026-09-10', 3380), P(20, '2026-09-16', 3440), P(20, '2026-09-17', 3450), P(20, '2026-09-18', 3470), P(20, '2026-09-22', 3500),
  P(12, '2026-09-10', 3580), P(12, '2026-09-15', 3620)];
const S20 = 'Φ20×12000', S12 = 'Φ12×12000';
const IN = (id, code, date, items) => ({ _id: id, code, mode: 'in', date, items });
const OUT = (id, code, date, spec, w, sale, x) => Object.assign({ _id: id, code, mode: 'out', wxStatus: 'done', date, items: [Object.assign({ spec, weight: w }, sale ? { saleAmount: Number((w * sale).toFixed(2)) } : {})] }, x || {});
const ORDERS = [
  // 批 A：同单同规格两行合一批 30.100 吨，已结算 3420
  IN('i1', 'SJ-RK0911-03', '2026-09-11', [{ spec: S20, weight: 20, settled: true, costPrice: 3420 }, { spec: S20, weight: 10.1, settled: true, costPrice: 3420 }]),
  // 批 B：没结算，按 09-17 指导价 3450 暂估
  IN('i2', 'SJ-RK0917-01', '2026-09-17', [{ spec: S20, weight: 28.6 }]),
  // 批 C：Φ12 5 吨，已结算 3610
  IN('i3', 'SJ-RK0910-01', '2026-09-10', [{ spec: S12, weight: 5, settled: true, costPrice: 3610 }]),
  OUT('o1', 'XS-0916-01', '2026-09-16', S20, 12, 3560),
  OUT('o2', 'XS-0918-01', '2026-09-18', S20, 8, 3590),
  OUT('o3', 'XS-0922-01', '2026-09-22', S20, 20, 3540),     // 一行拆两批：A 剩 10.1 + B 9.9
  OUT('o4', 'XS-0923-01', '2026-09-23', S20, 5, 0),         // 缺售价：吨照分摊到 B，不算毛利
  OUT('o5', 'XS-0915-01', '2026-09-15', S12, 7, 3600),      // 超卖：C 5 吨 + 未对上批次 2 吨
  OUT('o6', 'XS-0922-09', '2026-09-22', S20, 3, 3600, { voided: true }),   // 作废：不算
  { _id: 'd1', code: 'ZF-0922-01', mode: 'direct', date: '2026-09-22', items: [{ spec: S20, weight: 30, saleAmount: 106800 }] }   // 直发：不成批
];
// 期望（手算）：
//   A 30.1 吨 成本 3420：09-16 12@3560 指导 3440；09-18 8@3590 指导 3470；09-22 10.1@3540 指导 3500 → 已出 30.1 剩 0，合计 12×140+8×170+10.1×120 = 4252，每吨 141.26，指导价 3380→3500 ↑120
//   B 28.6 吨 成本 3450 估：09-22 9.9@3540；09-23 5 吨无售价 → 已出 14.9 剩 13.7，合计 9.9×90 = 891（5 吨不算），每吨 90
//   C 5 吨 成本 3610：09-15 5@3600 → 合计 −50，每吨 −10；Φ12 未对上批次 2 吨 @3600
//   赚 2（A、B）· 亏 1（C）；fifoRemain：Φ20 剩 13.7、Φ12 剩 0 超卖 2
const EXP = { A: { in: 30.1, cost: 3420, outW: 30.1, left: 0, gpSum: 4252, gpTon: 141.26, n: 3 }, B: { in: 28.6, cost: 3450, outW: 14.9, left: 13.7, gpSum: 891, gpTon: 90, n: 2 }, C: { in: 5, cost: 3610, outW: 5, left: 0, gpSum: -50, gpTon: -10, n: 1 } };

(async () => {
  console.log('\n【d265】批次价格涨跌');

  // ════ A 算法 ════
  console.log('\nA · 算法（utils/price.js）');
  const PR = require('../miniprogram/utils/price.js');
  const batchLots = PR.batchLots;   // TODO 名字按代码定
  ok(typeof batchLots === 'function', '有 batchLots（和 fifoRemain 放在一起）');
  const R = typeof batchLots === 'function' ? (batchLots(ORDERS, PRICES, { start: '2026-09-15', end: '2026-09-24', all: false }) || {}) : {};
  const spOf = (RR, sp) => ((RR && RR.specs) || []).find(x => x.spec === sp) || {};
  const lotsOf = sp => (spOf(R, sp).lots || []);
  const lot = code => [S20, S12].map(lotsOf).reduce((a, b) => a.concat(b), []).find(l => l.code === code) || null;
  const A = lot('SJ-RK0911-03'), B = lot('SJ-RK0917-01'), C = lot('SJ-RK0910-01');
  ok(A && near(A.inW, EXP.A.in) && lotsOf(S20).filter(l => l.code === 'SJ-RK0911-03').length === 1, '同单同规格两行合成一批（A 30.100 吨，只一批）');
  ok(A && near(A.cost, 3420) && !A.est, 'A 已结算：成本 3420，不带「估」');
  ok(B && near(B.cost, 3450) && B.est === true, 'B 没结算：按入库日指导价 3450 暂估，带「估」');
  ok(A && near(A.g0, 3380) && B && near(B.g0, 3450), '入库日指导价：A 3380（09-11 沿用 09-10）、B 3450');
  const o3 = [A, B].map(l => ((l && l.outs) || []).find(o => o.code === 'XS-0922-01')).filter(Boolean);
  ok(o3.length === 2 && near(o3[0].w + o3[1].w, 20) && o3.some(o => near(o.w, 10.1)) && o3.some(o => near(o.w, 9.9)), '一行出库拆两批：XS-0922-01 20 吨 = A 10.1 + B 9.9（先进先出）');
  ok(A && near(A.outW, 30.1) && near(A.left, 0) && B && near(B.outW, 14.9) && near(B.left, 13.7), '已出 / 剩余：A 30.1 / 0，B 14.9 / 13.7');
  ok(A && near(A.gpSum, EXP.A.gpSum) && near(A.gpTon, EXP.A.gpTon, 0.02), 'A 合计毛利 4252、每吨 141.26（按每次分摊售价 − 成本）');
  ok(B && near(B.gpSum, EXP.B.gpSum) && near(B.gpTon, EXP.B.gpTon, 0.02), 'B 缺售价的 5 吨不算毛利：合计 891、每吨 90（吨照分摊）');
  const o4 = B && (B.outs || []).find(o => o.code === 'XS-0923-01');
  ok(o4 && near(o4.w, 5) && !(Number(o4.sale) > 0), 'B 缺售价那次出库：吨数照分摊 5 吨，售价空');
  // 审核 09-24 定（#249 第 2 件，Codex 正式回复优先）：主指标 = 按每次分摊出库吨加权的出库日指导价 − 入库日指导价；最后一次出库日价另列「末次参考」
  //   A：(12×3440 + 8×3470 + 10.1×3500) ÷ 30.1 − 3380 = 88.11
  ok(A && near(A.gChg, 88.11) && near(A.gLast, 3500), '指导价入→出：A 主指标按分摊吨加权 ↑88.11；末次参考 3500（现在 gChg=' + (A && A.gChg) + '）');
  const um = (spOf(R, S12).unmatched || []);
  ok(C && near(C.gpSum, -50) && um.length === 1 && near(um[0].w, 2), '超卖：C 5 吨进批次（−50），多出的 2 吨单列「未对上批次」，不进任何批次毛利');
  const allCodes = JSON.stringify(R);
  ok(typeof batchLots === 'function' && !/XS-0922-09/.test(allCodes) && !/ZF-0922-01/.test(allCodes), '作废单、直发单不算（不出现在任何批次里）');
  // 同源：和先进先出盈亏引擎逐规格剩余吨一致（2026-10-03 V1-2：fifoRemain 已删，参照改成 shared/fifo.js；手算 13.7 / 2 不变）
  const FF = require('../shared/fifo.js');
  const FRR = FF.fifoBuild(ORDERS, (it, o) => PR.lineCost(it, o.date, PRICES), { asOf: '2026-09-24' }), FRL = FF.fifoLeft(FRR);
  const FR = { [S20]: { weight: ((FRL[S20] || {}).milli || 0) / 1000 }, [S12]: { over: FRR.outs.filter(x => x.key === S12).reduce((s, x) => s + (x.reasons.UNMATCHED || 0), 0) / 1000 } };
  const Rall = typeof batchLots === 'function' ? (batchLots(ORDERS, PRICES, { start: '0000-00-00', end: '2026-09-24', all: false }) || {}) : {};
  const left20 = (spOf(Rall, S20).lots || []).reduce((s, l) => s + Number(l.left || 0), 0);
  ok(typeof batchLots === 'function' && near(left20, (FR[S20] || {}).weight) && near((spOf(Rall, S12).unmatched || []).reduce((s, x) => s + Number(x.w || 0), 0), (FR[S12] || {}).over),
    '同源：Φ20 剩余合计 = shared/fifo.js 13.7；Φ12 未对上 = 引擎 UNMATCHED 2（排序、扣减顺序同一套）（' + FR[S20].weight + ' / ' + FR[S12].over + '）');
  ok(near(FR[S20].weight, 13.7) && near(FR[S12].over, 2), '引擎手算：Φ20 剩 13.7、Φ12 超卖 2');
  // 区间挑批次
  const R2 = typeof batchLots === 'function' ? (batchLots(ORDERS, PRICES, { start: '2026-09-15', end: '2026-09-24', all: true }) || {}) : {};
  const allLots = [S20, S12].map(sp => (spOf(R2, sp).lots || [])).reduce((a, b) => a.concat(b), []);
  ok(allLots.length === 1 && allLots[0].code === 'SJ-RK0917-01', '「全部在库」：只剩余 > 0 的批次（B）');
  const R3 = typeof batchLots === 'function' ? (batchLots(ORDERS, PRICES, { start: '2026-09-19', end: '2026-09-21', all: false }) || {}) : {};
  const n3 = [S20, S12].map(sp => (spOf(R3, sp).lots || []).length).reduce((a, b) => a + b, 0);
  ok(typeof batchLots === 'function' && n3 === 0, '本期挑批次：09-19～09-21 没有出库也没有入库 → 0 批');
  const R4 = typeof batchLots === 'function' ? (batchLots(ORDERS, PRICES, { start: '2026-09-15', end: '2026-09-16', all: false }) || {}) : {};
  const A4 = (spOf(R4, S20).lots || []).find(l => l.code === 'SJ-RK0911-03');
  ok(A4 && near(A4.outW, 12) && !(spOf(R4, S20).lots || []).some(l => l.code === 'SJ-RK0917-01'), '期末截断：截到 09-16，A 只算 09-16 那 12 吨；09-17 入库的 B 不出现');

  ok(R.sum && Number(R.sum.earn) === 2 && Number(R.sum.lose) === 1, '顶上「赚 2 批 · 亏 1 批」（A、B 赚，C 亏；未出库的不算）');
  ok(R.sum && !Object.keys(R.sum).some(k => /gp|gross|profit|毛利/i.test(k)), '顶上不放总毛利（和经营概况对不上，审核定）');
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const fnText = t => { const i = t.indexOf('function batchLots('); if (i < 0) return ''; let d = 0, j = t.indexOf('{', i); for (let k = j; k < t.length; k++) { if (t[k] === '{') d++; else if (t[k] === '}') { d--; if (!d) return t.slice(i, k + 1); } } return ''; };
  const f1 = fnText(src('miniprogram/utils/price.js')), f2 = fnText(src('cloudfunctions/api/price.js'));
  ok(f1 && f1 === f2, 'batchLots 小程序 / api 两份逐字一致（' + (f1 ? (f2 ? (f1 === f2 ? '一致' : '不一致') : 'api 没有') : '小程序没有') + '）');

  // ════ A2 反证（Codex 第七八轮正式回复（09-24）第 3 部分两个阻断项 + 同日先后）════
  console.log('\nA2 · 反证：先出后入、同日先后、半批缺成本');
  const BL = (ords, prs, o) => typeof batchLots === 'function' ? (batchLots(ords, prs, o) || {}) : {};
  const lotsAll = RR => ((RR && RR.specs) || []).reduce((a, sp) => a.concat(sp.lots || []), []);
  const umAll = RR => ((RR && RR.specs) || []).reduce((a, sp) => a.concat(sp.unmatched || []), []);
  const flagged = y => !!(y && (y.pending || y.uncertain || y.unsure || y.sameDay));   // 字段名代码定：待定 / 先后不明标记
  const pendAll = RR => ((RR && RR.specs) || []).reduce((a, sp) => a.concat(sp.pending || []), []).concat((RR && RR.pending) || []);   // 审核 09-24 定：同日先后不明单列「待定」（字段名代码定）
  // ① 先出后入：09-01 出 1 吨，09-02 才入同规格 1 吨 → 这笔出库进「未对上」，不进 09-02 批次
  const S25 = 'Φ25×12000';
  const PR25 = [P(25, '2026-09-01', 3300)];
  const Rf = BL([IN('f-i', 'SJ-RK0902-01', '2026-09-02', [{ spec: S25, weight: 1, settled: true, costPrice: 3300 }]), OUT('f-o', 'XS-0901-01', '2026-09-01', S25, 1, 3500)],
    PR25, { start: '2026-09-01', end: '2026-09-24', all: false });
  const Lf = lotsAll(Rf).find(l => l.code === 'SJ-RK0902-01');
  ok(typeof batchLots === 'function' && !(Lf && (Lf.outs || []).some(y => y.code === 'XS-0901-01')), '先出后入：09-01 的出库不许分进 09-02 才入库的批次');
  const rdAll = RR => ((RR && RR.specs) || []).reduce((a, sp) => a.concat(sp.repaid || []), []);
  ok(!umAll(Rf).some(u => u.code === 'XS-0901-01') && rdAll(Rf).some(u => u.code === 'XS-0901-01' && near(u.w, 1)), '先出后入（问820 借货补还）：09-01 出库 1 吨不再列「未对上」，改列「借货补还」1 吨（现在：未对上=' + JSON.stringify(umAll(Rf).map(u => u.code)) + '，补还=' + JSON.stringify(rdAll(Rf).map(u => u.code)) + '）');
  ok(Lf && near(Lf.outW, 0) && near(Lf.left, 0) && near(Lf.repayW, 1) && (Lf.repay || []).some(y => y.code === 'XS-0901-01' && near(y.w, 1)), '先出后入：不许当普通出库分进 09-02 的批次（outs 空、outW 0），只许以补还的形式出现（repay 1 吨，问820）；剩余取引擎层，剩 0');
  // 问820 守恒：每批 入＝出＋补还＋剩
  const cons = RR => lotsAll(RR).every(l => near(Number(l.inW), Number(l.outW) + Number(l.repayW || 0) + Number(l.left)));
  ok(cons(Rf) && cons(R) && cons(R4), '借货补还守恒：每批 入＝出＋补还＋剩（先出后入那批 1＝0＋1＋0；A/B/C 批同样成立）');
  // 反例：后面没有同规格入库 → 这笔出库仍待核／未对上，不凭空补还
  const Rn = BL([OUT('n-o', 'XS-0901-02', '2026-09-01', S25, 1, 3500)], PR25, { start: '2026-09-01', end: '2026-09-24', all: false });
  ok(umAll(Rn).some(u => u.code === 'XS-0901-02' && near(u.w, 1)) && !rdAll(Rn).length, '反例：后面没有同规格入库 → 出库仍列「未对上」，补还为空（现在：未对上=' + JSON.stringify(umAll(Rn).map(u => u.code)) + '）');
  // ② 同日先后：09-03 同一天入 1 吨、出 1 吨，此前没货、没有现场时刻 → 不按单号猜先后
  const Rs = BL([IN('s-i', 'SJ-RK0903-02', '2026-09-03', [{ spec: S25, weight: 1, settled: true, costPrice: 3300 }]), OUT('s-o', 'XS-0903-01', '2026-09-03', S25, 1, 3500)],
    PR25, { start: '2026-09-01', end: '2026-09-24', all: false });
  const Ls = lotsAll(Rs).find(l => l.code === 'SJ-RK0903-02');
  const ys = Ls && (Ls.outs || []).find(y => y.code === 'XS-0903-01');
  ok(typeof batchLots === 'function' && !(ys && !flagged(ys)), '同日先后不明：出库不许静默分进同日单号更大的入库批次（进了就得带待定标记）');
  ok(pendAll(Rs).some(u => u.code === 'XS-0903-01') && !umAll(Rs).some(u => u.code === 'XS-0903-01') && !ys, '同日先后不明（审核 09-24 定）：这笔出库单列「待定」，不进任何批次、也不算「未对上」（现在：待定 ' + JSON.stringify(pendAll(Rs).map(u => u.code)) + '、未对上 ' + JSON.stringify(umAll(Rs).map(u => u.code)) + '）');
  ok(Rs.sum && Number(Rs.sum.earn) === 0 && Number(Rs.sum.lose) === 0, '同日先后不明：待定的不算进任何批次毛利、赚 / 亏批数（现在：赚 ' + (Rs.sum && Rs.sum.earn) + '）');
  // ③ 半批缺成本：同单同规格 2 吨，1 吨结算 3000、1 吨缺价（Φ16 无指导价）；出 2 吨售 4000 → 不许报「赚 1 批、合计 2000」
  const S16 = 'Φ16×12000';
  const Rh = BL([IN('h-i', 'SJ-RK0908-01', '2026-09-08', [{ spec: S16, weight: 1, settled: true, costPrice: 3000 }, { spec: S16, weight: 1 }]), OUT('h-o', 'XS-0909-01', '2026-09-09', S16, 2, 4000)],
    [], { start: '2026-09-01', end: '2026-09-24', all: false });
  const Lh = lotsAll(Rh).find(l => l.code === 'SJ-RK0908-01');
  ok(Lh && !near(Lh.gpSum, 2000), '半批缺成本：整批合计毛利不许报 2000（缺价吨不能用有价吨的 3000 顶）（现在：' + (Lh && Lh.gpSum) + '）');
  const cov = Lh ? [Lh.pricedW, Lh.costW, Lh.coverW].find(v => v !== undefined && v !== null) : undefined;
  ok(Lh && (Lh.costPending === true || Lh.costTbd === true) && near(cov, 1), '半批缺成本：标「成本待核」，可计毛利只覆盖 1 吨（字段名代码定）');
  ok(Rh.sum && Number(Rh.sum.earn) === 0 && Number(Rh.sum.lose) === 0, '半批缺成本：不算进赚 / 亏批数（现在：赚 ' + (Rh.sum && Rh.sum.earn) + '）');

  // ════ B 服务端权限 + 页面静态 ════
  console.log('\nB · 服务端 qBatchPnl 权限、页面静态');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U0 = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U0('bt', 'boss', { orgUnit: '公司领导' }), U0('bb', 'boss', { orgUnit: '电商分公司' }), U0('a', 'admin'), U0('s', 'sales', { orgUnit: '电商分公司' }), U0('k', 'keeper'), U0('p', 'purchase'),
    U0('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司' })];
  S.orders = JSON.parse(JSON.stringify(ORDERS)); S.prices = [];
  const q = async who => { as(who); return api.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); };
  let rq = await q('o-bt');
  ok(rq && rq.ok && rq.data && Array.isArray(rq.data.specs), '公司领导 qBatchPnl：拿得到（' + ((rq && rq.msg) || 'ok') + '）');
  rq = await q('o-a'); ok(rq && rq.ok, '运维 qBatchPnl：拿得到');
  for (const who of ['o-bb', 'o-s', 'o-k', 'o-p', 'o-g']) {
    rq = await q(who);
    ok(rq && !rq.ok && !/SJ-RK/.test(JSON.stringify(rq)), who + ' qBatchPnl：拒，不带任何批次（' + ((rq && rq.msg) || 'ok') + '）');
  }
  const rq0 = await q('o-bt');
  ok(rq0 && rq0.ok && !/driver|Phone|party|customer|salesOpenid/.test(JSON.stringify(rq0.data || {})), 'qBatchPnl 只下发单号、日期、吨、价，不带客户、司机、电话、经办人');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report/index.wxml'), 'utf8');
  // 2026-09-27 T4：标签改「先进先出测算／非实物批次追踪」，导出 Excel 按钮随正式导出暂停下掉（d421）
  // 18号定稿：批次并入「毛利从哪来」，成本层说明替代旧独立块，毛利与扣资金成本后收益分列。
  ok(/毛利从哪来/.test(W) && !/账面成本层，不等于实物批次/.test(W) /* 10-09 用户令删该灰字 */
    && /v\.fifoG/.test(W) && /怎么算的/.test(W) && /扣资金成本后/.test(W) /* 问965 E：列头「FIFO 成本」随三列表撤，FIFO 口径改由毛利旁「怎么算的」半屏承载 */
    && !/bindtap="exportBatchXls"/.test(W.replace(/<!--[\s\S]*?-->/g, '')),
    '新版批次归入毛利块，注明非实物批次、区分资金成本收益，正式导出继续暂停');
  ok(!/这是分摊|不是实物|仅供参考/.test(W), '静态：不写说明句（分摊口径只在规格里）');

  // ════ C 导出 ════
  console.log('\nC · 导出（export 云函数）');
  // 2026-09-27 T4：这里测 65 落地后复用的正式导出排版，去掉写死拒那一行再加载；真文件一律拒见 d421
  const ex = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF] });
  const up = []; const _up = SDK.uploadFile; SDK.uploadFile = async o => { up.push(o); return _up(o); };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '电商分公司' }), U('a', 'admin'), U('s', 'sales'), U('k', 'keeper')];
  S.orders = []; S.oplogs = []; S.exportLogs = [];
  // 2026-09-24 D25 ⑥：先按各人身份调 api.qBatchPnl 拿凭证（服务端算好、存进 exports），导出只传凭证号
  const apiC = load('cloudfunctions/api/index.js');
  S.orders = JSON.parse(JSON.stringify(ORDERS)); S.prices = [];
  S.users.push(U('bt2', 'boss', { orgUnit: '公司领导' }));
  const vOf = async who => { as(who); const q0 = await apiC.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); return (q0 && q0.ok && q0.data && q0.data.voucher) || ''; };
  const vTop = await vOf('o-bt'), vAdm = await vOf('o-a');
  ok(!!vTop && !!vAdm, 'qBatchPnl 回凭证号（' + vTop + '）');
  const q1 = (await (async () => { as('o-bt'); return apiC.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); })()).data || {};
  ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(q1.asOf || '') && /^[0-9a-f]{8}$/.test(q1.ver || '') && q1.method === '先进先出测算', 'D25 ⑤：qBatchPnl 带取数截至、版本号、匹配方式（' + q1.asOf + ' / ' + q1.ver + '）');
  // D25 ⑤ 重估版：B 批暂估转结算（3450 估 → 结算 3465）后同一期间再查，版本变、标「重估版」，写明上次版本和取数时刻
  const iB = S.orders.find(o => o._id === 'i2'); const it0 = JSON.stringify(iB.items);
  iB.items = [{ spec: S20, weight: 28.6, settled: true, costPrice: 3465 }];
  const lg0 = iB.logs; iB.logs = (iB.logs || []).concat([{ t: new Date(Date.now() + 1000), act: '结算回填', by: '物采', note: '' }]);
  const q2 = (await (async () => { as('o-bt'); return apiC.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); })()).data || {};
  // 2026-09-24 返修 18（审核 5d-18）：只标「重估版」三个字，不写猜的原因；原因标在具体那一批上（真的结算时刻）
  const rvLots = [].concat(...(q2.specs || []).map(sp => sp.lots)).filter(L => L.revalMark);
  ok(q2.ver && q2.ver !== q1.ver && q2.rev === '重估版', 'D25 ⑤：暂估转结算后再查 → 版本变、只标「重估版」（' + q2.rev + '）');
  ok(rvLots.length >= 1 && rvLots.some(L => L.code === iB.code && /^结算 \d{2}-\d{2} \d{2}:\d{2}$/.test(L.reval)), '返修 18：变了的那一批标「重估」+ 实际原因和时刻（' + rvLots.map(L => L.code + ' ' + L.reval).join('；') + '）');
  // 2026-09-25 返修 35（审核 5k）：第二个人（第二次）打开，版本没变——签和原因照样在；Excel 那批也标「重估」
  const q3 = (await (async () => { as('o-a'); return apiC.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); })()).data || {};
  const rv3 = [].concat(...(q3.specs || []).map(sp => sp.lots)).filter(L => L.revalMark);
  ok(q3.ver === q2.ver && q3.rev === '重估版' && rv3.some(L => L.code === iB.code && L.reval === rvLots.find(x => x.code === iB.code).reval), '35-1 版本没变再打开（换一个人）：「重估版」和那一批的「重估 + 原因」都还在（' + rv3.map(L => L.code + ' ' + L.reval).join('；') + '）');
  const P35 = require('../miniprogram/utils/price.js'), xr35 = P35.batchPnlRows(q3);
  ok(P35.BATCH_HEADER[P35.BATCH_HEADER.length - 1] === '重估' && xr35.some(x => x[1] === iB.code && /^重估 结算 /.test(x[x.length - 1])) && xr35.filter(x => x[1] !== iB.code).every(x => x[x.length - 1] === '' || rv3.some(L => L.code === x[1])), '35-2 Excel 里变了的那批标「重估 + 原因」，没变的空着');
  const lst = (S.batchPnlVouchers || []).find(x => x.type === 'last');
  ok(lst && lst.prevSigs && lst.marks && Object.keys(lst.marks).length === rv3.length, '35-3 「上次版本」留上一版指纹和这次变了哪几批');
  ok(!(S.exports || []).some(x => x.type === 'batchpnlv') && (S.batchPnlVouchers || []).some(x => x.type === 'voucher'), '返修 29：凭证存在 batchPnlVouchers，不进 exports（Mac 端同步线的文件索引）');
  iB.items = JSON.parse(it0); iB.logs = lg0;
  const XT = 'batchpnl';
  const FAKE = [['Φ20×12000', 'SJ-RK0911-03', '先进先出测算', '2026-09-11', 30.1, 3420, '', '', 3380, '2026-09-16', 'XS-0916-01', 12, 3560, 3440, 120, 88.11, '', 987654, 987654321, 0]];
  const xls = async (who, v, extra) => { up.length = 0; as(who); return ex.main(Object.assign({ type: XT, voucher: v, rows: FAKE, fileName: '批次价格涨跌' }, extra || {})); };
  const readX = () => { try { const o = up[up.length - 1]; if (o && o.fileContent) { const wb = XLSX.read(o.fileContent, { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }); } } catch (e) {} return []; };
  let r = await xls('o-bt', vTop, { start: '2026-01-01', end: '2026-12-31' });
  let aoa = readX();
  const hdrRow = aoa.findIndex(x => (x || []).indexOf('规格') >= 0 && (x || []).some(c => /批次/.test(String(c))));   // 表头上面有标题行、说明行
  const hdr = hdrRow >= 0 ? aoa[hdrRow].join('|') : '';
  const txt = aoa.map(x => (x || []).join('|')).join('\n');
  ok(r && r.ok && up.length === 1, '公司领导导出 Excel：成功（' + ((r && r.msg) || 'ok') + '）');
  // 问1166 旧：  ok(['规格', '批次', '匹配方式', '入库日', '入库吨', '成本价', '暂估', '成本待核', '入库日指导价', '出库日', '出库单号', '分摊吨', '售价', '出库日指导价', '售价高低', '指导价涨跌（按出库吨加权）', '末次参考', '今日参考',
  //     '每吨测算毛利（未扣资金成本）', '合计测算毛利（未扣资金成本）', '剩余吨'].every(h => hdr.indexOf(h) >= 0) && hdr.indexOf('参考指导价（末次 / 今日）') < 0, 'Excel 列齐（D25 ③④⑥：加「匹配方式」「成本待核」；返修 17：「末次参考」「今日参考」分两列；毛利叫测算毛利（未扣资金成本））');
  ok(['规格', '批次', '匹配方式', '入库日', '入库吨', '成本价', '暂估', '成本未全', '入库日指导价', '出库日', '出库单号', '分摊吨', '售价', '出库日指导价', '售价高低', '指导价涨跌（按出库吨加权）', '末次参考', '今日参考',
    '每吨测算毛利（未扣资金成本）', '合计测算毛利（未扣资金成本）', '剩余吨'].every(h => hdr.indexOf(h) >= 0) && hdr.indexOf('参考指导价（末次 / 今日）') < 0 && !/待核|磅差|‰/.test(txt), 'Excel 列齐（D25 ③④⑥：加「匹配方式」「成本未全」〔问1166 起原「成本待核」改此名〕；返修 17：「末次参考」「今日参考」分两列；毛利叫测算毛利（未扣资金成本）；整表不含 待核／磅差／‰）');
  ok(/取数截至 \d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(txt) && /版本 [0-9a-f]{8}/.test(txt) && /先进先出测算/.test(txt), '表头上带「取数截至」「版本」「先进先出测算」（D25 ⑤⑥）');
  ok(hdrRow >= 0 && aoa.length - 1 - hdrRow >= 7 && /未对上批次/.test(txt), 'Excel 一行一次分摊（≥ 7 行），「未对上批次」单列');
  ok(!/987654/.test(txt), '★ 反例：前端把毛利改大塞进 rows —— 服务端不收，表里没有 987654（D25 ⑥）');
  ok(/统计期间：2026-09-15 至 2026-09-24/.test(txt) && r.fileName && /20260915-20260924/.test(r.fileName), '★ 反例：拿本期凭证、事件里改成全年 —— 表和文件名都按凭证的期间（' + (r.fileName || '') + '）');
  r = await xls('o-a', vAdm); ok(r && r.ok, '运维导出 Excel：成功');
  r = await xls('o-bt2', vTop);
  ok(r && !r.ok && up.length === 0, '★ 反例：拿别人的凭证导 —— 拒、不生成文件（' + ((r && r.msg) || 'ok') + '）');
  const V = (S.batchPnlVouchers || []).find(x => x._id === vTop); const at0 = V && V.atMs; if (V) V.atMs = Date.now() - 31 * 60000;
  r = await xls('o-bt', vTop);
  ok(r && !r.ok && up.length === 0, '★ 反例：拿 31 分钟前的旧查询结果导 —— 拒、不生成文件（' + ((r && r.msg) || 'ok') + '）');
  if (V) V.atMs = at0;
  r = await xls('o-bt', '');
  ok(r && !r.ok && up.length === 0, '　不带凭证只带 rows：拒');
  for (const who of ['o-bb', 'o-s', 'o-k']) {
    r = await xls(who, vTop);
    ok(r && !r.ok && r.msg === '无权限或不存在' && up.length === 0, who + ' 导出 Excel：服务端拒「无权限或不存在」，不生成文件（现在：' + ((r && r.msg) || 'ok') + '）');
  }
  // Word：分公司领导照导，但「批次价格涨跌」那一节服务端丢掉
  const SEC = '批次价格涨跌';   // TODO 那一节的标题
  const REP = { title: '经营报告', sub: '09-15 — 09-24', sections: [{ key: 'sum', h: '经营概况', lines: ['x'] }, { key: 'batchpnl', h: '四、' + SEC, lines: ['前端写的 987654 元'] }] };
  // export 的 buildReportDocx 用 zipStore 存（不压缩），document.xml 原样在包里；lab 的 adm-zip 版本没有 getEntry / readAsText，直接读原文（以后改成压缩的话换 fflate 解）
  const docText = () => { const o = up[up.length - 1]; return o && o.fileContent ? Buffer.from(o.fileContent).toString('utf8') : ''; };
  up.length = 0; as('o-bt'); r = await ex.main({ type: 'report', report: REP, batchVoucher: vTop, fileName: '经营报告' });
  const tTop = docText();
  ok(r && r.ok && tTop.indexOf(SEC) >= 0, '公司领导导出 Word：有「批次价格涨跌」这一节');
  ok(tTop.indexOf('987654') < 0 && tTop.indexOf('SJ-RK0911-03') >= 0 && /先进先出测算/.test(tTop) && /取数截至/.test(tTop), '★ Word 这一节按凭证换成服务端算的（前端写的 987654 不在，批次单号、先进先出测算、取数截至在）（D25 ⑥）');
  up.length = 0; as('o-bt'); r = await ex.main({ type: 'report', report: REP, batchVoucher: 'nope', fileName: '经营报告' });
  ok(r && r.ok && docText().indexOf(SEC) < 0 && docText().indexOf('987654') < 0, '　凭证不对：这一节整节丢掉，别的照导');
  up.length = 0; as('o-bb'); r = await ex.main({ type: 'report', report: REP, batchVoucher: vTop, fileName: '经营报告' });
  const tBr = docText();
  ok(r && r.ok && tBr.indexOf('经营概况') >= 0, '分公司领导导出 Word：整份照旧能导');
  ok(tTop.indexOf(SEC) >= 0 && tBr.indexOf(SEC) < 0, '分公司领导的 Word 没有这一节：前端带进来也被服务端丢掉（前提：公司领导那份有）');
  SDK.uploadFile = _up;


  // 2026-09-25 返修 32 之前：审核 5h 派的第 31 条——设计 d265 E 段（AI 带「先进先出测算」）原样抄进
  // ════ E · AI 回答也带匹配方式（云会话设计 09-25 补；审核结论第 2 节第 1 条：规格第八节第 3 行「卡片、Word、Excel、AI 都带」）════
  //   Word 那一节带「先进先出测算」上面 C 段已断（凭证换节那条）；这里补 AI 两处：批次毛利、入库批次（都是 batchLots 算的分析批次，不是实物批次）
  console.log('\nE · AI 回答带「先进先出测算」');
  const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
  const asst = require(path.join(AI, 'assistant.js')), aiData = require(path.join(AI, 'data.js'));
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U0('bt', 'boss', { orgUnit: '公司领导' })];
  S.orders = JSON.parse(JSON.stringify(ORDERS)); S.prices = JSON.parse(JSON.stringify(PRICES));
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  const meTop = S.users[0];
  const envTop = { orders: aiData.orders, ownOrders: () => aiData.scopedOrders(meTop), prices: aiData.prices, plans: () => aiData.scopedPlans(meTop), priceDocs: () => aiData.all('prices', {}) };
  as('o-bt');
  const am = await asst.answer(meTop, 'margin', { groupBy: 'batch', from: '2026-09-15', to: '2026-09-24' }, '2026-09-24', envTop);
  const amRows = (am && am.table) || [];
  ok(amRows.length > 0 && amRows.every(x => Object.values(x).indexOf('先进先出测算') >= 0) && /先进先出测算/.test(String(am.text || '')),
    'AI 批次毛利：文字和表格每行都带「先进先出测算」（' + amRows.length + ' 行）');
  const ib = await asst.answer(meTop, 'inboundBatches', { spec: S20, n: 5 }, '2026-09-24', envTop);
  const ibRows = (ib && ib.table) || [];
  // 审核 09-25 云端定（审核结论 5h）：要带、计红——getInboundBatches 用的就是 batchLots 算的分析批次（返修第 31 条）
  ok(ibRows.length > 0 && ibRows.every(x => Object.values(x).indexOf('先进先出测算') >= 0),
    'AI 入库批次：每批都带匹配方式「先进先出测算」（现在：' + (ibRows[0] ? Object.keys(ibRows[0]).join('、') : '无表') + '）');

  console.log(bad ? '\n❌ d265 有 ' + bad + ' 处不对' : '\n✅ d265 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
