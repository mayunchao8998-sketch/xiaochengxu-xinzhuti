// 2026-10-11 在库口径改先进先出后，移动加权只留作演练对照件，生产代码不引用。
// 原样取自 miniprogram/utils/price.js（删除前 6bc71d9a）的 MP_EPS / mpDraw / mpTidy / movingPool，逻辑逐字未改；
// 依赖的 specKey / lineCost / stockCutDay 从生产 price.js 取。供演练做旧口径对照和反证。
'use strict';
// bind(P)：用任一份 price.js 副本（P 提供 specKey / lineCost / stockCutDay）装出对照函数，演练可逐份副本对照；
// 默认导出绑生产正本 miniprogram/utils/price.js。
function bind(P) {
const { specKey, lineCost, stockCutDay } = P;

// 移动加权池子（2026-10-11 起 stockRemain / kpi.avgAsOf 不再调用，在库口径改先进先出，见上；函数保留，只剩演练和旧判据在用）。
// 2026-10-09 曾是 stockRemain 与 kpi.avgAsOf / periodKpi 共用的走账。
// 返回每规格 { inW, outW, amt, pw, uw, owe, last, outs, pendOutW, corrPendW, dayAssumedW }：
//   amt/pw 在库有价部分；uw 在库未计价吨（成本不明，不进均价）；owe 实物卖超欠着的吨（下一笔入库先补）；
//   last 池子最后一次有价货时的均价；outs 逐笔出库成本 { o, it, date, w, cost, costW, pendW, assumed, orphan }；
//   pendOutW 出库里成本待核的吨（混堆未计价份额＋卖超＋订正找不到原单）；corrPendW 订正找不到原单/冲过头的吨；
//   dayAssumedW 同日既有入库又有出库、按「同日先入后出」假设走账的出库吨（日内先后没有业务时间可核）。
// 恒等式：pw + uw − owe ＝ inW − outW（实物吨），pricedW 永不大于实物吨。
const MP_EPS = 0.0005;
function mpDraw(g, w) {   // 从混堆里按比例出 w 吨：有价那份按当时均价结转成本，未计价那份成本待核，不够的记卖超
  const phys = g.pw + g.uw, take = Math.min(w, Math.max(0, phys));
  const tp = phys > 0 ? take * g.pw / phys : 0, tu = take - tp;
  const cost = g.pw > 0 ? tp * g.amt / g.pw : 0;
  g.amt -= cost; g.pw -= tp; g.uw -= tu;
  const over = w - take;
  g.owe += over;
  return { cost: cost, costW: tp, pendW: tu + over };
}
function mpTidy(g) {
  if (g.pw <= MP_EPS) { g.amt = 0; g.pw = 0; }
  if (g.uw <= MP_EPS) g.uw = 0;
  if (g.owe <= MP_EPS) g.owe = 0;
  if (g.pw > 0) g.last = g.amt / g.pw;
}
function movingPool(orders, prices, asOf) {
  const cutDay = stockCutDay(asOf);
  // 2026-10-09 杨总报（审核改）：承岳库 Φ12×12000 在库 107.824 吨，结算单 3122 元/吨＝336,626.53，库存页却显 3,073／331,295。
  const live = (orders || []).filter(o => o && o.voided !== true && (o.mode === 'in' || o.mode === 'out') && !(cutDay && String(o.date || '') > cutDay));   // 直发不进库；未来单不进池子
  const rows = [], byCode = {}, corrs = [];
  live.forEach(o => {
    const code = String(o.code || ''), corr = String(o.correctsCode || ''), date = String(o.date || '');
    (o.items || []).forEach((it, j) => {
      const w = Number((it && it.weight) || 0);
      // 2026-09-20 追加式订正：负吨数是订正笔（不改原记录、另记一笔抵掉）；0 跳过。
      if (!w || !isFinite(w)) return;
      const r = { o: o, it: it, date: date, mode: o.mode, code: code, line: j, key: specKey(it.spec), w: w, orphan: false, amt: 0, priced: false };   // 2026-10-04 R6 Q1：分桶键用规格键 specKey
      if (o.mode === 'in') { const lc = lineCost(it, date, prices); r.priced = !!lc.priced; r.amt = Number(lc.amount || 0); }
      if (corr) { r.target = corr; corrs.push(r); return; }
      if (w < 0) r.orphan = true;   // 负吨却没指回原单：同「找不到原单」，只动实物、成本待核
      rows.push(r);
      if (code) (byCode[code] = byCode[code] || []).push(r);
    });
  });
  const cmpRow = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || a.line - b.line;
  corrs.sort(cmpRow).forEach(c => {
    const cand = (byCode[c.target] || []).filter(x => x.key === c.key && x.mode === c.mode);
    if (!cand.length) { c.orphan = true; rows.push(c); return; }
    if (c.w > 0) {   // 补记：原单同日、排在原单各行之后
      c.date = cand[0].date; c.code = cand[0].code; c.line = 1000 + c.line;
      rows.push(c); byCode[c.target].push(c);
      return;
    }
    let need = -c.w;   // 冲减：从原单同规格最后一行往前扣，入库行金额按行单价同比例减
    for (let i = cand.length - 1; i >= 0 && need > 1e-9; i--) {
      const x = cand[i];
      if (x.w <= 0) continue;
      const take = Math.min(need, x.w);
      if (x.mode === 'in') x.amt -= x.amt * take / x.w;
      x.w -= take; need -= take;
    }
    if (need > 1e-9) { c.w = -need; c.orphan = true; rows.push(c); }   // 冲过头：多出的只动实物，成本待核
  });
  // 同日同规格既有入又有出 → 这天的出库按假设走账
  const mixed = {};
  rows.forEach(r => { if (Math.abs(r.w) > 1e-9) { const m = mixed[r.key + '|' + r.date] || (mixed[r.key + '|' + r.date] = {}); m[r.mode] = true; } });
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.mode === b.mode ? 0 : a.mode === 'in' ? -1 : 1) || cmpRow(a, b));
  const map = {};
  rows.forEach(r => {
    if (Math.abs(r.w) <= 1e-9) return;
    const k = r.key;
    const g = map[k] || (map[k] = { inW: 0, outW: 0, amt: 0, pw: 0, uw: 0, owe: 0, last: 0, outs: [], pendOutW: 0, corrPendW: 0, dayAssumedW: 0 });
    if (r.orphan) g.corrPendW += Math.abs(r.w);
    if (r.mode === 'in') {
      g.inW += r.w;
      if (r.w > 0) {
        const pay = Math.min(g.owe, r.w), w = r.w - pay;   // 先补实物卖超
        g.owe -= pay;
        if (w > 0) { if (r.priced) { g.amt += r.amt * w / r.w; g.pw += w; } else g.uw += w; }
      } else {
        mpDraw(g, -r.w);   // 找不到原单的负入库：按混堆比例减，不记出库成本
      }
    } else {
      g.outW += r.w;
      const assumed = !!(mixed[k + '|' + r.date] || {}).in;
      if (r.w > 0) {
        const t = mpDraw(g, r.w);
        const pendW = t.pendW;   // 找不到原单的补记出库照常按均价结转，另记 corrPendW 待核
        g.outs.push({ o: r.o, it: r.it, date: r.date, w: r.w, cost: t.cost, costW: t.costW, pendW: pendW, assumed: assumed, orphan: r.orphan });
        g.pendOutW += pendW;
        if (assumed) g.dayAssumedW += r.w;
      } else {   // 找不到原单的出库冲回：实物回来，成本不明进未计价
        const pay = Math.min(g.owe, -r.w);
        g.owe -= pay; g.uw += -r.w - pay;
        g.outs.push({ o: r.o, it: r.it, date: r.date, w: r.w, cost: 0, costW: 0, pendW: -r.w, assumed: assumed, orphan: true });
        g.pendOutW += -r.w;
      }
    }
    mpTidy(g);
  });
  return map;
}

return { movingPool, mpDraw, mpTidy, MP_EPS };
}

module.exports = Object.assign(bind(require('../miniprogram/utils/price.js')), { bind });
