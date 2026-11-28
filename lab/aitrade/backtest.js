// 2026-10-04 待办 T10（返修八）
// AI 贸易 · 离线回测（03 §13；04 F05）。只用合成/授权离线样本，按评估日 D 滚动截断重放：
// 决策函数只拿到 D 当天及以前的价格、订单、反馈；D 以后的订单只用来给这次决定「事后打分」，不进决策输入。
// 回测通过只说明机制正确，不等于真实市场预测已验证；样本不足时写数据不足，不给成功率。
'use strict';
const MIN_KNOWN = 5;          // 有明确盈亏的评估点少于此数 → 数据不足，不报成功率
const DAY = 86400000;

const dayNo = d => Math.floor(Date.parse(d + 'T00:00:00Z') / DAY);
const okDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z'));
const money = (milli, fen) => Math.round(milli * fen / 1000);

// 截断：缺日期或日期晚于 D 的一律不进视图（事后反馈用其发生日 at）
function truncate(sample, D) {
  if (!okDay(D)) throw new Error('BACKTEST_BAD_DAY');
  const keep = (rows, f) => (Array.isArray(rows) ? rows : []).filter(r => r && okDay(r[f]) && r[f] <= D).map(r => Object.freeze(Object.assign({}, r)));
  return Object.freeze({ asOf: D, prices: Object.freeze(keep(sample.prices, 'date')), orders: Object.freeze(keep(sample.orders, 'date')), feedback: Object.freeze(keep(sample.feedback, 'at')) });
}

// 事后打分（只认 kind:'sale' 的成交行，需求单不算销售）：D 之后 horizonDays 内同规格销售按先入先出消耗买入量；没卖掉的按期末持有计持货成本；退货冲减已卖量
function score(sample, D, buy, o) {
  const end = dayNo(D) + o.horizonDays;
  const fut = (sample.orders || []).filter(r => r && r.kind === 'sale' && r.specKey === buy.specKey && okDay(r.date) && r.date > D && dayNo(r.date) <= end).sort((a, b) => a.date < b.date ? -1 : 1);
  let left = buy.qtyMilli, revenue = 0, hold = 0, unknown = false, soldMilli = 0;
  const rate = o.holdRatePerYear;
  fut.forEach(r => {
    const q = Math.max(0, Math.min(left, r.qtyMilli || 0));
    if (q > 0) {
      if (!Number.isInteger(r.saleFenPerTon)) unknown = true; else revenue += money(q, r.saleFenPerTon);
      hold += Math.round(money(q, buy.priceFenPerTon) * rate * (dayNo(r.date) - dayNo(D)) / 365);
      left -= q; soldMilli += q;
    }
    const back = Math.min(soldMilli, r.returnMilli || 0);          // 退货：已卖量回到手上，收入按买入价回冲
    if (back > 0 && Number.isInteger(r.saleFenPerTon)) { revenue -= money(back, r.saleFenPerTon); left += back; soldMilli -= back; }
  });
  if (left > 0) hold += Math.round(money(left, buy.priceFenPerTon) * rate * o.horizonDays / 365);
  const cost = money(buy.qtyMilli, buy.priceFenPerTon);
  if (buy.qtyMilli <= 0 || soldMilli === 0 && left === buy.qtyMilli && !unknown) return { outcome: 'unfilled', soldMilli: 0, unsoldMilli: left, profitFen: -hold };
  if (unknown) return { outcome: 'unknown', soldMilli: soldMilli, unsoldMilli: left, profitFen: null };
  const profit = revenue - money(soldMilli, buy.priceFenPerTon) - hold;
  return { outcome: profit >= 0 ? 'profit' : 'loss', soldMilli: soldMilli, unsoldMilli: left, profitFen: profit, tiedFen: cost };
}

// policy(view) → {specKey, qtyMilli, priceFenPerTon} 或 null（不采购）。资金上限、最小量由评估框架强制，不信任 policy
function backtest(sample, points, policy, opts) {
  const o = Object.assign({ horizonDays: 30, holdRatePerYear: 0.06, fundCapFen: Infinity }, opts || {});
  const rows = [];
  (points || []).forEach(D => {
    const view = truncate(sample, D);
    const d = policy(view);
    if (!d) { rows.push({ asOf: D, outcome: 'no_buy' }); return; }
    const price = Number.isInteger(d.priceFenPerTon) && d.priceFenPerTon > 0 ? d.priceFenPerTon : null;
    if (!price || !Number.isInteger(d.qtyMilli) || d.qtyMilli <= 0 || typeof d.specKey !== 'string') { rows.push({ asOf: D, outcome: 'invalid_decision' }); return; }
    const cap = Number.isFinite(o.fundCapFen) ? Math.floor(o.fundCapFen * 1000 / price) : d.qtyMilli;
    const qty = Math.min(d.qtyMilli, cap);
    if (qty <= 0) { rows.push({ asOf: D, outcome: 'fund_blocked' }); return; }
    const buy = { specKey: d.specKey, qtyMilli: qty, priceFenPerTon: price };
    rows.push(Object.assign({ asOf: D, buy: buy, cappedByFund: qty < d.qtyMilli }, score(sample, D, buy, o)));
  });
  const n = k => rows.filter(r => r.outcome === k).length;
  const known = n('profit') + n('loss');
  const summary = { points: rows.length, profit: n('profit'), loss: n('loss'), unfilled: n('unfilled'), unknown: n('unknown'), noBuy: n('no_buy'),
    totalProfitFen: rows.reduce((s, r) => s + (Number.isInteger(r.profitFen) ? r.profitFen : 0), 0) };
  const insufficient = known < MIN_KNOWN;
  return { status: insufficient ? 'INSUFFICIENT_DATA' : 'OK', successRate: insufficient ? null : n('profit') / known, summary: summary, rows: rows };
}

// 基线：常规按单采购——在评估日只买当日视图内已有的「订单需求」量，按视图最新报价
function baselinePolicy(specKey) {
  return view => {
    const need = view.orders.filter(r => r.specKey === specKey && r.date === view.asOf).reduce((s, r) => s + (r.qtyMilli || 0), 0);
    const px = view.prices.filter(r => r.specKey === specKey).sort((a, b) => a.date < b.date ? 1 : -1)[0];
    return need > 0 && px ? { specKey: specKey, qtyMilli: need, priceFenPerTon: px.fenPerTon } : null;
  };
}
module.exports = { backtest: backtest, truncate: truncate, score: score, baselinePolicy: baselinePolicy, MIN_KNOWN: MIN_KNOWN };
