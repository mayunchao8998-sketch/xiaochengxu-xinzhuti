// F05 · 回测：不读 D 以后的数据；未知利润不算成功；亏损/未成交保留；样本不足不给成功率。
'use strict';
const B = require('./backtest');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const SK = 'HRB400E|16|12';
const day = n => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10);
// 合成样本：每 10 天一个评估点，价格 3000 元/吨，随后 5 天卖出的价格由 f 决定
function sample(n, f) {
  const prices = [], orders = [];
  for (let i = 0; i < n; i++) {
    prices.push({ date: day(i * 10), specKey: SK, fenPerTon: 300000 });
    orders.push({ date: day(i * 10), specKey: SK, qtyMilli: 10000 });
    const s = f(i); if (s) orders.push(Object.assign({ kind: 'sale', date: day(i * 10 + 5), specKey: SK, qtyMilli: 10000 }, s));
  }
  return { prices: prices, orders: orders, feedback: [{ at: day(3), kind: 'late' }, { at: day(1000), kind: 'future' }] };
}
const pts = n => Array.from({ length: n }, (_, i) => day(i * 10));
const buyAll = view => ({ specKey: SK, qtyMilli: 10000, priceFenPerTon: 300000 });

T('F05', '截断：策略看到的价格/订单/反馈日期都不晚于 D；改动 D 之后的数据不改变决策', async ck => {
  const s = sample(8, i => ({ saleFenPerTon: 330000 }));
  let seenMax = '', views = [];
  B.backtest(s, pts(8), v => { views.push(v); [].concat(v.prices, v.orders).forEach(r => { if (r.date > seenMax) seenMax = r.date; }); v.feedback.forEach(r => { if (r.at > v.asOf) seenMax = 'LEAK'; }); return buyAll(v); });
  ck(views.every(v => [].concat(v.prices, v.orders).every(r => r.date <= v.asOf) && v.feedback.every(r => r.at <= v.asOf)), '每个视图里没有 D 之后的行');
  ck(views[0].orders.length === 1 && views[0].prices.length === 1, '首个评估点只看到当天一条价和一条订单');
  ck(Object.isFrozen(views[0]) && Object.isFrozen(views[0].orders), '视图冻结，策略改不了');
  const s2 = JSON.parse(JSON.stringify(s)); s2.prices.push({ date: day(7 * 10 + 1), specKey: SK, fenPerTon: 1 }); s2.orders.forEach(r => { if (r.date > day(30)) r.saleFenPerTon = 1; });
  const dec = (smp) => { const out = []; B.backtest(smp, [day(30)], v => { out.push(JSON.stringify(v)); return null; }); return out[0]; };
  ck(dec(s) === dec(s2), 'D 之后价格/订单怎么改，D 当天的决策输入逐字相同');
  let threw = false; try { B.truncate(s, '2026-13-45'); } catch (e) { threw = true; } ck(threw, '非法日期报错，不当作无限大');
  const tr = B.truncate({ prices: [{ specKey: SK, fenPerTon: 1 }], orders: [{ date: 'bad', qtyMilli: 1 }], feedback: [{ kind: 'x' }] }, day(5));
  ck(tr.prices.length === 0 && tr.orders.length === 0 && tr.feedback.length === 0, '缺日期/坏日期的行不进视图');
});

