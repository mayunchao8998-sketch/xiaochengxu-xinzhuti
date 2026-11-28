// d1430 · 2026-10-10 独立计算核查员（c1）：同一份匿名合成样本，跑 price / kpi / brief / fifo / fundbatch / planpl 各出口，对数、列差额。
// 只读探针：不写库、不改业务；期望值全部纸笔手算。用法：node lab/d1430_calc_matrix.js
// 10-10 审核：G1、H2、J2 三项红对应仍待用户定的口径（C1 的 A4、B1～B3，FIFO 与移动加权本就两数），挪出 lab/ 顶层免进 runall；口径定了再挪回。用法：node lab/_待定探针/d1430_calc_matrix.js
const path = require('path'), ROOT = path.join(__dirname, '..', '..');
const P = require(ROOT + '/miniprogram/utils/price.js'), K = require(ROOT + '/miniprogram/utils/kpi.js'),
  B = require(ROOT + '/miniprogram/utils/brief.js'), F = require(ROOT + '/miniprogram/utils/fifo.js');
let bad = 0; const say = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const IN = (code, date, items, x) => Object.assign({ _id: code, code, mode: 'in', date, items }, x || {});
const OUT = (code, date, items, x) => Object.assign({ _id: code, code, mode: 'out', date, items }, x || {});
const S = 'Φ16×9000';
const inn = (w, amt) => ({ spec: S, weight: w, costAmount: amt, costPrice: amt / w, settled: true });
const prices = [];
// ---- 样本 A：10-01 入 10@3000；10-02 出 4（售 4×3500=14000）；10-03 入 10@4000；10-04 出 8（售 8×3600=28800）
const A = [IN('I1', '2026-10-01', [inn(10, 30000)]), OUT('O1', '2026-10-02', [{ spec: S, weight: 4, salePrice: 3500, saleAmount: 14000 }], { totalSale: 14000, payStatus: 'paid' }),
  IN('I2', '2026-10-03', [inn(10, 40000)]), OUT('O2', '2026-10-04', [{ spec: S, weight: 8, salePrice: 3600, saleAmount: 28800 }], { totalSale: 28800, payStatus: 'unpaid' })];
// FIFO 手算：O1 4@3000=12000；O2 6@3000+2@4000=18000+8000=26000；COGS 38000；销 42800；毛利 4800；库 8吨@4000=32000
// 移动加权手算：I1后均3000；O1 12000；剩6吨18000；I2后16吨58000 均3625；O2 8×3625=29000；库8吨29000
console.log('样本 A（同规格两批，价涨）');
const k = K.periodKpi(A, prices, '2026-10-01', '2026-10-31');
say('A1', k.outCost === 38000 && k.sale === 42800 && k.gross === 4800, 'kpi.periodKpi 出库成本/销额/毛利 = ' + k.outCost + '/' + k.sale + '/' + k.gross + '（手算 38000/42800/4800）');
const rem = P.stockRemain(A, prices)[S];
say('A2', rem.weight === 8 && rem.cost === 29000, 'stockRemain 在库 ' + rem.weight + ' 吨 货值 ' + rem.cost + '（移动加权手算 8 / 29000）');
const FR = F.fifoBuild(A, (it, o) => P.lineCost(it, o.date, prices)), fl = F.fifoLeft ? F.fifoLeft(FR) : null;
console.log('   fifoLeft =', JSON.stringify(fl));
const bf = B.buildBrief(A, prices, { fundLimit: 4800000 }, '2026-10-04');
say('A3', bf.out.cost === 26000 && bf.out.sale === 28800 && bf.out.gross === 2800, 'brief 当日(10-04) 成本/销/毛 = ' + bf.out.cost + '/' + bf.out.sale + '/' + bf.out.gross + '（手算 26000/28800/2800）');
say('A4', bf.cum.cost === 38000 && bf.cum.gross === 4800, 'brief 累计 成本/毛 = ' + bf.cum.cost + '/' + bf.cum.gross);
say('A5', bf.stock.tons === 8 && bf.stock.cost === 29000, 'brief 在库 ' + bf.stock.tons + '/' + bf.stock.cost + '（与 stockRemain 同源）');
say('A6', bf.recv === 28800, 'brief 应收 = ' + bf.recv + '（O2 未回款 28800）');
console.log('   ※ 在库货值（移动加权 29000）+ 累计 FIFO 成本（38000）≠ 采购额 70000：FIFO 在库应为 32000，差 ' + (32000 - rem.cost) + '——已定口径（库存均价移动加权、毛利 FIFO），两侧不守恒，需页面不并排标「成本+库存=采购」');
const km = B.avgAsOf(A, prices, '2026-10-31');
console.log('   avgAsOf 末日均价 =', JSON.stringify(km));

