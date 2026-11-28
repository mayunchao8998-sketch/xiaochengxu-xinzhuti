// 演练 d751 · 全计算台账对照（R6，2026-10-04）
// 同一份种子数据走各消费方——看板（stockRemain / periodKpi / allocFundBatches）、库存页、利润页（profit.buildStock）、
// 经营报告 / 日报 / AI（fifoWin、avgAsOf、ai/core.stockBySpec）、周报（weeklyreport.build）、导出（export / dailyExportMail 的取价与台账采购额）、
// 审批卡 calcPL 与批准建单 planRowsToItems、额度页（allocFundEvents / fundLedger）、云函数配置的额度总数（fundSum）——逐字段比。
// 不一致只列出来（缺陷 / 口径差），不修代码。台账正文见 docs/全计算台账-20261004.md。
//
// 退出码：出现不在 KNOWN 里的新不一致 → 1；KNOWN 里的条目对上了（被修好）→ 提示从 KNOWN 去掉，退出码仍 0。
'use strict';
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const CF = p => path.join(ROOT, 'cloudfunctions', p);
const PRICE = require(CF('api/price.js'));
const KPI = require(CF('api/kpi.js'));
const FIFO = require(CF('api/fifo.js'));
const FB = require(CF('api/fundbatch.js'));
const PLPL = require(CF('api/planpl.js'));
const CENTS = require(CF('api/cents.js'));
const WR = require(CF('api/weeklyreport.js'));
const { specKey } = require(CF('api/speckey.js'));
const AICORE = require(CF('ai/core.js'));
const { functions } = require('./r2scan.js');

// 已知不一致（编号 → 一句话）；本演练首次跑出时登记，修好后从这里去掉
// 2026-10-04 R6 修好去掉的：P1（邮件取价转调正本）、B1（导出 / 邮件台账已结算行走 lineCost）、B2（邮件台账按 normSpec 分组）、
//   Q2（holdDaysOf / 利润页入库负数订正从已有批次冲减）、C1（审批卡成本、资金按行到分）；另补 Q3（ai daysFrom 北京日序）、U1（fundUsed 按单到分）两组种子。
//   Q1（stockRemain / holdDaysOf / balAsOf / 利润页 / AI / 导出均价按 specKey 分桶，同 FIFO；演练 d763）、
//   F1 / F2（额度总数四处同走 fundbatch.fundTotal：未分类负数待核不算；看板 allocFundBatches 改为 allocFundEvents 的投影；演练 d764）。
//   这十类再出现一律按「新出现」判失败（退出码 1），不许挂回 KNOWN 放行。
const KNOWN = {
  // 2026-10-09 G1 摘牌：用户定看板毛利统一 FIFO（b19f818b），periodKpi.outCost 现走 fifoBuild+fifoWin，与报告 / 日报 / AI / 周报同数（手算见 H1～H3），不再是口径差
  // 2026-10-11 V1/A1 摘牌：用户令在库货值、库存均价改先进先出（stockRemain／avgAsOf 取 FIFO 剩余层），看板与利润页 fifoLeft 同数，不再有口径差；再出现一律按「新出现」判失败。
};

let n = 0, same = 0;
const diffs = [];
function eq(a, b, tol) { if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= (tol || 0); return JSON.stringify(a) === JSON.stringify(b); }
// 一条对照：vals = { 消费方: 值 }，全部相等才算一致
function cmp(id, title, vals, tol) {
  n++;
  const ks = Object.keys(vals), v0 = vals[ks[0]];
  const ok = ks.every(k => eq(vals[k], v0, tol));
  const txt = ks.map(k => k + '=' + (typeof vals[k] === 'number' ? Math.round(vals[k] * 1000) / 1000 : JSON.stringify(vals[k]))).join('　');
  if (ok) { same++; console.log('  ✅ ' + title + '　' + txt); return true; }
  diffs.push({ id, title });
  console.log('  ❌ [' + id + '] ' + title + '　' + txt);
  return false;
}

// ---------- 镜像：各目录的计算模块必须逐字一致，否则下面「用 api 那份代表全部」不成立 ----------
console.log('\n【d751】全计算台账对照');
console.log('\n① 计算模块镜像逐字一致');
const MODS = ['price.js', 'kpi.js', 'fifo.js', 'fundbatch.js', 'planpl.js', 'cents.js', 'speckey.js', 'specs.js', 'stockagg.js', 'holiday.js', 'bjday.js'];
const DIRS = ['miniprogram/utils', 'cloudfunctions/api', 'cloudfunctions/ai', 'cloudfunctions/settle', 'cloudfunctions/export', 'cloudfunctions/dailyExportMail', 'cloudfunctions/aitrade'];
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 12);
MODS.forEach(m => {
  const vals = {};
  DIRS.forEach(d => { const f = path.join(ROOT, d, m); if (fs.existsSync(f)) vals[d.split('/').pop()] = sha(f); });
  cmp('M-' + m, m + '（' + Object.keys(vals).length + ' 份）', vals);
});