T('F05b', '未知利润不算成功；亏损、未成交、不采购都保留在汇总里', async ck => {
  // 序号：0..5 赚；6 亏；7 无后续销售（未成交）；8 售价缺失（未知）
  const s = sample(9, i => i < 6 ? { saleFenPerTon: 330000 } : i === 6 ? { saleFenPerTon: 250000 } : i === 7 ? null : { saleFenPerTon: null });
  const r = B.backtest(s, pts(9), buyAll, { horizonDays: 8 });   // 评估期 8 天：只看本点之后 5 天的那笔成交，不吃到下一个点的成交
  ck(r.summary.profit === 6 && r.summary.loss === 1 && r.summary.unfilled === 1 && r.summary.unknown === 1, '赚6/亏1/未成交1/未知1：' + JSON.stringify(r.summary));
  ck(r.rows[8].outcome === 'unknown' && r.rows[8].profitFen === null, '售价缺失＝未知，利润为 null 而非 0');
  ck(r.successRate === 6 / 7, '成功率分母只含有明确盈亏的点（未知、未成交不进分子也不进分母）：' + r.successRate);
  ck(r.rows[7].outcome === 'unfilled' && r.rows[7].profitFen < 0, '未成交计持货成本，利润为负');
  ck(r.summary.points === 9, '全部评估点都在汇总里');
  const allUnknown = B.backtest(sample(9, () => ({ saleFenPerTon: null })), pts(9), buyAll);
  ck(allUnknown.status === 'INSUFFICIENT_DATA' && allUnknown.successRate === null && allUnknown.summary.profit === 0, '全是未知 → 数据不足，没有成功率');
  const few = B.backtest(sample(3, () => ({ saleFenPerTon: 330000 })), pts(3), buyAll);
  ck(few.status === 'INSUFFICIENT_DATA' && few.successRate === null, '明确盈亏点少于下限 → 数据不足，哪怕全赚');
  const nobuy = B.backtest(s, pts(9), () => null);
  ck(nobuy.summary.noBuy === 9 && nobuy.status === 'INSUFFICIENT_DATA', '一直不采购也保留为「不采购」点');
});

T('F05c', '持货成本、资金上限、退货、基线；非法决策不入账', async ck => {
  const s = sample(6, () => ({ saleFenPerTon: 330000 }));
  const a = B.backtest(s, [day(0)], buyAll, { holdRatePerYear: 0 }), b = B.backtest(s, [day(0)], buyAll, { holdRatePerYear: 0.5 });
  ck(a.rows[0].profitFen === 300000 && b.rows[0].profitFen < a.rows[0].profitFen, '利润 =10吨×300元 − 持货成本；利率越高越少：' + a.rows[0].profitFen + '/' + b.rows[0].profitFen);
  const cap = B.backtest(s, [day(0)], buyAll, { fundCapFen: 1500000 });
  ck(cap.rows[0].buy.qtyMilli === 5000 && cap.rows[0].cappedByFund, '资金上限 15000 元只能买 5 吨（评估框架强制，不信 policy）');
  const blocked = B.backtest(s, [day(0)], buyAll, { fundCapFen: 10 });
  ck(blocked.rows[0].outcome === 'fund_blocked', '资金不够买 1 件 → 资金卡住');
  const bad = B.backtest(s, [day(0)], () => ({ specKey: SK, qtyMilli: 1.5, priceFenPerTon: 300000 }));
  ck(bad.rows[0].outcome === 'invalid_decision', '非整数量 → 无效决策不入账');
  const ret = sample(1, () => ({ saleFenPerTon: 330000, returnMilli: 10000 }));
  const rr = B.backtest(ret, [day(0)], buyAll, { holdRatePerYear: 0 });
  ck(rr.rows[0].outcome === 'unfilled' || rr.rows[0].profitFen <= 0, '全部退回：不算赚钱：' + JSON.stringify(rr.rows[0]));
  const base = B.backtest(s, pts(6), B.baselinePolicy(SK), { holdRatePerYear: 0 });
  ck(base.summary.points === 6 && base.rows.every(r => r.outcome === 'profit'), '基线按当天订单量、最新报价采购，同一套打分');
  const horizon = B.backtest({ prices: [], orders: [{ kind: 'sale', date: day(50), specKey: SK, qtyMilli: 10000, saleFenPerTon: 999999 }] }, [day(0)], buyAll);
  ck(horizon.rows[0].outcome === 'unfilled', '超出评估期的销售不计入');
});
module.exports = { cases: cases };
