// 2026-11-08 问774a（问769／774／775）盈利／保本两案逐批挑批：纯函数，不读库、不写库、不动先进先出账本（财务账、看板毛利、库存货值照旧 FIFO，本文件只给决策账展示用）。
// 输入的层清单由调用方取（fifo.js 的 fifoRemainLayers：扣掉排在前面的锁定计划／未来单后的剩余层）；一律整数：价格分/吨、吨数毫吨、日息分/吨/天。
// 口径（接口约定 docs/设计/问774-接口约定-20261108.md §3）：
//   每层 days＝出库日－入库日；保本线 be＝进价＋运费＋日息×days；余量 margin＝售价－be。
//   暂估层、无价层不参与挑选，计入 excludedMilli，结论算「待核」，不拿暂估价冒充。
//   盈利方案：先在 margin≥0 的层按（be 升序＝余量降序、入库日升序、编号升序）取，不够再按 margin 降序补 margin<0 的层。不按进价排：压库久的批利息高。
//   保本方案：先在 margin≥0 的层按（be 降序、入库日升序、编号升序）取（余量最小的先出），不够同样补。
//   同一批先取满再下一批，不拆分摊；每批成本 take===leftMilli ? leftFen : round(leftFen*take/leftMilli)。
//   整规格净盈亏（毛利－运费－压库利息）：>0 盈利；0（±0.005 元内，整数分即 0）保本；<0 亏损。两案取批相同 same:true。
'use strict';

const NEAR_DAYS = 7;   // 四档提醒「快到保本」天数阈值默认值；真值走 aiconfig/CONFIG.remind.g30_nearDays，调用方传入

const isI = n => typeof n === 'number' && Number.isSafeInteger(n);
const ymdOf = s => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
function dayOf(s) {
  const y = ymdOf(s);
  if (!y) return null;
  const t = Date.UTC(+y.slice(0, 4), +y.slice(5, 7) - 1, +y.slice(8, 10));
  return Number.isFinite(t) ? Math.round(t / 86400000) : null;
}

// 余量所处的档：profit 盈利（距保本天数 > nearDays）、near 快到保本（≤ nearDays）、at 已到保本（0≤余量<日息）、below 低于保本
function tierOf(marginFen, rateFen, nearDays) {
  const nd = isI(nearDays) && nearDays >= 0 ? nearDays : NEAR_DAYS;
  if (!isI(marginFen)) return null;
  if (marginFen < 0) return 'below';
  if (!(rateFen > 0)) return marginFen > 0 ? 'profit' : 'at';
  if (marginFen < rateFen) return 'at';
  return marginFen <= nd * rateFen ? 'near' : 'profit';
}
const TONE_OF_TIER = { profit: 'profit', near: 'near', at: 'near', below: 'loss' };

const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function costOf(L, take) { return take === L.leftMilli ? L.leftFen : Math.round(L.leftFen * take / L.leftMilli); }

function planTone(netFen) { return netFen > 0 ? 'profit' : netFen === 0 ? 'even' : 'loss'; }

function sumPlan(allocs, short) {
  const o = { allocs: allocs, grossFen: 0, interestFen: 0, freightFen: 0, netFen: 0 };
  allocs.forEach(a => { o.grossFen += a.grossFen; o.interestFen += a.interestFen; o.freightFen += a.freightFen; o.netFen += a.netFen; });
  o.tone = planTone(o.netFen);
  o.shortMilli = short;
  return o;
}

// 按给定排序先取满再下一批；first 先在 margin≥0 层取，再 margin<0 层按 margin 降序补
function pickBy(cands, qty, price, freight, rate, cmpFirst, plain) {
  // plain：先进先出对照案——不分正负余量，按给定顺序（入库顺序）逐批取，只给决策对照，不改财务账
  const pos = plain ? cands.slice().sort(cmpFirst) : cands.filter(c => c.margin >= 0).sort(cmpFirst);
  const neg = plain ? [] : cands.filter(c => c.margin < 0).sort((a, b) => b.margin - a.margin || cmpStr(a.L.date, b.L.date) || cmpStr(a.L.code, b.L.code));
  let need = qty;
  const allocs = [];
  pos.concat(neg).forEach(c => {
    if (need <= 0) return;
    const L = c.L, take = Math.min(need, L.leftMilli);
    if (take <= 0) return;
    need -= take;
    const cost = costOf(L, take), sale = Math.round(price * take / 1000);
    const gross = sale - cost, fr = Math.round(freight * take / 1000), it = Math.round(rate * c.days * take / 1000);
    allocs.push({ lot: L.id, code: L.code, inDate: L.date, unitFen: c.unit, milli: take, days: c.days,
      interestPerTonFen: rate * c.days, breakevenFen: c.be, marginFen: c.margin,
      grossFen: gross, freightFen: fr, interestFen: it, netFen: gross - fr - it,
      tone: TONE_OF_TIER[tierOf(c.margin, rate)], tier: tierOf(c.margin, rate),
      grossFormula: { milli: take, priceFen: price, unitFen: c.unit }, interestFormula: { milli: take, days: c.days, rateFen: rate } });
  });
  return { allocs: allocs, short: need };
}