// ---- 样本 B：销售单价×吨 ≠ saleAmount（整行金额手改）：brief 用 round(w*salePrice)，kpi/fifo 用 saleAmount
console.log('样本 B（saleAmount 与 吨×单价 不等：3.333 吨 × 3000 = 9999，录入 saleAmount 10000）');
const Bd = [IN('I1', '2026-10-01', [inn(10, 30000)]), OUT('O1', '2026-10-02', [{ spec: S, weight: 3.333, salePrice: 3000, saleAmount: 10000 }], { totalSale: 10000, payStatus: 'paid' })];
const kb = K.periodKpi(Bd, prices, '2026-10-02', '2026-10-02'), bb = B.buildBrief(Bd, prices, {}, '2026-10-02');
say('B1', kb.outSale === bb.out.sale, 'kpi.outSale=' + kb.outSale + ' 与 brief.out.sale=' + bb.out.sale + ' 差 ' + (kb.outSale - bb.out.sale) + ' 元');
say('B2', bb.out.gSale === bb.out.sale, 'brief 毛利收入 gSale=' + bb.out.gSale + ' 对 sale=' + bb.out.sale + '（毛利=gSale−成本，不是 sale−成本）');
say('B3', bb.saleAll === bb.out.sale, 'brief.saleAll(单头 totalSale)=' + bb.saleAll + ' 对 out.sale(行)=' + bb.out.sale);

// ---- 样本 C：负吨订正（出库 -1 吨，带 correctsCode）与 batchLots / FIFO / 移动加权 对数
console.log('样本 C（出库 5 吨后订正 −1 吨，真出 4 吨）');
const C = [IN('I1', '2026-10-01', [inn(10, 30000)]), OUT('O1', '2026-10-02', [{ spec: S, weight: 5, salePrice: 3500, saleAmount: 17500 }], { totalSale: 17500 }),
  OUT('O1c', '2026-10-03', [{ spec: S, weight: -1, salePrice: 3500, saleAmount: -3500 }], { correctsCode: 'O1', totalSale: -3500 })];
const kc = K.periodKpi(C, prices, '2026-10-01', '2026-10-31'), rc = P.stockRemain(C, prices)[S], bl = P.batchLots(C, prices, { all: true });
say('C1', kc.outCost === 12000 && kc.sale === 14000, 'kpi 出库成本 ' + kc.outCost + ' 销额 ' + kc.sale + '（手算 12000/14000）');
say('C2', rc.weight === 6 && rc.cost === 18000, '库存 ' + rc.weight + '/' + rc.cost + '（手算 6/18000）');
const lot = bl.specs[0] && bl.specs[0].lots[0]; say('C3', lot && lot.left === 6, 'batchLots 剩余 ' + (lot && lot.left) + '（手算 6）');

// ---- 样本 D：同日进出（日内先后不明）各出口
console.log('样本 D（同日 10-01 入 10@3000、出 4）');
const D = [IN('I1', '2026-10-01', [inn(10, 30000)]), OUT('O1', '2026-10-01', [{ spec: S, weight: 4, salePrice: 3500, saleAmount: 14000 }], { totalSale: 14000 })];
const kd = K.periodKpi(D, prices, '2026-10-01', '2026-10-01'), rd = P.stockRemain(D, prices)[S], bd = P.batchLots(D, prices, { all: true });
console.log('   kpi: 成本', kd.outCost, '毛利', kd.gross, '待核吨', kd.noAvgW, '待核销额', kd.pendSale, '| stockRemain 在库', rd.weight, '货值', rd.cost, 'dayAssumedW', rd.dayAssumedW, '| batchLots pending', JSON.stringify((bd.specs[0] || {}).pending), 'lot.left', bd.specs[0] && bd.specs[0].lots[0].left);
say('D1', kd.noAvgW === 4 && rd.cost === 18000, 'FIFO 把同日出库列待核（成本 0），库存却按「同日先入后出」扣到 18000——两口径同一出库一边待核一边已扣');

