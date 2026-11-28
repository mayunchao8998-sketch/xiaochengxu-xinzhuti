// -*- coding: utf-8 -*-
// 问089-6-01 补缺口：同一份合成账上，把「看板前端」算出的经营数（miniprogram/utils 的 stockRemain / fundUsed / periodKpi（看板月 KPI）/
// holdDaysOf / fifoBuild+fifoShadow（盈亏页）/ millOf / priceOf，和 api/monthtrial.js）与「AI」queryMetric 给的数，46 行逐个对跑。
// 每行结论：一致 / 不一致（差多少＋根因）/ 无前端同名数。本机演练桩，不连云端，不改任何业务代码。
// 两份账：甲账＝aieval 标准种子（与 d3641 同账）；乙账＝甲账＋多层 FIFO、未结算入库（暂估价）、直发、作废单、寄存货、未来单、跨日出库。
// 反证（撤修）：①撤：把前端侧额度已用偏 0.001 万 → 恰好两行变不一致；②撤：把账上一张入库单价改 1 元 → 两侧数同步变（证明对跑读的是真数）；③修：复原后回到基线结论。
// 环境：export UNITSTOCK_LEGACY_NEW=1 NODE_PATH=…/lab/node_modules；perl -e 'alarm 300; exec @ARGV' node lab/d3730_front_vs_ai.js
const fs = require('fs');
const C = require('./d2690_fn_common');
const { S, asst, T } = C;
const ai = C.ai;
const M = require('../cloudfunctions/ai/metrics.js');
const P = require('../miniprogram/utils/price.js');
const K = require('../miniprogram/utils/kpi.js');
const F = require('../miniprogram/utils/fifo.js');
const BJ = require('../miniprogram/utils/bjday.js');
const MT = require('../cloudfunctions/api/monthtrial.js');
const TODAY = '2026-09-20', SPEC = 'Φ18×9000', KEY = P.specKey(SPEC), HOLD = P.HOLD_RATE, NONE = '无前端同名数';
const ymd = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const WK0 = ymd(TODAY, -6), MON0 = '2026-09-01';
const clone = o => JSON.parse(JSON.stringify(o));

// ---------- 乙账：在甲账上加难例 ----------
function addHard(S) {
  const inn = (id, date, w, price, settled, extra) => Object.assign({ _id: id, code: id, mode: 'in', voided: false, date, party: '山西建龙实业', truck: '晋M0' + id, settleStatus: settled ? 'settled' : 'unsettled', verified: true,
    items: [settled ? { spec: SPEC, weight: w, pieces: Math.round(w * 0.4), settled: true, costPrice: price, costAmount: w * price } : { spec: SPEC, weight: w, pieces: Math.round(w * 0.4) }], totalWeight: w }, extra || {});
  const out = (id, date, w, price, extra) => Object.assign({ _id: id, code: id, mode: 'out', wxStatus: 'done', voided: false, date, party: '甲家客户有限公司', truck: '晋A' + id, salesOpenid: 'o-sA', salesManager: '业务甲', orgUnit: '电商分公司', channel: 'external',
    payStatus: 'unpaid', saleSettleStatus: 'settled', saleSettleDate: date, saleInvoiceStatus: 'none', exported: true, totalWeight: w, totalSale: w * price, freight: 60,
    items: [{ spec: SPEC, weight: w, pieces: Math.round(w * 0.4), salePrice: price, saleAmount: w * price }] }, extra || {});
  S.orders.push(
    inn('in3', '2026-09-10', 100, 3120, true),                                  // 第二层，价高于第一层
    inn('in4', '2026-09-18', 50, 0, false),                                     // 未结算入库：按发货日指导价暂估
    Object.assign(inn('in5', '2026-09-12', 20, 3100, true), { mode: 'direct', party: '直发客户', salesOpenid: 'o-sA', totalSale: 20 * 3350, saleSettleStatus: 'settled', saleSettleDate: '2026-09-12',
      items: [{ spec: SPEC, weight: 20, pieces: 8, settled: true, costPrice: 3100, costAmount: 62000, salePrice: 3350, saleAmount: 67000 }] }),   // 直发：不进库、进额度
    Object.assign(inn('in6', '2026-09-14', 40, 3000, true), { voided: true }),   // 作废入库
    Object.assign(inn('in7', '2026-09-08', 60, 2800, true), { stockOwner: '某内部单位' }),   // 寄存货：不是公司自营
    inn('in8', '2026-09-25', 80, 3200, true),                                   // 未来单：不算在库
    out('oA3', '2026-09-19', 25, 3330),                                         // 跨日出库
    Object.assign(out('oV', '2026-09-16', 40, 3300), { voided: true })          // 作废出库
  );
}

