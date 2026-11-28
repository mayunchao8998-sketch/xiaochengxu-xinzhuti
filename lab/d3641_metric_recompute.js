// -*- coding: utf-8 -*-
// 问089-6-01 复算：46 个经营数指标，每个都用 queryMetric 取一次成品数，再由本文件自己从原始单据（S.orders / S.prices / S.millstock）
// 独立复算（先进先出自写，不调 price.js / fifo.js / metrics.js 的任何函数），逐条比对展示值。
// 反证：①把独立侧某个期望数改错一个 → 必红；②把工具侧种子改一个单价 → 多项变红；③复原后重新绿。
const C = require('./d2690_fn_common');
const { S, asst, T } = C;
const ai = C.ai;
const M = require('../cloudfunctions/ai/metrics.js');
const TODAY = '2026-09-20', SPEC = '\u03a618\u00d79000', HOLD = 0.45, SPREAD = 103;
const f3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
const f0 = v => String(Math.round(v));
const ymd = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// ---------- 独立复算（只看原始单据）----------
function expected(src) {
  const E = {};
  const ok = o => o && o.voided !== true && !o.stockOwner;
  const items = (o, spec) => (o.items || []).filter(it => !spec || it.spec === spec);
  const wt = (o, spec) => items(o, spec).reduce((a, it) => a + Number(it.weight || 0), 0);
  // 先进先出：入库层按日期；出库按日期、_id 顺序依次吃最老层
  const layersAt = (spec, upTo, onConsume) => {
    const L = src.orders.filter(o => ok(o) && o.mode === 'in' && o.date <= upTo).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a._id < b._id ? -1 : 1))
      .map(o => items(o, spec).map(it => ({ date: o.date, w: Number(it.weight), cost: Number(it.costAmount) / Number(it.weight) }))).reduce((a, b) => a.concat(b), []).filter(x => x.w > 0);
    const outs = src.orders.filter(o => ok(o) && (o.mode === 'out' || o.mode === 'direct') && o.date <= upTo).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a._id < b._id ? -1 : 1));
    outs.forEach(o => { let need = wt(o, spec); let cogs = 0; for (let i = 0; i < L.length && need > 1e-9; i++) { const t = Math.min(need, L[i].w); L[i].w -= t; need -= t; cogs += t * L[i].cost; } if (onConsume) onConsume(o, wt(o, spec), cogs); });
    return L.filter(x => x.w > 1e-9);
  };
  const L = layersAt(SPEC, TODAY);
  const bal = L.reduce((a, x) => a + x.w, 0), val = L.reduce((a, x) => a + x.w * x.cost, 0);
  const oldest = L[0], age = days(oldest.date, TODAY), fifoCost = oldest.cost + age * HOLD;
  E.stock_tons = f3(bal); E.stock_spot_guest = f3(bal);
  E.hold_age_days = f0(age); E.hold_amount_wan = f3(val / 10000); E.stock_value_wan = f3(val / 10000);
  E.hold_perday_yuan = f2(bal * HOLD);
  // 价格：Φ18 取今天及之前最近一个有价日的 mill
  const px = src.prices.filter(p => p.diameter === 18 && p.date <= TODAY).sort((a, b) => a.date < b.date ? -1 : 1);
  const last = px[px.length - 1], first = px[0];
  E.guide_price = f2(last.mill); E.purchase_price = f2(last.mill - last.spread); E.price_spread = f2(last.spread);
  E.price_change = f2(last.mill - first.mill);
  E.breakeven_fifo = f2(fifoCost);
  E.quote_room = f2(3400 - fifoCost);
  E.hold_interest = f2(10 * HOLD * 30);
  E.loss_pnl = f2(10 * (3400 - oldest.cost));
  // 额度：上限取 millstock/CONFIG；已用＝累计采购额（入库、直发的行金额）
  const lim = src.millstock.find(x => x._id === 'CONFIG').fundLimit;
  const used = src.orders.filter(o => ok(o) && (o.mode === 'in' || o.mode === 'direct')).reduce((a, o) => a + items(o).reduce((b, it) => b + Number(it.costAmount), 0), 0);
  E.credit_limit = f3(lim / 10000); E.credit_used = f3(used / 10000); E.cash_left = f3((lim - used) / 10000);
  // 窗口内销售：吨、额、FIFO 成本
  const win = (from, to) => { let t = 0, s = 0, c = 0, inW = 0;
    layersAt(SPEC, to, (o, w, cogs) => { if (o.date >= from) { t += w; s += items(o, SPEC).reduce((a, it) => a + Number(it.saleAmount), 0); c += cogs; } });
    src.orders.filter(o => ok(o) && o.mode === 'in' && o.date >= from && o.date <= to).forEach(o => { inW += wt(o, SPEC); });
    return { t, s, c, g: s - c, inW }; };
  const wk0 = ymd(TODAY, -6);   // 本周：周一 09-14 起；今天周日 → 往前 6 天
  const wkW = win(wk0, TODAY), wkP = win(ymd(wk0, -7), ymd(wk0, -1));
  E.biz_sale_tons = f3(wkW.t); E.biz_sale_wan = f3(wkW.s / 10000); E.biz_gross_wan = f3(wkW.g / 10000); E.biz_in_tons = f3(wkW.inW);
  E.biz_gross_diff_wan = f3((wkW.g - wkP.g) / 10000);
  const mw = win('2026-09-01', TODAY), n = days('2026-09-01', TODAY) + 1, pw = win(ymd('2026-09-01', -n), ymd('2026-09-01', -1));
  E.margin_tons = f3(mw.t); E.margin_sale_wan = f3(mw.s / 10000); E.margin_gross_wan = f3(mw.g / 10000); E.margin_rate = f1(mw.g / mw.s * 100);
  E.margin_cmp_diff_wan = f3((mw.g - pw.g) / 10000);
  E.my_sale_tons = E.margin_tons; E.my_sale_wan = E.margin_sale_wan; E.my_cost_wan = f3(mw.c / 10000); E.my_gross_wan = E.margin_gross_wan;
  // 入库成本均价：Φ18 入库单的加权单价（不扣出库）
  const ins = src.orders.filter(o => ok(o) && o.mode === 'in');
  // 撑几天：近 14 个自然日（含今天）日均出库；工具先把日均取 2 位再除，所以另列精确值
  const from14 = ymd(TODAY, -13); let out14 = 0;
  src.orders.filter(o => ok(o) && (o.mode === 'out' || o.mode === 'direct') && o.date >= from14 && o.date <= TODAY).forEach(o => { out14 += wt(o, SPEC); });
  E.runout_exact = out14 / 14; E.runout_days = f0(bal / (out14 / 14)); E.runout_daily_tons = f3(out14 / 14);
  E.arrive_cars = f0(src.orders.filter(o => ok(o) && o.mode === 'in' && o.date === TODAY).length);
  E.arrive_tons = f3(src.orders.filter(o => ok(o) && o.mode === 'in' && o.date === TODAY).reduce((a, o) => a + wt(o), 0));
  // 月末试结（2026-09）：发生月＝单据日所在月；无发票日、无结算日 → 收到月为空，调整后＝发生月
  const MON = '2026-09', inM = o => String(o.date).slice(0, 7) === MON;
  const saleOcc = src.orders.filter(o => ok(o) && o.mode === 'out' && inM(o)).reduce((a, o) => a + Number(o.totalSale), 0);
  const buyOcc = src.orders.filter(o => ok(o) && o.mode === 'in' && inM(o)).reduce((a, o) => a + items(o).reduce((b, it) => b + Number(it.costAmount), 0), 0);
  const hasRecv = o => !!(o.saleSettleDate || (o.items || []).some(it => it.invoiceDate));
  const recvSale = src.orders.filter(o => ok(o) && o.mode === 'out' && o.saleSettleDate && o.saleSettleDate.slice(0, 7) === MON).reduce((a, o) => a + Number(o.totalSale), 0);
  const recvBuy = src.orders.filter(o => ok(o) && o.mode === 'in').reduce((a, o) => a + items(o).filter(it => it.invoiceDate && it.invoiceDate.slice(0, 7) === MON).reduce((b, it) => b + Number(it.costAmount), 0), 0);
  const freight = src.orders.filter(o => ok(o) && o.mode === 'out' && inM(o)).reduce((a, o) => a + Number(o.freight || 0) * Number(o.totalWeight || 0), 0);
  const noRecvSale = src.orders.filter(o => ok(o) && o.mode === 'out' && inM(o) && !hasRecv(o)).reduce((a, o) => a + Number(o.totalSale), 0);
  const noRecvBuy = src.orders.filter(o => ok(o) && o.mode === 'in' && inM(o)).reduce((a, o) => a + items(o).filter(it => !it.invoiceDate).reduce((b, it) => b + Number(it.costAmount), 0), 0);
  E.mt_sale_occ = f3(saleOcc / 10000); E.mt_sale_recv = f3(recvSale / 10000); E.mt_sale_adj = f3(saleOcc / 10000);
  E.mt_buy_occ = f3(buyOcc / 10000); E.mt_buy_recv = f3(recvBuy / 10000); E.mt_buy_adj = f3(buyOcc / 10000);
  E.mt_freight_occ = f3(freight / 10000); E.mt_freight_recv = f3(0); E.mt_freight_adj = f3(freight / 10000);
  E.mt_diff_wan = f3((noRecvSale + noRecvBuy) / 10000);   // 本月发生、尚无发票或结算日的单：销售出库未结算＋采购入库未收票
  E.mt_late_invoices = f0(0);
  return E;
}
const REP = id => (id === 'stock_spot_guest' ? 'o-g' : 'o-bT');
async function actual() {
  const A = {};
  for (const row of M.ROWS) {
    const who = REP(row.id), me = S.users.find(u => u._openid === who);
    const a = { metric: row.id, spec: SPEC, quote: 3400, tons: 10, days: 30, detail: 'full' };
    if (/^margin_(tons|sale|gross|rate)|^margin_cmp/.test(row.id)) a.range = { from: '2026-09-01', to: TODAY };
    if (/^mt_/.test(row.id)) a.month = '2026-09';
    const q = await asst.answer(me, 'queryMetric', a, TODAY, ai._t.envLazy(me));
    A[row.id] = q.display;
  }
  return A;
}
const diffOf = (E, A) => M.ROWS.filter(r => E[r.id] !== A[r.id]).map(r => r.id + ' 期望 ' + E[r.id] + ' 实得 ' + A[r.id]);
(async () => {
  C.seed(S);
  const snap = JSON.parse(JSON.stringify({ orders: S.orders, prices: S.prices, millstock: S.millstock }));
  const E = expected(snap), A = await actual();
  T.ok(M.ROWS.length === 46 && M.ROWS.every(r => E[r.id] !== undefined), '46 个指标都有独立复算值（实际 ' + M.ROWS.length + ' 行）');
  M.ROWS.forEach(r => {
    T.ok(E[r.id] === A[r.id], r.id + '：独立复算 ' + E[r.id] + ' = 成品数 ' + A[r.id]);
  });
  // 日均出库：10-24 起工具按精确值 3 位，与独立复算逐字一致
  T.ok(A.runout_daily_tons === E.runout_daily_tons && E.runout_daily_tons === '7.286', 'runout_daily_tons：工具 ' + A.runout_daily_tons + ' 与精确 ' + E.runout_daily_tons + ' 逐字一致（10-24 裁定：不再先取两位）');
  // ---- 反证 ----
  const bad1 = JSON.parse(JSON.stringify(E)); bad1.credit_used = f3(96.6 + 0.001);
  T.ok(diffOf(bad1, A).length === 1 && /credit_used/.test(diffOf(bad1, A)[0]), '反证① 独立侧把额度已用改错 0.001 → 恰有 1 项变红');
  const bad2 = JSON.parse(JSON.stringify(E)); bad2.margin_gross_wan = f3(-1.176 + 0.001);
  T.ok(diffOf(bad2, A).some(x => /margin_gross_wan/.test(x)), '反证② 独立侧把毛利改错 0.001 → 变红');
  S.orders.find(o => o._id === 'in1').items[0].costPrice = 3001; S.orders.find(o => o._id === 'in1').items[0].costAmount = 600200;   // 工具侧改一个入库价
  const A2 = await actual(), d2 = diffOf(E, A2);
  T.ok(d2.length >= 6 && d2.some(x => /margin_gross_wan/.test(x)) && d2.some(x => /stock_value_wan/.test(x)) && d2.some(x => /credit_used/.test(x)), '反证③ 工具侧入库单价 3000→3001 → 至少 6 项变红（含毛利、库存货值、额度已用）：实红 ' + d2.length + ' 项');
  C.seed(S);
  const A3 = await actual();
  T.ok(diffOf(E, A3).length === 0, '复原后 0 项不一致');
  T.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