// ---------- 种子 ----------
const prices = PRICE.expandPrices([
  { date: '2026-09-01', spread: 103, createTime: '2026-09-01T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3600 }, { diameter: 25, category: '螺纹钢', mill: 3650 }] },
  { date: '2026-09-18', spread: 103, createTime: '2026-09-18T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3700 }] },
  { date: '2026-09-20', spread: 103, createTime: '2026-09-20T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3750 }] },   // 补班日（周日）正常出价
  { date: '2026-10-01', spread: 103, createTime: '2026-10-01T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3900 }] }    // 国庆当天的残留价（不该认）
]);
const S20 = '螺纹钢Φ20×12000', S25 = '螺纹钢Φ25×12000';
const orders = [
  { _id: 'i1', code: 'IN-1', mode: 'in', date: '2026-09-02', items: [{ spec: S20, weight: 10 }] },
  { _id: 'c1', code: 'IN-1C', correctsCode: 'IN-1', mode: 'in', date: '2026-09-05', items: [{ spec: S20, weight: -2, settled: true, costPrice: 0, costAmount: -7000 }] },
  { _id: 'i2', code: 'IN-2', mode: 'in', date: '2026-09-20', items: [{ spec: '螺纹钢φ20x12000', weight: 5 }] },
  { _id: 'i3', code: 'IN-3', mode: 'in', date: '2026-10-02', items: [{ spec: S25, weight: 4, settled: true, costPrice: 3500, costAmount: 14000 }] },
  { _id: 'c2', code: 'IN-3C', correctsCode: 'IN-3', mode: 'in', date: '2026-10-03', items: [{ spec: S25, weight: -1, settled: true, costPrice: 3500, costAmount: -3500 }] },
  { _id: 'i4', code: 'IN-4', mode: 'in', date: '2026-10-02', items: [{ spec: S20, weight: 3 }] },
  { _id: 'o1', code: 'OUT-1', mode: 'out', wxStatus: 'done', date: '2026-09-10', payStatus: 'paid', items: [{ spec: S20, weight: 4, salePrice: 3800, saleAmount: 15200 }] },
  { _id: 'o2', code: 'OUT-2', mode: 'out', wxStatus: 'done', date: '2026-10-02', items: [{ spec: S20, weight: 2, salePrice: 4000, saleAmount: 8000 }] },
  { _id: 'o3', code: 'OUT-3', mode: 'out', wxStatus: 'done', date: '2026-10-03', items: [{ spec: '螺纹钢Φ20×12米', weight: 1, salePrice: 4000, saleAmount: 4000 }] },
  { _id: 'd1', code: 'DIR-1', mode: 'direct', date: '2026-09-15', items: [{ spec: S25, weight: 6, salePrice: 3800, saleAmount: 22800 }] },
  { _id: 'v1', code: 'IN-9', mode: 'in', date: '2026-09-03', voided: true, items: [{ spec: S20, weight: 99 }] }
];
const live = orders.filter(o => !o.voided);
const W = ['2026-09-01', '2026-10-04'];
const TODAY = '2026-10-04';
const BJTODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

// 从源码摘出导出侧的函数（不加载整个云函数：它们 require wx-server-sdk）
function pick(rel, names, extra) {
  const src = fs.readFileSync(CF(rel), 'utf8');
  const fns = functions(src).filter(f => names.indexOf(f.name) >= 0);
  const seen = {};
  const code = fns.filter(f => !seen[f.name] && (seen[f.name] = 1)).map(f => src.slice(f.start, f.end + 1)).join('\n');
  return { src, code };
}
const modReq = m => require(CF('api/' + path.basename(m)));
const EXP = pick('export/index.js', ['normSpecX', 'purchasePrice', 'purchaseAmount', 'n2']);
const expFns = new Function('PRICE', 'priceOf', 'require', EXP.code + "\nreturn { normSpecX, purchasePrice, purchaseAmount: typeof purchaseAmount === 'function' ? purchaseAmount : undefined, n2 };")(PRICE, (p, s, d) => PRICE.priceOf(p, s, d), modReq);
const MAIL = pick('dailyExportMail/exportCore.js', ['diaOf', 'catOf', 'toCeil', 'isWeekend', 'priceOf', 'normSpecX', 'purchasePrice', 'purchaseAmount', 'n2']);
// 摘出来的函数里没有的名字（R6 修好前 purchaseAmount 还不存在）按 undefined 返回，段落里用到了才报错
const mailFns = new Function('money2', 'require', MAIL.code + "\nreturn { priceOf, purchasePrice, purchaseAmount: typeof purchaseAmount === 'function' ? purchaseAmount : undefined, normSpecX, n2 };")(PRICE.r2, modReq);
function ledgerSeg(src) {
  const a = src.indexOf('  const estAmt = {};'), b = src.indexOf('\n\n', a);
  return src.slice(a, b);
}
const expLedger0 = new Function('buys', 'prices', 'purchasePrice', 'n2', 'normSpecX', 'money2', 'purchaseAmount', 'specKey', ledgerSeg(EXP.src) + '\nreturn estAmt;');
const mailLedger0 = new Function('buys', 'prices', 'purchasePrice', 'n2', 'normSpecX', 'money2', 'purchaseAmount', 'specKey', ledgerSeg(MAIL.src) + '\nreturn estAmt;');
const expLedger = (b, p, pp, n2, ns, m2) => expLedger0(b, p, pp, n2, ns, m2, expFns.purchaseAmount, require('../cloudfunctions/export/speckey.js').specKey);
const mailLedger = (b, p, pp, n2, ns, m2) => mailLedger0(b, p, pp, n2, ns, m2, mailFns.purchaseAmount, require('../cloudfunctions/export/speckey.js').specKey);

// ---------- ② 指导价 ----------
console.log('\n② 指导价（priceOf）：小程序 / api / export 用 price.js；日报邮件 exportCore 转调 price.js（R6 P1 前自带一份）');
['2026-09-02', '2026-09-19', '2026-09-20', '2026-09-27', '2026-10-02', '2026-10-08'].forEach(d => {
  cmp('P1', '指导价 Φ20 ' + d, { 'price.js': PRICE.priceOf(prices, S20, d), 'export': expFns.purchasePrice({ spec: S20, weight: 1 }, d, prices), '日报邮件': mailFns.priceOf(prices, mailFns.normSpecX(S20), d) });
});

// ---------- ③ 采购成本 ----------
console.log('\n③ 采购成本（逐行 / 区间入库合计）');
const ins = live.filter(o => o.mode === 'in');
ins.forEach(o => o.items.forEach(it => {
  const lc = PRICE.lineCost(it, o.date, prices).amount;
  const ex = expLedger([{ date: o.date, items: [it] }], prices, expFns.purchasePrice, expFns.n2, expFns.normSpecX, PRICE.r2);
  const ml = mailLedger([{ date: o.date, items: [it] }], prices, mailFns.purchasePrice, mailFns.n2, mailFns.normSpecX, PRICE.r2);
  const sumOf = m => Object.keys(m).reduce((s, k) => s + m[k], 0);
  const id = it.settled && it.weight < 0 ? 'B1' : 'P1';
  cmp(id, '行金额 ' + o.code + ' ' + it.spec + ' ' + it.weight + ' 吨', { 'lineCost(看板/报告/额度)': lc, '导出台账': sumOf(ex), '日报邮件台账': sumOf(ml) }, 0.001);
}));
// R6 B1 补种子（不进主种子，免得改动别的对照）：已结算负数订正行的另外两种写法——金额与单价冲突（进待核记 0）、只有单价没金额（负吨 × 正单价）
[{ spec: S20, weight: -1, settled: true, costPrice: 3500, costAmount: -3000 },
 { spec: S20, weight: -1.5, settled: true, costPrice: 3500 },
 { spec: S20, weight: -1, settled: true, costPrice: -3500, costAmount: -3500 }].forEach(it => {
  const d = '2026-09-06';
  const lc = PRICE.lineCost(it, d, prices).amount;
  const sumOf = m => Object.keys(m).reduce((s, k) => s + m[k], 0);
  const ex = expLedger([{ date: d, items: [it] }], prices, expFns.purchasePrice, expFns.n2, expFns.normSpecX, PRICE.r2);
  const ml = mailLedger([{ date: d, items: [it] }], prices, mailFns.purchasePrice, mailFns.n2, mailFns.normSpecX, PRICE.r2);
  cmp('B1', '行金额（补种子）' + JSON.stringify({ w: it.weight, cp: it.costPrice, ca: it.costAmount }), { 'lineCost': lc, '导出台账': sumOf(ex), '日报邮件台账': sumOf(ml) }, 0.001);
  const lp = PRICE.lineCost(it, d, prices).price;
  cmp('B1', '单价（补种子）' + JSON.stringify({ w: it.weight, cp: it.costPrice, ca: it.costAmount }), { 'lineCost.price': lp, '导出 purchasePrice': expFns.purchasePrice(it, d, prices), '日报邮件 purchasePrice': mailFns.purchasePrice(it, d, prices) }, 0.001);
});
const winIns = ins.filter(o => o.date >= W[0] && o.date <= W[1]);
const ucInAmt = winIns.reduce((s, o) => s + o.items.reduce((t, it) => t + PRICE.lineCost(it, o.date, prices).amount, 0), 0);
const exAll = expLedger(winIns, prices, expFns.purchasePrice, expFns.n2, expFns.normSpecX, PRICE.r2);
const mlAll = mailLedger(winIns, prices, mailFns.purchasePrice, mailFns.n2, mailFns.normSpecX, PRICE.r2);
cmp('B1', '区间入库采购额合计', { 'qUnitCost win.inAmt': PRICE.r2(ucInAmt), '导出台账': PRICE.r2(Object.values(exAll).reduce((a, b) => a + b, 0)), '日报邮件台账': PRICE.r2(Object.values(mlAll).reduce((a, b) => a + b, 0)) }, 0.001);
cmp('B2', '台账 Φ20 分组行数（同规格不同写法）', { '导出台账': Object.keys(exAll).filter(k => /20/.test(k)).length, '日报邮件台账': Object.keys(mlAll).filter(k => /20/.test(k)).length });

// ---------- ④ 库存吨数 ----------
console.log('\n④ 库存吨数（按规格键）');
const REM = PRICE.stockRemain(live, prices);
const R = FIFO.fifoBuild(live, (it, o) => PRICE.lineCost(it, o.date, prices));
const LEFT = FIFO.fifoLeft(R);
const BAL = KPI.balAsOf(live, '9999-12-31');
const mk = require('./mpload.js').mkPage;
const pg = mk('pages/profit/index.js', { call: async () => [] });
const PST = {}; pg.buildStock(live, prices).forEach(x => { PST[x.spec] = x; });
// buildStock 现只返回 spec/bal/balMilli/batches/noPriceW（无 avg、age 字段）：库龄 = Σ(remain×age)/Σremain；FIFO 剩余均价 = Σ(remain×unitP)/Σremain（只算有单价的批，unitP=0 为未计价批，不进分母）
const wAvg = (bs, f, only) => { let w = 0, t = 0; (bs || []).forEach(b => { if (only && !only(b)) return; w += b.remain; t += b.remain * f(b); }); return w > 0 ? t / w : 0; };
Object.keys(PST).forEach(k => { PST[k].age = wAvg(PST[k].batches, b => b.age); PST[k].avg = wAvg(PST[k].batches, b => b.unitP, b => b.unitP > 0); });
const AIS = AICORE.stockBySpec(live, prices, BJTODAY);
const HOLD = PRICE.holdDaysOf(live);
const byKey = (m, f) => { const o = {}; Object.keys(m).forEach(k => { const kk = specKey(k); o[kk] = (o[kk] || 0) + f(m[k]); }); return o; };
const remW = byKey(REM, x => x.weight), balW = byKey(BAL, x => x), leftW = byKey(LEFT, x => x.milli / 1000), pstW = byKey(PST, x => x.bal), aiW = byKey(AIS, x => x.bal);
[S20, S25].forEach(s => {
  const k = specKey(s);
  cmp(s === S20 ? 'Q1' : 'Q2', '在库吨 ' + s, { '看板 stockRemain': remW[k] || 0, 'balAsOf(期末结存)': balW[k] || 0, 'FIFO 剩余层': leftW[k] || 0, '利润页 buildStock': pstW[k] || 0, 'AI stockBySpec': aiW[k] || 0 }, 0.0005);
});
cmp('Q1', '「×12米」出库是否单独成桶（超卖）', { '看板 stockRemain 桶数': Object.keys(REM).length, 'FIFO 规格键数': Object.keys(LEFT).length, 'balAsOf 桶数': Object.keys(BAL).filter(k => BAL[k]).length, '利润页 buildStock 桶数': Object.keys(PST).length, 'AI stockBySpec 桶数': Object.keys(AIS).length });

// ---------- ⑤ 均价 ----------
console.log('\n⑤ 均价（元/吨）');
const AVG = KPI.avgAsOf(live, prices, '9999-12-31');
const expAvg = s => { const rr = REM[expFns.normSpecX(s)]; return rr && rr.pricedW > 0 ? rr.cost / rr.pricedW : 0; };
[S20, S25].forEach(s => {
  const k = PRICE.normSpec(s);
  cmp('A1', '均价 ' + s, { 'avgAsOf(报告/AI)': PRICE.r2(AVG[k] || 0), '看板 stockRemain cost÷pricedW': PRICE.r2(REM[k] && REM[k].pricedW ? REM[k].cost / REM[k].pricedW : 0), 'AI stockBySpec': (AIS[k] || {}).avg || 0, '导出台账 avgOf': PRICE.r2(expAvg(s)), '利润页 FIFO 剩余均价': PRICE.r2((PST[k] || {}).avg || 0) }, 0.011);
});

// ---------- ⑥ 货值 ----------
console.log('\n⑥ 在库货值（元）');
const remCost = Object.values(REM).reduce((s, x) => s + x.cost, 0);
// 周报读 prices 原始文档（不是 expandPrices 之后的）
const PRAW = [
  { date: '2026-09-01', spread: 103, createTime: '2026-09-01T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3600 }, { diameter: 25, category: '螺纹钢', mill: 3650 }] },
  { date: '2026-09-18', spread: 103, createTime: '2026-09-18T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3700 }] },
  { date: '2026-09-20', spread: 103, createTime: '2026-09-20T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3750 }] },
  { date: '2026-10-01', spread: 103, createTime: '2026-10-01T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3900 }] }
];
const BATCHES = [
  { id: 'b1', date: '2026-09-01', amount: 100000 },
  { id: 'b2', date: '2026-09-10', amount: 30000 },
  { id: 'n1', date: '2026-09-12', amount: -5000 }   // 老式未分类负数
];
const wk2 = WR.build({ sources: {
  orders: { complete: true, stable: true, rows: orders }, prices: { complete: true, stable: true, rows: PRAW },
  plans: { complete: true, stable: true, rows: [] }, users: { complete: true, stable: true, rows: [] },
  millstock: { complete: true, stable: true, rows: [{ _id: 'CONFIG', fundBatches: BATCHES, fundLimit: 75000 }] } }, period: { kind: 'custom', start: W[0], end: W[1] }, today: TODAY, asOfMs: Date.parse(TODAY + 'T12:00:00+08:00') });
console.log('  周报 build：' + (wk2.ready ? 'ready' : ('未就绪 ' + wk2.code + ' ' + JSON.stringify(wk2.missing))));
const leftCost = Object.values(LEFT).reduce((s, x) => s + x.costFen, 0) / 100;
cmp('V1', '在库货值合计', { '看板 stockRemain': PRICE.r2(remCost), '周报 bookValueFen': wk2.ready ? wk2.inventory.bookValueFen / 100 : null, 'FIFO 剩余层 fifoLeft': PRICE.r2(leftCost) }, 0.011);
cmp('Q1', '在库吨合计', { '看板 stockRemain': Object.values(REM).reduce((s, x) => s + x.weight, 0), '周报 quantityMilli': wk2.ready ? wk2.inventory.quantityMilli / 1000 : null, 'FIFO 剩余层': Object.values(LEFT).reduce((s, x) => s + x.milli, 0) / 1000 }, 0.0005);

// ---------- ⑦ 库龄 / 资金成本 ----------
console.log('\n⑦ 库龄（天，剩余量加权）');
[S20, S25].forEach(s => {
  const k = PRICE.normSpec(s);
  cmp('Q2', '库龄 ' + s, { 'holdDaysOf(审批卡/qUnitCost)': PRICE.r2(HOLD[k] || 0), '利润页 buildStock': PRICE.r2((PST[k] || {}).age || 0), 'AI stockBySpec': (AIS[k] || {}).age || 0 }, 0.011);
});

// ---------- ⑧ 盈亏 ----------
console.log('\n⑧ 盈亏（区间 ' + W.join('～') + '）');
const pk = KPI.periodKpi(live, prices, W[0], W[1]);
const fw = KPI.fifoWin(R, W[0], W[1]);
const fsum = FIFO.fifoSum(R, X => X.date >= W[0] && X.date <= W[1]);
cmp('G1', '出库成本', { '看板 periodKpi.outCost': pk.outCost, '报告/日报/AI fifoWin.cogs': fw.cogs }, 0.011);
cmp('G1', '出库销售额（计入毛利部分）', { '看板 periodKpi.outSale': pk.outSale, '报告 fifoWin.okSale': fw.okSale }, 0.011);
if (wk2.ready) {
  cmp('G2', '周报 summary 与 fifoSum（出库＋直发）销售额', { '周报 saleFen': wk2.summary.saleFen, 'fifoSum saleFen': fsum.saleFen });
  cmp('G2', '周报 summary 与 fifoSum（出库＋直发）成本', { '周报 cogsFen': wk2.summary.cogsFen, 'fifoSum cogsFen': fsum.cogsFen });
  cmp('G2', '周报待核吨 与 fifoSum 待核吨', { '周报 pendingMilli': wk2.summary.pendingMilli, 'fifoSum pendingMilli': fsum.pendingMilli });
}
cmp('G3', '直发成本', { '看板 periodKpi.directCost': pk.directCost, 'fifoSum.direct.cogsFen/100': fsum.direct.cogsFen / 100 }, 0.011);

// ---------- ⑨ 额度 / 预付 ----------
console.log('\n⑨ 额度 / 预付（含一笔未分类负数）');
// 2026-10-04 R6 F1：从源码摘真函数（不再抄原式），api fundSum 与 ai fundLimitOf
const fundSumFn = new Function('FBATCH', pick('api/index.js', ['fundSum']).code + '\nreturn fundSum;')(require(CF('api/fundbatch.js')));
const fundLimitOfFn = new Function('require', pick('ai/data.js', ['fundLimitOf']).code + '\nreturn fundLimitOf;')(m => require(CF('ai/' + path.basename(m))));
const fundSum = fundSumFn(BATCHES);
const EV = FB.allocFundEvents(BATCHES, live, prices);
const OLD = FB.allocFundBatches(BATCHES, live, prices);
const LED = FB.fundLedger(BATCHES, live, prices);
const used = PRICE.fundUsed(live, prices);
cmp('F1', '额度总数', { '云函数 getConfig fundSum': fundSum, '看板 allocFundBatches.total': OLD.total, '额度页 allocFundEvents.total': EV.total, '周报 fundLimitFen': wk2.ready ? wk2.inventory.fundLimitFen / 100 : null, 'AI fundLimitOf': fundLimitOfFn({ fundBatches: BATCHES }) }, 0.001);
cmp('F2', '已用＋超额', { 'fundUsed(看板/库存/报告/日报/AI)': PRICE.r2(used), '看板 allocFundBatches used+over': PRICE.r2(OLD.used + OLD.over), '额度页 allocFundEvents used+over': PRICE.r2(EV.used + EV.over), '周报 fundUsedFen': wk2.ready ? wk2.inventory.fundUsedFen / 100 : null }, 0.001);
cmp('F2', '剩余（总数−已用）', { '看板 allocFundBatches.remain': OLD.remain, '额度页 allocFundEvents.remain': EV.remain, '额度流水 fundLedger.balance': Math.max(0, LED.balance) }, 0.001);

// U1：fundUsed 与额度分批冲抵（fundUses 每单到分）同一个数——已结算行 costAmount 带三位小数，两单各半分
console.log('\n⑨-2 已用按单到分（U1）');
const UORD = [
  { _id: 'u1', code: 'IN-U1', mode: 'in', date: '2026-09-02', items: [{ spec: S20, weight: 1, settled: true, costPrice: 1000.005, costAmount: 1000.005 }] },
  { _id: 'u2', code: 'IN-U2', mode: 'in', date: '2026-09-03', items: [{ spec: S20, weight: 1, settled: true, costPrice: 1000.005, costAmount: 1000.005 }] }
];
const UEV = FB.allocFundEvents([{ id: 'ub', date: '2026-09-01', amount: 100000 }], UORD, prices);
const UOLD = FB.allocFundBatches([{ id: 'ub', date: '2026-09-01', amount: 100000 }], UORD, prices);
cmp('U1', '已用（两单各 1000.005）', { 'fundUsed': PRICE.fundUsed(UORD, prices), '额度页 allocFundEvents used+over': PRICE.r2(UEV.used + UEV.over), '看板 allocFundBatches used+over': PRICE.r2(UOLD.used + UOLD.over) }, 0.001);

// Q3：库龄天数按北京日序——传进带时刻的时间（北京 0～8 点、UTC 还在前一天）也要和 holdDaysOf 同式（bjDayNo 相减）
console.log('\n⑦-2 库龄跨零点（Q3）');
const BJD = require(CF('api/bjday.js'));
const bjDiff = (a, b) => { const d = BJD.bjDayNo(b) - BJD.bjDayNo(a); return d > 0 ? d : 0; };
[['2026-10-03', '2026-10-04T00:30:00+08:00'], ['2026-10-03', Date.parse('2026-10-03T16:30:00Z')], ['2026-10-02T16:30:00Z', '2026-10-04'], ['2026-09-20', '2026-10-04']].forEach(([a, b]) => {
  cmp('Q3', '天数 ' + a + ' → ' + (typeof b === 'number' ? new Date(b).toISOString() : b), { 'ai/core daysFrom': AICORE.daysFrom(a, b), '北京日序（holdDaysOf 同式）': bjDiff(a, b) });
});

// ---------- ⑩ 审批卡 calcPL ----------
console.log('\n⑩ 审批卡 calcPL 与批准建单');
const plan = { delivery: 'self', rows: [
  { spec: S20, weight: 1.235, quotePrice: 3801.5 }, { spec: S20, weight: 2.345, quotePrice: 3799.7 }, { spec: S25, weight: 0.115, quotePrice: 3888.8 }] };
const DAY = '2026-10-08';
const hold0 = { [PRICE.normSpec(S20)]: 3, [PRICE.normSpec(S25)]: 0 };
const pl = PLPL.calcPL(plan, prices, DAY, hold0);
const IDX = pick('api/index.js', ['lineYuan', 'planRowsToItems', 'isCoilSpec']);   // 2026-10-25 问139：planRowsToItems 引了 isCoilSpec，桩跟着抽（只补桩、判定不变）
const pri = new Function('CENTS', 'piecesOfTons', 'require', IDX.code + '\nreturn planRowsToItems;')(CENTS, () => 0, m => require(CF('api/' + path.basename(m))));
const items = pri(plan.rows);
const saleItems = CENTS.sumCents(items.map(it => CENTS.toCents(it.saleAmount)));
const num = t => Number(String(t).replace(/,/g, '').replace('−', '-'));
cmp('C2', '销售额（元）', { '审批卡 saleText': num(pl.saleText), '批准建单 Σ saleAmount': saleItems / 100, 'quoteSumCents': PLPL.quoteSumCents(plan.rows).c / 100 }, 0.001);
const costRow = plan.rows.reduce((s, r) => s + CENTS.lineCents(r.weight, PRICE.priceOf(prices, r.spec, DAY)), 0) / 100;
const capRow = plan.rows.reduce((s, r) => s + CENTS.lineCents(r.weight * (hold0[PRICE.normSpec(r.spec)] || 0), PRICE.HOLD_RATE), 0) / 100;
cmp('C1', '采购成本（按行到分 vs 卡上）', { '审批卡 costText': num(pl.costText), 'Σ 行到分': costRow }, 0.001);
cmp('C1', '资金成本（按行到分 vs 卡上）', { '审批卡 capText': num(pl.capText), 'Σ 行到分': capRow }, 0.001);
// 批准建单那一侧：planRowsToItems 生成的行（未结算）按当天指导价 lineCost，Σ 必须等于卡上采购成本
const costItems = items.reduce((s, it) => s + CENTS.toCents(PRICE.lineCost(it, DAY, prices).amount), 0) / 100;
cmp('C1', '采购成本（审批卡 vs 批准建单后各行 lineCost）', { '审批卡 costText': num(pl.costText), '建单行 Σ lineCost': costItems }, 0.001);

// ---------- ⑪ 手算断言（2026-10-09，FIFO 统一后；每条的期望值都是下面注释里手算出来的，不是取自被测函数）----------
// 种子 Φ20（指导价 = 出厂价 − 103：09-02 → 3600−103 = 3497；09-20 → 3750−103 = 3647；10-01 的 3900 国庆残留价不认，10-02 沿用 3647）：
//   IN-1  09-02 入 10 吨 @3497 = 34970；订正 IN-1C −2 吨并回原单 → IN-1 剩 8 吨，金额按行单价同比例减 = 8×3497 = 27976
//   OUT-1 09-10 出 4 吨；IN-2 09-20 入 5 吨 @3647 = 18235；IN-4 10-02 入 3 吨 @3647 = 10941；OUT-2 10-02 出 2 吨；OUT-3 10-03 出 1 吨（×12米 写法并入 Φ20）
//   Φ25：IN-3 入 4 吨 @3500，订正 −1 吨 → 3 吨 @3500 = 10500（直发 DIR-1 不进库）
// 一、FIFO（老的先出）：OUT-1 4 吨吃 IN-1 → 4×3497 = 13988；OUT-2 2 吨吃 IN-1 剩的 4 吨 → 2×3497 = 6994；OUT-3 1 吨吃 IN-1 再剩的 → 3497；
//     出库成本 = 13988+6994+3497 = 24479；出库销售额 = 15200+8000+4000 = 27200；三笔出库前都有老层，没有同日先后不明/此前无货，待核收入 = 0。
//     剩余层：IN-1 1 吨(3497) + IN-2 5 吨(18235) + IN-4 3 吨(10941) = 9 吨、32673；加 Φ25 10500 → 货值 43173；Φ20 FIFO 剩余均价 = 32673÷9 = 3630.333。
// 二、移动加权（同日先入后出）：09-02 池 8 吨 27976（均价 3497）；09-10 出 4 吨 → 4 吨 13988；09-20 入 5 吨 → 9 吨 32223；
//     10-02 先入 3 吨 → 12 吨 43164（均价恰为 3597），出 2 吨 7194 → 10 吨 35970；10-03 出 1 吨 3597 → 9 吨 32373（均价 3597）；加 Φ25 10500 → 货值 42873。
// 三、两边差：货值 43173 − 42873 = 300 = 9 吨 × (3630.333 − 3597)；这是移动加权余货≠FIFO 余货的设计差，登记在 KNOWN 的 V1/A1，两边各自的值在这里钉死。
function hand(id, title, got, want, tol) {
  n++;
  const ok = Math.abs(got - want) <= (tol || 0.011);
  if (ok) { same++; console.log('  ✅ [' + id + '] ' + title + '　实得=' + Math.round(got * 1000) / 1000 + '　手算=' + want); return; }
  diffs.push({ id, title });
  console.log('  ❌ [' + id + '] ' + title + '　实得=' + Math.round(got * 1000) / 1000 + '　手算=' + want);
}
console.log('\n⑪ 手算断言（FIFO 统一后）');
hand('H1', '看板 periodKpi.outCost（FIFO）= 13988+6994+3497', pk.outCost, 24479);
hand('H2', '报告/日报/AI fifoWin.cogs = 看板同数', fw.cogs, 24479);
hand('H3', '出库销售额 15200+8000+4000', pk.outSale, 27200);
hand('H3', '待核收入 pendSale（三笔出库前都有老层）', pk.pendSale, 0);
hand('H3', '计毛利收入 gSale = 出库 27200 + 直发 DIR-1 22800', pk.gSale, 50000);
hand('H4', 'Φ20 先进先出均价（看板/AI/导出；2026-10-11 起，原移动加权 3597）', PRICE.r2(AVG[PRICE.normSpec(S20)] || 0), 3630.33);
hand('H5', 'Φ20 FIFO 剩余均价（利润页）= 32673÷9', PRICE.r2((PST[PRICE.normSpec(S20)] || {}).avg || 0), 3630.33);
hand('H6', '在库货值：看板先进先出 32673+10500（2026-10-11 起，原移动加权 32373+10500＝42873）', PRICE.r2(remCost), 43173);
hand('H7', '在库货值：FIFO 剩余层 32673+10500', PRICE.r2(leftCost), 43173);
hand('H8', '看板与 FIFO 剩余层的货值差＝0（2026-10-11 起同算法，原差 300）', PRICE.r2(leftCost - remCost), 0);

// ---------- 结论 ----------
const ids = [...new Set(diffs.map(d => d.id))];
const fresh = ids.filter(id => !KNOWN[id] && !/^M-/.test(id));
const fixed = Object.keys(KNOWN).filter(id => ids.indexOf(id) < 0);
console.log('\n不一致编号：' + (ids.length ? ids.map(id => id + (KNOWN[id] ? '（' + KNOWN[id] + '）' : '（新）')).join('\n  ') : '无'));
if (fixed.length) console.log('已对上（可从 KNOWN 去掉）：' + fixed.join('、'));
const mirrorBad = ids.filter(id => /^M-/.test(id));
const bad = fresh.length + mirrorBad.length;
console.log((bad ? '❌' : '✅') + ' d751 全计算台账对照：' + n + ' 项、一致 ' + same + '、不一致 ' + (n - same) + '（已登记 ' + ids.filter(id => KNOWN[id]).length + ' 类、新出现 ' + fresh.length + ' 类、镜像不一致 ' + mirrorBad.length + '）');
process.exit(bad ? 1 : 0);