// ---------- AI 侧：46 行 queryMetric ----------
const REP = id => (id === 'stock_spot_guest' ? 'o-g' : 'o-bT');
async function aiSide() {
  const A = {};
  for (const row of M.ROWS) {
    const me = S.users.find(u => u._openid === REP(row.id));
    const a = { metric: row.id, spec: SPEC, quote: 3400, tons: 10, days: 30, detail: 'full' };
    if (/^margin_(tons|sale|gross|rate)|^margin_cmp/.test(row.id)) a.range = { from: MON0, to: TODAY };
    if (/^mt_/.test(row.id)) a.month = '2026-09';
    const q = await asst.answer(me, 'queryMetric', a, TODAY, ai._t.envLazy(me));
    A[row.id] = { display: q.display, value: q.value };
  }
  return A;
}

// ---------- 前端侧：只调 miniprogram/utils（与页面同一份函数）和 api/monthtrial.js ----------
function feSide(snap, bias) {
  const orders = clone(snap.orders), prices = clone(snap.prices), cfg = snap.millstock.find(x => x._id === 'CONFIG');
  const R = {};
  const rem = P.stockRemain(orders, prices)[KEY] || { weight: 0, cost: 0 };
  R.stock_tons = rem.weight; R.stock_spot_guest = rem.weight;
  const wAge = (P.holdDaysOf(orders)[KEY]) || 0;   // 库存页库龄：剩余批次按吨加权
  // 盈亏页：fifoBuild 的剩余层（最老一批库龄、成本）
  const fb = F.fifoBuild(orders.filter(o => o && !o.stockOwner), (it, o) => P.lineCost(it, o.date, prices), { asOf: TODAY, rateFen: Math.round(HOLD * 100) });
  const layers = (fb.layers || []).filter(L => L.key === KEY && L.milli - L.used > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const old = layers[0], oldAge = old ? BJ.bjDayNo(TODAY) - BJ.bjDayNo(old.date) : 0;
  R.hold_age_days = oldAge; R._hold_age_weighted = wAge;
  R.hold_amount_wan = rem.cost / 10000; R.stock_value_wan = rem.cost / 10000;
  R.hold_perday_yuan = rem.weight * HOLD;
  R.guide_price = P.millOf(prices, SPEC, TODAY); R.purchase_price = P.priceOf(prices, SPEC, TODAY); R.price_spread = R.guide_price - R.purchase_price;
  const firstPx = prices.filter(p => Number(p.diameter) === 18 && p.date <= TODAY).map(p => p.date).sort()[0];
  R.price_change = R.guide_price - P.millOf(prices, SPEC, firstPx);
  // 保本价、报价空间、现在卖的盈亏：盈亏页同一路（fifoShadow，10 吨按 3400 自提）
  const sh = F.fifoShadow(fb, [{ id: 'q', dayNo: BJ.bjDayNo(TODAY), rows: [{ spec: KEY, weight: 10, saleAmount: 10 * 3400 }] }], { rateFen: Math.round(HOLD * 100) })[0];
  const line = sh && sh.rows && sh.rows[0];
  if (line && line.pendMilli === 0 && line.okMilli > 0 && line.okFundFen !== null) {
    const qty = line.okMilli / 1000, even = (line.okCogsFen + line.okFundFen) / 100 / qty;
    R.breakeven_fifo = even; R.quote_room = 3400 - even; R._pnl_incl_fund = (line.okSaleFen - line.okCogsFen - line.okFundFen) / 100;
    R._fund_actual = line.okFundFen / 100; R.loss_pnl = (line.okSaleFen - line.okCogsFen) / 100;   // 与 AI 同口径先取不含资金成本的盈亏，含资金成本的另记
  } else { R.breakeven_fifo = null; R.quote_room = null; R.loss_pnl = null; R._pnl_incl_fund = null; R._fund_actual = null; }
  R.breakeven_avg = (P.stockAvg(orders, prices)[KEY] || 0) + wAge * HOLD;   // 页面：在库均价＋加权库龄×0.45
  R._breakeven_avg_old = (P.stockAvg(orders, prices)[KEY] || 0) + oldAge * HOLD;
  R.hold_interest = 10 * HOLD * 30;   // 前端无独立「压 N 天」函数，仅 HOLD_RATE 常量同源
  // 额度
  const used = P.fundUsed(orders, prices) + (bias || 0) * 10000;
  R.credit_limit = cfg.fundLimit / 10000; R.credit_used = used / 10000; R.cash_left = (cfg.fundLimit - used) / 10000;
  // 期间指标（看板月 KPI／周报同引擎）
  const wk = K.periodKpi(orders, prices, WK0, TODAY), pwk = K.periodKpi(orders, prices, ymd(WK0, -7), ymd(WK0, -1));
  const mo = K.periodKpi(orders, prices, MON0, TODAY), n = Math.round((Date.parse(TODAY) - Date.parse(MON0)) / 86400000) + 1, pmo = K.periodKpi(orders, prices, ymd(MON0, -n), ymd(MON0, -1));
  const tn = k => (k.ready === false ? null : k.outW + k.directW), wn = v => (v === null || v === undefined ? null : v / 10000);
  R.biz_sale_tons = tn(wk); R.biz_sale_wan = wn(wk.sale); R.biz_gross_wan = wn(wk.gross); R.biz_in_tons = NONE;
  R.biz_gross_diff_wan = wk.ready === false || pwk.ready === false ? null : (wk.gross - pwk.gross) / 10000;
  R.margin_tons = tn(mo); R.margin_sale_wan = wn(mo.sale); R.margin_gross_wan = wn(mo.gross); R.margin_rate = mo.rate;
  R.margin_cmp_diff_wan = mo.ready === false || pmo.ready === false ? null : (mo.gross - pmo.gross) / 10000;
  R.my_sale_tons = tn(wk); R.my_sale_wan = wn(wk.sale); R.my_cost_wan = wn(wk.cost); R.my_gross_wan = wn(wk.gross);   // 毛利页名下数默认本周（metrics.js:228），与 margin_ 的本月不同
  // 入库成本均价：FIFO 引擎入库层的原始成本均价（入库批次明细）
  let cw = 0, cf = 0;
  (fb.layers || []).filter(L => L.key === KEY && L.costFen !== null).forEach(L => { cw += L.milli; cf += L.costFen; });
  R.inbound_avg_cost = cw > 0 ? cf * 10 / cw : null;
  R.runout_days = NONE; R.runout_daily_tons = NONE; R.arrive_cars = NONE; R.arrive_tons = NONE;
  // 月末试结：api 版，lineCost 取前端 price.js
  const t = MT.trial({ orders: orders, prices: prices, month: '2026-09', lineCost: P.lineCost });
  const row = nm => t.table.filter(x => x.name === nm)[0] || { occ: 0, recv: 0, adj: 0 };
  ['sale:销售收入', 'buy:采购成本', 'freight:运费'].forEach(s => { const k = s.split(':')[0], nm = s.split(':')[1]; R['mt_' + k + '_occ'] = row(nm).occ / 10000; R['mt_' + k + '_recv'] = row(nm).recv / 10000; R['mt_' + k + '_adj'] = row(nm).adj / 10000; });
  R.mt_diff_wan = t.foot.amount / 10000; R.mt_late_invoices = t.foot.lateInvoices;
  return R;
}

// ---------- 对跑与判分 ----------
function compare(A, R) {
  return M.ROWS.map(r => {
    const u = M.UNITS[r.unit], a = A[r.id], f = R[r.id];
    if (f === NONE) return { id: r.id, name: r.name, ai: a.display, fe: '—', st: NONE, diff: '' };
    if (f === null || f === undefined || !Number.isFinite(Number(f))) return { id: r.id, name: r.name, ai: a.display, fe: '前端不出数', st: '不一致', diff: '前端不出数（待核或失败关闭）' };
    const fd = u.show(Number(f)), same = fd === a.display, av = Number(String(a.display).replace(/,/g, '')), fv = Number(String(fd).replace(/,/g, ''));
    return { id: r.id, name: r.name, ai: a.display, fe: fd, st: same ? '一致' : '不一致', diff: same ? '' : (Math.round((av - fv) * 1e6) / 1e6) + ' ' + u.label + '（AI 减前端）' };
  });
}
// 不一致行的根因与改哪行（只记，不改业务代码）
const WHY = {
  breakeven_avg: '前端 price.js:551 holdDaysOf 不剔寄存货（stockOwner），把寄存货的批次算进加权库龄（乙账 11.59 对 AI 11.48）；AI core.js:74 先剔寄存货。改法：price.js holdDaysOf 的 forEach 前加 !o.stockOwner（该文件与 cloudfunctions/ai/price.js 等多份镜像逐字节同改）',
  credit_used: '前端 price.js:604 fundUsed 不剔寄存货（stockOwner），把寄存货入库额也算进额度已用；AI 取数 data.js:70 orders() 已剔。改法：price.js fundUsed 的 forEach 内 voided 判断后加 o.stockOwner 即 return（多份镜像同改）；须先问清内部单位寄存货该不该占预付额度，目前口径只写「自营」',
  cash_left: '同 credit_used：额度已用多算寄存货，剩余少算同一数'
};
const tally = rows => ({ ok: rows.filter(x => x.st === '一致').length, bad: rows.filter(x => x.st === '不一致').length, na: rows.filter(x => x.st === NONE).length });

(async () => {
  C.seed(S);
  const snapA = clone({ orders: S.orders, prices: S.prices, millstock: S.millstock });
  const AA = await aiSide(), RA = feSide(snapA), cA = compare(AA, RA);
  C.seed(S); addHard(S);
  const snapB = clone({ orders: S.orders, prices: S.prices, millstock: S.millstock });
  const AB = await aiSide(), RB = feSide(snapB), cB = compare(AB, RB);

  console.log('序|id|名称|甲账 AI|甲账 前端|甲账 结论|乙账 AI|乙账 前端|乙账 结论|乙账差');
  cA.forEach((x, i) => { const y = cB[i]; console.log((i + 1) + '|' + x.id + '|' + x.name + '|' + x.ai + '|' + x.fe + '|' + x.st + '|' + y.ai + '|' + y.fe + '|' + y.st + '|' + y.diff); });
  cB.filter(x => x.st === '不一致').forEach(x => console.log('根因 ' + x.id + '：' + (WHY[x.id] || '未归因')));
  console.log('附：甲账 库龄最老 ' + RA.hold_age_days + ' 天／加权 ' + RA._hold_age_weighted + ' 天；乙账 最老 ' + RB.hold_age_days + '／加权 ' + RB._hold_age_weighted
    + '；乙账 盈亏页含资金成本盈亏 ' + RB._pnl_incl_fund + '、不含 ' + RB.loss_pnl + '、资金成本 ' + RB._fund_actual + '；乙账 在库均价保本(加权库龄) ' + RB.breakeven_avg + '／(最老库龄) ' + RB._breakeven_avg_old);
  const tA = tally(cA), tB = tally(cB);
  console.log('甲账 一致 ' + tA.ok + ' 不一致 ' + tA.bad + ' 无前端同名数 ' + tA.na + '；乙账 一致 ' + tB.ok + ' 不一致 ' + tB.bad + ' 无前端同名数 ' + tB.na);
  if (process.env.D3730_OUT) fs.writeFileSync(process.env.D3730_OUT, JSON.stringify({ A: cA, B: cB }, null, 1), 'utf8');

  // 断言：覆盖完整、每个不一致必带差额、基线结论钉死
  T.ok(M.ROWS.length === 46 && cA.length === 46 && cB.length === 46, '46 行（问770 删 breakeven_avg、inbound_avg_cost 两行）在甲、乙两账上都逐行给出结论（实际 ' + M.ROWS.length + ' 行）');
  T.ok(cA.concat(cB).every(x => x.st !== '不一致' || x.diff), '每个不一致行都写了差多少');
  T.ok(tA.ok + tA.bad + tA.na === 46 && tB.ok + tB.bad + tB.na === 46, '三类结论合计 46');
  T.ok(['arrive_cars', 'arrive_tons', 'runout_days', 'runout_daily_tons', 'biz_in_tons'].every(id => cA.find(x => x.id === id).st === NONE), '5 行前端确无同名数（到货 2、可撑天 2、窗口进货吨 1）');
  // 10-25 审核（合入问089-补-C 时）：前端 fundUsed／holdDaysOf 已剔寄存货，原「乙账恰好 3 行不一致」改严为乙账零行不一致；三行根因仍留在 WHY 备查
  T.ok(cB.filter(x => x.st === '不一致').length === 0 && ['cash_left', 'credit_used'].every(id => WHY[id]), '乙账：零行不一致（问089-补-C 修掉 breakeven_avg、credit_used、cash_left 三行；hold_age_days 已修为取最老批而一致）');
  T.ok(['stock_tons', 'hold_amount_wan', 'stock_value_wan', 'credit_used', 'credit_limit', 'cash_left', 'margin_gross_wan', 'margin_sale_wan'].every(id => cA.find(x => x.id === id).st === '一致'), '甲账：库存、货值、额度、月毛利、月销售额与前端一致');
  console.log('基线三类数：甲 ' + JSON.stringify(tA) + ' 乙 ' + JSON.stringify(tB));

  // ---- 反证（撤修）----
  const RA2 = feSide(snapA, 0.001), cA2 = compare(AA, RA2);
  const ch = cA2.filter((x, i) => x.st !== cA[i].st);
  T.ok(ch.length === 2 && ch.map(x => x.id).sort().join() === 'cash_left,credit_used' && ch.every(x => x.st === '不一致'), '反证① 前端额度已用偏 0.001 万 → 恰好 credit_used、cash_left 两行变不一致：' + ch.map(x => x.id + ' ' + x.diff).join('；'));
  C.seed(S);
  const s2 = clone(snapA); const in1 = s2.orders.find(o => o._id === 'in1'); in1.items[0].costPrice = 3001; in1.items[0].costAmount = 600200;
  S.orders.find(o => o._id === 'in1').items[0].costPrice = 3001; S.orders.find(o => o._id === 'in1').items[0].costAmount = 600200;
  const AA3 = await aiSide(), cA3 = compare(AA3, feSide(s2));
  T.ok(AA3.credit_used.display !== AA.credit_used.display && cA3.find(x => x.id === 'credit_used').fe === AA3.credit_used.display, '反证② 改账上入库单价：AI 额度已用 ' + AA.credit_used.display + ' 变 ' + AA3.credit_used.display + '，前端同步到同一数');
  T.ok(JSON.stringify(tally(cA3)) === JSON.stringify(tA), '反证② 改价后三类结论数不变（两侧同源同动）');
  // 根因反证：前端喂入的单据先剔寄存货（修）→ 乙账 credit_used、cash_left、breakeven_avg 三行转一致；撤回（不剔）则仍不一致
  const snapB2 = clone(snapB); snapB2.orders = snapB2.orders.filter(o => !o.stockOwner);
  const cB2 = compare(AB, feSide(snapB2)), okIds = ['credit_used', 'cash_left'];
  // 10-25 审核：修已进 price.js，撤修反证改为抹掉寄存货标记（前端就会把寄存货算进去）→ 三行必须变不一致
  const snapB3 = clone(snapB); snapB3.orders = snapB3.orders.map(o => { const c = Object.assign({}, o); delete c.stockOwner; return c; });
  const cB3 = compare(AB, feSide(snapB3));
  T.ok(okIds.every(id => cB2.find(x => x.id === id).st === '一致') && okIds.every(id => cB.find(x => x.id === id).st === '一致') && okIds.every(id => cB3.find(x => x.id === id).st === '不一致'), '根因反证 前端剔寄存货（现行）与预先剔掉同数、三行一致；抹掉寄存货标记 → 额度已用、剩余、均价保本三行变不一致（寄存货是这三行的根因）');
  T.ok(cB.find(x => x.id === 'hold_age_days').st === '一致' && cA.find(x => x.id === 'hold_age_days').st === '一致', '问089-6 hold_age_days 取最老一批库龄后，甲、乙两账都与前端盈亏页最老批库龄一致');
  T.ok(RB.hold_age_days > RB._hold_age_weighted, '乙账多批在库：最老批库龄 ' + RB.hold_age_days + ' 天大于加权 ' + RB._hold_age_weighted + ' 天（否则本行反证无力）');
  // 撤修反证：把 hold_age_days 的 pick 撤回旧写法（取加权平均的「库龄天」列）→ 乙账必变不一致
  {
    const row = M.ROWS.find(r => r.id === 'hold_age_days'), keep = row.pick, keepG = row.groups;
    row.pick = r => { const t = (r && r.table) || []; return t.length ? Math.max.apply(null, t.map(x => Number(x['库龄天']))) : 0; };
    C.seed(S); addHard(S);
    const AR = await aiSide(); row.pick = keep; row.groups = keepG;
    const cR = compare(AR, RB).find(x => x.id === 'hold_age_days');
    T.ok(cR.st === '不一致', '撤修反证 pick 撤回旧的加权库龄列 → hold_age_days 乙账变不一致：' + cR.ai + ' 对 ' + cR.fe);
  }
  C.seed(S);
  const AA4 = await aiSide(), cA4 = compare(AA4, feSide(snapA));
  T.ok(JSON.stringify(cA4.map(x => x.st)) === JSON.stringify(cA.map(x => x.st)), '反证③ 复原后 46 行结论与基线逐行相同');
  T.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