function pickPlans(inp) {
  const o = inp || {};
  const price = o.price, qty = o.qty, freight = isI(o.freight) && o.freight >= 0 ? o.freight : 0, rate = o.rate, outDate = o.outDate;
  const empty = verdict => ({ profit: sumPlan([], 0), breakeven: sumPlan([], 0), fifo: sumPlan([], 0), same: false, excluded: [], excludedMilli: 0, shortMilli: isI(qty) && qty > 0 ? qty : 0, verdict: verdict });
  if (!isI(price) || price <= 0 || !isI(qty) || qty <= 0 || !isI(rate) || rate < 0 || dayOf(outDate) === null || !Array.isArray(o.layers)) return empty('unavailable');
  const outNo = dayOf(outDate);
  const excluded = [];
  let excludedMilli = 0;
  const cands = [];
  o.layers.forEach(L => {
    if (!L || !isI(L.leftMilli) || L.leftMilli <= 0) return;
    const inNo = dayOf(L.date);
    if (L.est === true || L.priced === false || !isI(L.leftFen) || inNo === null) { excluded.push(String(L.id)); excludedMilli += L.leftMilli; return; }
    const days = Math.max(0, outNo - inNo), unit = Math.round(L.leftFen * 1000 / L.leftMilli), be = unit + freight + rate * days;
    cands.push({ idx: cands.length, L: Object.assign({}, L, { date: String(L.date), code: String(L.code || '') }), days: days, unit: unit, be: be, margin: price - be });
  });
  const key2 = (a, b) => cmpStr(a.L.date, b.L.date) || cmpStr(a.L.code, b.L.code) || cmpStr(String(a.L.id), String(b.L.id));
  const pp = pickBy(cands, qty, price, freight, rate, (a, b) => a.be - b.be || key2(a, b));
  const bp = pickBy(cands, qty, price, freight, rate, (a, b) => b.be - a.be || key2(a, b));
  const profit = sumPlan(pp.allocs, pp.short), breakeven = sumPlan(bp.allocs, bp.short);
  const fp = pickBy(cands, qty, price, freight, rate, (a, b) => a.idx - b.idx, true), fifo = sumPlan(fp.allocs, fp.short);
  const sig = p => p.allocs.map(a => a.lot + ':' + a.milli).join('|');
  const same = sig(profit) === sig(breakeven);
  let verdict;
  if (!cands.length && !excludedMilli) verdict = 'unavailable';
  else if (pp.short > 0 || excludedMilli > 0) verdict = 'pending';
  else if (profit.netFen < 0 && breakeven.netFen < 0) verdict = 'bothLoss';
  else verdict = 'ok';
  return { profit: profit, breakeven: breakeven, fifo: fifo, same: same, excluded: excluded, excludedMilli: excludedMilli, shortMilli: pp.short, verdict: verdict };
}

// 展示串：元 2 位千分位（带符号）、吨 3 位。服务端算好下发，前端只排版
function fenText(n) {
  if (!isI(n)) return '';
  const neg = n < 0, a = Math.abs(n), y = Math.floor(a / 100), f = String(a % 100).padStart(2, '0');
  return (neg ? '-' : '') + String(y).replace(/\B(?=(\d{3})+$)/g, ',') + '.' + f;
}
function milliText(n) {
  if (!isI(n)) return '';
  const neg = n < 0, a = Math.abs(n);
  return (neg ? '-' : '') + Math.floor(a / 1000) + '.' + String(a % 1000).padStart(3, '0');
}
function allocView(a) {
  return Object.assign({}, a, { unitText: fenText(a.unitFen), milliText: milliText(a.milli), breakevenText: fenText(a.breakevenFen), marginText: fenText(a.marginFen),
    grossText: fenText(a.grossFen), freightText: fenText(a.freightFen), interestText: fenText(a.interestFen), netText: fenText(a.netFen) });
}
function planView(p) {
  return Object.assign({}, p, { allocs: (p.allocs || []).map(allocView), grossText: fenText(p.grossFen), interestText: fenText(p.interestFen),
    freightText: fenText(p.freightFen), netText: fenText(p.netFen) });
}

module.exports = { pickPlans: pickPlans, tierOf: tierOf, dayOf: dayOf, NEAR_DAYS: NEAR_DAYS, fenText: fenText, milliText: milliText, allocView: allocView, planView: planView };
