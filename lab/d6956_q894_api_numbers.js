// 演练 d6956 · 问894 续（cloudfunctions/api 数字通查）：每条一条精确断言，只许更严
// 条号对应 /Volumes/尿袋/草稿/问894-Fable数字通查-续-api-20261111.md；改法见 /Volumes/尿袋/草稿/问894/续api-交回.md
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\/.*$/gm, '');
const PR = require('../cloudfunctions/api/price.js');
const FB = require('../cloudfunctions/api/fundbatch.js');
const KP = require('../cloudfunctions/api/kpi.js');
const F = require('../shared/fifo.js');
const PP = require('../cloudfunctions/api/planpl.js');
const S = 'Φ20×12000', C = 'Φ8盘螺';
const inO = (id, d, spec, w, cp) => ({ _id: id, code: id, mode: 'in', date: d, items: [{ spec, weight: w, settled: true, costPrice: cp }] });
const outO = (id, d, spec, w, amt) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date: d, items: [{ spec, weight: w, saleAmount: amt }] });
console.log('\n【d6956】问894 续：api 数字口径');

// ---- 1 batchLots：同单同规格有一行没填售价，没价的吨不拿有价行的单价
{
  const orders = [inO('RK1', '2026-10-01', S, 20, 3000),
    { _id: 'o1', code: 'XS1', mode: 'out', wxStatus: 'done', date: '2026-10-02', items: [{ spec: S, weight: 5, saleAmount: 20000 }, { spec: S, weight: 5 }] }];
  const R = PR.batchLots(orders, [], { all: true, end: '2026-10-05', today: '2026-10-05' });
  const o = [].concat.apply([], R.specs.map(sp => [].concat.apply([], sp.lots.map(L => L.outs))));
  ok(o.length > 0 && o.every(y => !(y.sale > 0)), '1 一行有价一行没价：出库单价不套到没价的吨上（单价 ' + JSON.stringify(o.map(y => y.sale)) + '）');
}
// ---- 2 holdDaysOf：库龄＝引擎剩余层毫吨×天数加权
{
  const nowNo = PR.bjDayNo ? PR.bjDayNo(Date.now()) : null;
  const orders = [inO('RK1', '2026-10-01', S, 10, 3000), inO('RK2', '2026-10-05', S, 10, 3100), outO('XS1', '2026-10-06', S, 6, 20000)];
  const h = PR.holdDaysOf(orders), P = PR.stockLayers(orders, [], PR.stockCutDay()).specs;
  let m = 0, a = 0; const today = Math.floor((Date.now() + 8 * 3600000) / 86400000);
  Object.keys(P).forEach(k => P[k].layers.forEach(L => { m += L.leftMilli; a += L.leftMilli * Math.max(0, today - L.dayNo); }));
  ok(m === 14000 && Math.abs(h[PR.specKey(S)] - a / m) < 1e-9, '2 holdDaysOf＝引擎剩余层加权 ' + h[PR.specKey(S)] + '（剩 ' + m + ' 毫吨）');
  ok(/stockLayers\(orders, \[\], stockCutDay\(\)\)/.test(rd('miniprogram/utils/price.js')) && !/ins\.push/.test(rd('miniprogram/utils/price.js')), '2 holdDaysOf 源码不再有第三遍自扣');
}
// ---- 3 卖超削层的货值记进 shaveFen
{
  // 问1166 后：引擎自己把后到的 RK3 抵掉卖超的 20 吨（不再有 UNMATCHED 留给削层），削层货值 64,000 元体现为 RK3 只剩 10 吨、货值 3200000 分；盘螺卖超按填数记账、不削后到的层
  const o = [inO('RK1', '2026-10-01', S, 50, 3000), inO('RK2', '2026-10-02', S, 50, 3100), outO('XS1', '2026-10-03', S, 120, 300000), inO('RK3', '2026-10-04', S, 30, 3200)];
  const g = PR.stockLayers(o, [], '2026-10-05').specs[S];
  eq([g.shaveFen, g.weightM, g.fen, g.overM], [0, 10000, 3200000, 0], '3 卖超 20 吨由后到的 RK3 抵掉：在库 10 吨、货值 3200000 分（＝RK3 少掉 64,000 元），shaveFen 为 0 不重复削');
  const oc = [inO('RK1', '2026-10-01', C, 50, 3000), inO('RK2', '2026-10-02', C, 50, 3100), outO('XS1', '2026-10-03', C, 120, 300000), inO('RK3', '2026-10-04', C, 30, 3200)];
  const gc = PR.stockLayers(oc, [], '2026-10-05').specs[C];
  eq([gc.shaveFen, gc.weightM, gc.overM], [0, 30000, 0], '3b 盘螺卖超 20 吨按填数记账（问1166），不削后到的 RK3：在库 30 吨、不出超卖');
}
// ---- 4 盘螺清尾抹掉的货值记进 tailFen（问973：容差 1‰，旧 3‰／1% 的 2‰ 样例改成 1‰，2‰ 改作不清尾的反例）
{
  const o = [inO('RK1', '2026-10-01', C, 100, 3000), outO('XS1', '2026-10-02', C, 99.9, 300000)];
  const g = PR.stockLayers(o, [], '2026-10-05').specs[C];
  eq([g.tailFen, g.weightM], [30000, 0], '4 盘螺剩 0.1 吨(1‰) 清尾：抹掉 300 元＝tailFen 30000 分');
  const o2 = [inO('RK1', '2026-10-01', C, 100, 3000), outO('XS1', '2026-10-02', C, 99.8, 300000)];
  const g2 = PR.stockLayers(o2, [], '2026-10-05').specs[C];
  eq([g2.tailFen, g2.weightM], [0, 200], '4 反例：盘螺剩 0.2 吨(2‰) 超容差，不清尾、照常留 200 毫吨');
}
// ---- 5 认不出吨数的行进 skipped
{
  const o = [inO('RK1', '2026-10-01', S, 10, 3000), inO('RK2', '2026-10-02', S, 'abc', 3000)];
  eq(PR.stockLayers(o, [], '2026-10-05').skipped, [{ code: 'RK2', why: 'BAD_QTY' }], '5 认不出吨数的行：单号＋BAD_QTY 随结果下发');
}
// ---- 6 价差缺了不当 0
{
  const row = { diameter: 20, category: '螺纹钢', date: '2026-09-01', mill: 3480 };
  const p0 = PR.priceOf([row], S, '2026-09-02'), p1 = PR.priceOf([Object.assign({}, row, { spread: 103 })], S, '2026-09-02');
  ok(!p0 || !(p0.cost > 0 || p0.price > 0) || p0 === null, '6 价差缺了：取不到价（' + JSON.stringify(p0) + '）');
  ok(p1 && JSON.stringify(p1) !== JSON.stringify(p0), '6 价差在：照常取价');
  const ix = rd('cloudfunctions/api/index.js');
  ok(/价差没填或不是正数，不能保存/.test(ix) && !/Number\(e\.spread \|\| 0\)/.test(ix), '6 actSavePrices 价差缺失或 ≤0 拒存');
}
// ---- 7 负运费：计划侧保号、oprtext 带负号、送货没带运费不出规则价
{
  const O = require('../shared/oprtext.js');
  const src = rd('shared/oprtext.js');
  ok(/sg\(t3, cur\.quantityMilli\)/.test(src) && /sg\(w3, cur\.saleFen\)/.test(src) && /sg\(w3, cur\.grossFen\)/.test(src), '7 oprtext 吨、销售额、毛利三格带符号');
  const pl = PP.calcPL({ rows: [{ cat: '螺纹钢', spec: S, weight: 10, quotePrice: 3600 }], delivery: 'ship' }, [], '2026-10-05', {});
  eq([pl.has, pl.miss], [false, '送货运费没取到'], '7 送货单没带运费：不出盈亏');
  ok(typeof O.t3 === 'function' && O.t3(-1500) === '1.500', '7 t3 本身仍取绝对值（符号由 sg 补）');
}
// ---- 8 P05：有取不到采购价的入库吨，剩余额度不给数
{
  const ix = rd('cloudfunctions/api/index.js');
  ok(/unpW/.test(ix) && /lim !== null && !\(unpW > 0\)/.test(ix), '8 P05 有未计价入库吨（unpW>0）不给 leftFen');
}
// ---- 9 kpi 结存＝货值页同日结存
{
  const o = [inO('RK1', '2026-10-01', C, 50, 3000), outO('XS1', '2026-10-03', C, 20, 100000), inO('RK0', '', C, 5, 3000), Object.assign(inO('RK9', '2026-10-02', C, 300, 3000), { stockOwner: '某客户' })];
  const bm = KP.balAsOf(o, '2026-10-05'), sh = PR.stockRemain(o, [], '2026-10-05');
  const a = Math.round(Object.keys(bm).reduce((n, k) => n + bm[k], 0) * 1000), b = Math.round(Object.keys(sh).reduce((n, k) => n + sh[k].weight, 0) * 1000);
  eq([a, b], [35000, 35000], '9 kpi 期末结存毫吨＝同日货值页合计（剔寄存 300 吨、空日期单计入）');
}
// ---- 11 fifoLeft：cumCents 返回 null 时按比例，不当 0 减
{
  const R = F.fifoBuild([inO('RK1', '2026-10-01', S, 1, 3000)], (it, o) => ({ priced: true, price: 3000, amount: 3000 }), { asOf: '2026-10-05' });
  const L0 = R.layers[0];
  L0.milli = 100000000; L0.costFen = 1000000000000; L0.used = 50000000;   // 单层 10 万吨（超 cumCents 的 9.4 万吨上限）
  const g = F.fifoLeft(R)[L0.key];
  ok(g && Number.isSafeInteger(g.costFen) && g.costFen === 500000000000, '11 超大层 cumCents 回 null：剩余成本按比例 500000000000 分，实得 ' + (g && g.costFen));
}
// ---- 12 计划整规格成本整数分 / 库龄表缺规格不出盈亏 / 单位领导不露货值
{
  const pl4 = { status: 'ok', fifoGrossFen: 100, saleFen: 5000000, specs: [{ avg: 3333.33, fen: 1000000, pM: 3000 }] };
  const g = PP.calcG06(pl4, { rows: [{ weight: 1, spec: S }] }, {});
  eq([g.wholeCostFen], [333333], '12 整规格成本＝round(总分1000000×1000毫吨÷3000)＝333333 分（不拿 3333.33 回乘）');
  eq([PP.calcG06({ status: 'ok', fifoGrossFen: 1, saleFen: 5, specs: [{ avg: 1 }] }, { rows: [{ weight: 1 }] }, {}).reasons], [['NO_AVG']], '12 缺总分或有价毫吨：NO_AVG 不凑');
  const ev = { [PR.specKey(S)]: { even: 3500, avg: 3300, fund: 200, fen: 1000000, pricedMilli: 3000, ageBand: '≤7' } };
  const rows = [{ spec: S, weight: 1 }];
  const un = PP.calcPL4({ rows }, { status: 'unavailable', reason: 'x' }, ev, { unit: true }).specs[0], bs = PP.calcPL4({ rows }, { status: 'unavailable', reason: 'x' }, ev, { unit: false }).specs[0];
  ok(un.fen === undefined && un.pM === undefined && bs.fen === 1000000 && bs.pM === 3000, '12 总分和有价毫吨只给非单位领导');
  const ix = rd('cloudfunctions/api/index.js');
  ok(/m \* rate \* Math\.max\(0, todayNo - l\.dayNo\)/.test(ix) && /return f \/ 100000/.test(ix), '12 对账资金成本整数累加、最后除一次');
}
// ---- 13 周报收发存：认不出吨数抛未就绪并带单号
{
  const w = rd('cloudfunctions/api/weeklyreport.js');
  ok(/if \(w2 === null\) throw Error\('INVENTORY_NOT_READY:' \+ String\(o\.code \|\| o\._id \|\| ''\)\)/.test(w), '13 收发存认不出吨数：抛 INVENTORY_NOT_READY:单号');
}
// ---- 15／16／19 周报已用与额度：同一份分配、只认截止日前的批次、坏单带张数
{
  const w = rd('cloudfunctions/api/weeklyreport.js');
  ok(/FBATCH\.allocFundEvents\(fundRaw, scoped, prices, bk\)/.test(w) && /fundOverFen: overF/.test(w), '15 周报已用／超额取 allocFundEvents（used 封顶、over 单列）');
  ok(/String\(b\.date\)\.slice\(0, 10\) <= end/.test(w), '16 历史期额度只认日期不晚于截止日的批次');
  ok(/inv\.fundBadN = badSet\.size/.test(w) && /FUND_KEYS = \[[^\]]*'fundBadN'/.test(w) && /FUND_KEYS = \[[^\]]*'fundOverFen'/.test(w), '19 坏单张数 fundBadN 随报告下发，且与额度键同权限');
  const b = [{ id: 'B1', date: '2026-10-01', amount: 100000, kind: 'pay' }];
  const o = [inO('RK1', '2026-10-02', S, 20, 3000), inO('RK2', '2026-10-03', S, 20, 3000)];
  const A = FB.allocFundEvents(b, o, []);
  eq([A.used, A.over, A.used + A.over === PR.fundUsed(o, [])], [100000, 20000, true], '15 额度 10 万、累计 12 万：used 封顶 100000、over 20000，used＋over＝累计采购额');
}
// ---- 20 负订正排在原单前：退不完记 owed，后到提货先抵，used＋over＝fundUsed
{
  const b = [{ id: 'B1', date: '2026-10-01', amount: 1000000, kind: 'pay' }];
  const o = [inO('RK0', '2026-10-05', S, 20, 3000), Object.assign(inO('RK1', '2026-10-02', S, -10, 3000), { correctsCode: 'RK0' })];
  const A = FB.allocFundEvents(b, o, []), U = PR.fundUsed(o, []);
  ok(Math.abs(A.used + A.over - U) < 0.005, '20 负订正排前：used＋over ' + (A.used + A.over) + ' ＝ fundUsed ' + U + '（owed ' + A.owed + '）');
}
{
  const b = [{ id: 'B1', date: '2026-10-01', amount: 1000000, kind: 'pay' }];
  const only = FB.allocFundEvents(b, [Object.assign(inO('RK1', '2026-10-02', S, -10, 3000), { correctsCode: 'RK0' })], []);
  const norm = FB.allocFundEvents(b, [inO('RK0', '2026-10-05', S, 20, 3000)], []);
  eq([only.owed, 'owed' in norm], [30000, false], '20 前面没得退的订正余额记 owed 30000；没有余额时输出不多这一格');
}
console.log('\n' + (bad ? '❌ d6956 有 ' + bad + ' 处不对' : '✅ d6956 全部通过'));
process.exit(bad ? 1 : 0);