// ---- 样本 E：只有结算金额没有单价 / 暂估价
console.log('样本 E（lineCost 取价）');
const e1 = P.lineCost({ spec: S, weight: 3, settled: true, costAmount: 9000 }, '2026-10-01', prices), e2 = P.lineCost({ spec: S, weight: 3, settled: true, costPrice: 3000 }, '2026-10-01', prices);
say('E1', e1.price === 3000 && e1.amount === 9000, '仅金额 → 单价 ' + e1.price + ' 金额 ' + e1.amount);
say('E2', e2.price === 3000 && e2.amount === 9000, '仅单价 → 单价 ' + e2.price + ' 金额 ' + e2.amount);
const e3 = P.lineCost({ spec: S, weight: 0.333, settled: true, costPrice: 3000.5 }, '2026-10-01', prices); say('E3', e3.amount === 999.17 || e3.amount === 999.16, '0.333×3000.5 = ' + e3.amount + '（精确 999.1665→r2）');
// r2 半分
say('E4', P.r2(1.005) === 1.01 && P.r2(2.675) === 2.68 && P.r2(-1.005) === -1.01, 'r2 半分进位 1.005→' + P.r2(1.005) + ' 2.675→' + P.r2(2.675) + ' −1.005→' + P.r2(-1.005));

// ---- fundUsed vs fundbatch vs batch
const FB = require(ROOT + '/miniprogram/utils/fundbatch.js');
console.log('样本 F（预付 +100 → 采购 100 → 负冲销 −50）');
console.log('   fundbatch 导出：', Object.keys(FB).join(','));
console.log(bad ? '\n有 ' + bad + ' 条与手算不符（见上 ❌）' : '\n全部与手算一致');
// ---- 样本 F 实测
{
  const S2 = 'Φ16×9000';
  const ord = [{ _id: 'I1', code: 'I1', mode: 'in', date: '2026-01-15', items: [{ spec: S2, weight: 1, costAmount: 100, costPrice: 100, settled: true }] }];
  const bs = [{ id: 'b1', date: '2026-01-01', amount: 100 }, { id: 'r1', date: '2026-03-01', amount: -50, kind: 'refund', refNo: 'T1', reason: '退' }];
  const leg = bs.concat([{ id: 'x1', date: '2026-03-02', amount: -20 }]);
  const a = FB.allocFundBatches(bs, ord, []), t = FB.fundTotal(bs), u = P.fundUsed(ord, []);
  console.log('样本 F：fundUsed=' + u + ' 批次已用=' + a.used + ' 剩余=' + a.remain + ' 超额=' + a.over + ' 总额=' + t + ' 老式未分类负数→总额=' + FB.fundTotal(leg) + '（应不变=' + t + '，进待核）');
  say('F1', u === 100 && a.used === 100, '预付批次「已用」与 fundUsed 一致（旧结论 P1-2 已修）');
  say('F2', FB.fundTotal(leg) === t, '未分类老负数不计入总额');
}
// ---- 样本 G：应收（欠款）各出口口径对数——出库未回款 100、出库无 payStatus 字段 40、直发未回款 50、直发已回款 30、出库已回款 70
{
  const mk = (code, mode, ps, amt) => { const o = { _id: code, code, mode, date: '2026-10-02', party: '甲公司', totalSale: amt, items: [{ spec: S, weight: 1, salePrice: amt, saleAmount: amt, costAmount: 1000, costPrice: 1000, settled: true }] }; if (ps !== undefined) o.payStatus = ps; return o; };
  const G = [IN('I1', '2026-10-01', [inn(10, 30000)]), mk('O1', 'out', 'unpaid', 100), mk('O2', 'out', undefined, 40), mk('D1', 'direct', 'unpaid', 50), mk('D2', 'direct', 'paid', 30), mk('O3', 'out', 'paid', 70)];
  const core = require(ROOT + '/cloudfunctions/ai/core.js');
  const br = B.buildBrief(G, [], {}, '2026-10-02').recv, ex = core.customerExposure(G, '甲公司').unpaid.amount;
  const rcv = G.filter(o => o.mode === 'out' && o.payStatus !== 'paid').reduce((s, o) => s + o.totalSale, 0);   // 看板 qBoot/stock 页同式（_id !== 'paid' 全算未回）
  const wk = G.filter(o => ['out', 'direct'].includes(o.mode) && o.payStatus !== 'paid').reduce((s, o) => s + o.items[0].saleAmount, 0);   // weeklyreport.inventory 同式（源码 183-185 行）
  console.log('样本 G 应收：看板/简报(仅出库,≠paid)=' + rcv + '/' + br + '  周报(出库+直发,≠paid)=' + wk + '  AI 客户欠款(出库+直发,=unpaid)=' + ex);
  say('G1', br === wk && wk === ex, '各出口「欠款/应收」同数（实得 简报' + br + ' 周报' + wk + ' AI' + ex + '）——三种口径：是否含直发、缺 payStatus 当不当欠');
}
// ---- 样本 H：收发存导出（export.sfcRows，另写的一套 FIFO）对 看板/报告/库存：样本 A（价涨两批）、样本 D（同日进出）、样本 I（先出后进）
(function () {
  process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
  require('module').Module._initPaths(); require('../load');
  const exp = require(ROOT + '/cloudfunctions/export/index.js')._t;
  const tot = r => r.rows.reduce((a, x) => ({ out: a.out + (x.outAmt || 0), close: a.close + (x.closeAmt || 0), closeW: a.closeW + (x.closeW || 0) }), { out: 0, close: 0, closeW: 0 });
  const a = tot(exp.sfcRows(A, prices, '2026-10-01', '2026-10-31'));
  console.log('样本 H-A 收发存 本期出库金额=' + a.out + ' 期末金额=' + a.close + ' 期末吨=' + a.closeW + ' | 报告/看板 FIFO 出库成本=' + k.outCost + ' | 库存页/简报 在库货值(移动加权)=' + rem.cost);
  say('H1', a.out === k.outCost, '收发存出库金额 vs 经营指标出库成本');
  say('H2', a.close === rem.cost, '收发存期末金额（FIFO 余层）' + a.close + ' vs 库存页在库货值（移动加权）' + rem.cost + '——定口径后仍两个数，导出表头须标明');
  const d = tot(exp.sfcRows(D, prices, '2026-10-01', '2026-10-31'));
  console.log('样本 H-D(同日进出) 收发存 出库金额=' + d.out + ' | 经营指标 成本=' + kd.outCost + '（待核 ' + kd.noAvgW + ' 吨）');
  say('H3', d.out === kd.outCost, '同日先后不明：收发存按「先入后出」直接给 ' + d.out + '，经营指标列待核成本 ' + kd.outCost);
  const I = [OUT('O1', '2026-10-01', [{ spec: S, weight: 4, salePrice: 3500, saleAmount: 14000 }], { totalSale: 14000 }), IN('I1', '2026-10-02', [inn(10, 30000)])];
  const ii = tot(exp.sfcRows(I, prices, '2026-10-01', '2026-10-31')), ki = K.periodKpi(I, prices, '2026-10-01', '2026-10-31');
  console.log('样本 H-I(先出后进) 收发存 出库金额=' + ii.out + ' | 经营指标 成本=' + ki.outCost + ' 待核吨=' + ki.noAvgW);
  say('H4', ii.out === ki.outCost, '先出后进：收发存把出库扣到后入库那车；FIFO 出库「此前无货」待核');
})();
// ---- 样本 J：库存可用 = 结存 − 占用（客户现货 guestView、库存页「已锁」rawShape、AI/看板）——别名规格
{
  const SA = require(ROOT + '/cloudfunctions/api/stockagg.js');
  const stockList = [{ _id: 'Φ12×9米', key: SA.key('Φ12×9米'), inW: 20, outW: 0, inP: 0, outP: 0 }];
  const reserved = { [SA.key('Φ12×9000')]: { w: 8, p: 0, spec: 'Φ12×9000', variants: ['Φ12×9000'], raw: { 'Φ12×9000': { w: 8, p: 0 } } } };
  const gv = SA.guestView(stockList, reserved), raw = SA.rawShape(reserved);
  console.log('样本 J：入库写「Φ12×9米」20 吨，占用锁「Φ12×9000」8 吨 → 客户现货可用 ' + JSON.stringify(gv.specs.map(s => s.left)) + '；库存页按原串查「Φ12×9米」已锁=' + JSON.stringify(raw['Φ12×9米'] || null) + '（旧形状 rawShape 只认原串）');
  say('J1', gv.specs[0] && gv.specs[0].left === 12, '客户现货按规格键合并扣占用 = ' + (gv.specs[0] && gv.specs[0].left) + '（手算 12）');
  say('J2', !!raw['Φ12×9米'] && raw['Φ12×9米'].w === 8, '库存页/看板「已锁」按原串：同一堆货显示已锁 ' + (raw['Φ12×9米'] ? raw['Φ12×9米'].w : 0) + '（应 8）');
}
// ---- 样本 K（跨月订正）已按 booking 口径修好，K1／K2 移回 lab/d1750_cross_period_correction.js（K2 期望由 0 改为 −1：订正笔 −1 吨按自己的日期落 10 月）
