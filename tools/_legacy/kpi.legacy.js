// ===== 旧口径快照（只读存档，勿手改）=====
// 来源：git show cb0b62b651d782e9e0ef36a8fcef39b7675abf4e:cloudfunctions/api/kpi.js
//   cb0b62b 是 V1-2·C1（07c5637，10-03 盈亏消费者改走先进先出）的父提交，也就是 FIFO 改造之前的最后一版。
// 与原文唯一差别：下一行 require 的相对路径（原文 './price.js'，这里指到仓库里的 price.js）。
//   price.js 在 cb0b62b 与现在逐字相同（git diff cb0b62b HEAD -- cloudfunctions/api/price.js 为空），所以不另存一份。
// 旧口径 = 加权均价 × 出库吨（avgAsOf / periodKpi / balAsOf）。新口径 = cloudfunctions/api/fifo.js 先进先出（fifoBuild / fifoSum / fifoLeft）。
// 经营指标一份算法：毛利（利润）、周转次数、周转天数。
// 马超 2026-09-13：「看板首页换利润以及周转次数或者天数」「次数天数都要」。
// **口径跟经营报告逐字同源**（原来只有 report 页有，首页要显示就必须共用一份，
// 否则同一个词在两页出两个数——这是本项目反复踩过的坑）：
//   · 加权均价：只按入库行、按区间末日截断（历史月不被后来的进货倒改）；分母只算真取到价的吨
//   · 出库成本 = 吨 × 截至区间末的全历史加权均价（与 stockRemain 在库货值同口径）
//   · 直发成本走 lineCost（它是从厂里直接提的货，不进库）
//   · 毛利 = 销售额(出库+直发) − 成本(出库成本+直发成本)
//   · 结存不含直发（直发不进承岳库）
//   · 周转次数 = 期间出货吨 ÷ 平均库存；周转天数 = 期间天数 ÷ 周转次数
//     （两个数同一个基准：平均库存 =（期初结存＋期末结存）÷2。基准不同就会「同一个词两个数」）
const { lineCost, normSpec, r2 } = require('../../cloudfunctions/api/price.js');   // 2026-09-24 定价技术修正 2（Y03）：金额舍入用正本 r2（先消浮点尾巴再进位）

function n3(x) { return Math.round(Number(x || 0) * 1000) / 1000; }

// 截至 upto 的加权均价（按规格）
function avgAsOf(orders, prices, upto) {
  const accW = {}, accC = {};
  (orders || []).forEach(function (o) {
    if (!o || o.voided) return;
    if (o.mode !== 'in') return;
    const dt = String(o.date || '');
    if (!dt || dt > upto) return;
    (o.items || []).forEach(function (it) {
      const lc = lineCost(it, o.date, prices);
      if (!lc.priced) return;                       // 取不到价的吨不进分母，免得把均价稀释
      const k = normSpec(it.spec);
      accW[k] = (accW[k] || 0) + Number(it.weight || 0);
      accC[k] = (accC[k] || 0) + lc.amount;
    });
  });
  const a = {};
  Object.keys(accW).forEach(function (k) { if (accW[k] > 0) a[k] = accC[k] / accW[k]; });
  return a;
}

// 截至 upto 的逐规格结存（含负；直发不进库，不算）
function balAsOf(orders, upto) {
  const m = {};
  (orders || []).forEach(function (o) {
    if (!o || o.voided) return;
    if (o.mode === 'direct') return;
    const dt = String(o.date || '');
    if (!dt || dt > upto) return;
    (o.items || []).forEach(function (it) {
      const k = normSpec(it.spec);
      const w = Number(it.weight || 0);
      m[k] = (m[k] || 0) + (o.mode === 'in' ? w : -w);
    });
  });
  return m;
}

function sumMap(m) { return Object.keys(m).reduce(function (s, k) { return s + m[k]; }, 0); }

// 前一天（'2026-09-01' → '2026-08-31'）
function prevDay(ymd) {
  const t = Date.parse(String(ymd).slice(0, 10) + 'T00:00:00+08:00');
  if (!t) return ymd;
  const d = new Date(t - 86400000 + 8 * 3600000);
  return d.toISOString().slice(0, 10);
}
function daysBetweenInc(a, b) {
  const t1 = Date.parse(String(a).slice(0, 10) + 'T00:00:00+08:00');
  const t2 = Date.parse(String(b).slice(0, 10) + 'T00:00:00+08:00');
  if (!t1 || !t2 || t2 < t1) return 1;
  return Math.round((t2 - t1) / 86400000) + 1;
}

// 区间经营指标。a、b 是 'YYYY-MM-DD'（含两端）
function periodKpi(orders, prices, a, b) {
  const live = (orders || []).filter(function (o) { return o && !o.voided; });
  const avg = avgAsOf(live, prices, b);
  let outW = 0, outSale = 0, outCost = 0, dW = 0, dSale = 0, dCost = 0, noAvgW = 0;
  live.forEach(function (o) {
    const dt = String(o.date || '');
    if (!dt || dt < a || dt > b) return;
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      const k = normSpec(it.spec);
      // 2026-09-23 待办 1.7：分公司领导拿到的别单位出库/直发单打了 _other（服务端只留实物字段）——
      // 吨照算（周转看全公司），钱跳过（利润只算本单位）。公司领导、其他岗位没有 _other，一行都不变。
      if (o._other) { if (o.mode === 'out') outW += w; return; }
      if (o.mode === 'out') {
        outW += w;
        outSale += Number(it.saleAmount || 0);
        if (!(avg[k] > 0)) noAvgW += w;             // 这一档规格没有可计价入库行：毛利会虚高，要说破
        outCost += w * (avg[k] || 0);
      } else if (o.mode === 'direct') {
        dW += w; dSale += Number(it.saleAmount || 0); dCost += lineCost(it, o.date, prices).amount;
      }
    });
  });
  const sale = outSale + dSale, cost = outCost + dCost;
  const beginW = sumMap(balAsOf(live, prevDay(a)));
  const endW = sumMap(balAsOf(live, b));
  const avgStock = (beginW + endW) / 2;
  const days = daysBetweenInc(a, b);
  // 平均库存 ≤0（期初期末都空/卖超）时，次数与天数都不成立，给 null 让页面显「—」，绝不硬写 0
  const turns = avgStock > 0.0005 ? (outW / avgStock) : null;
  const turnDays = (turns !== null && turns > 0.0000001) ? (days / turns) : null;
  const c2 = r2;   // 2026-09-24 定价技术修正 2（Y03）：原来直接乘百取整，正好半分会差 1 分
  return {
    sale: c2(sale),
    cost: c2(cost),
    gross: c2(sale - cost),
    rate: sale > 0.0005 ? (sale - cost) / sale * 100 : null,
    // 分项（马超 2026-09-16「利润/成本都弄明白」）：出库、直发各自的销售额与成本，供明细下钻。
    outSale: c2(outSale), outCost: c2(outCost),
    directSale: c2(dSale), directCost: c2(dCost),
    outW: n3(outW), directW: n3(dW),
    beginW: n3(beginW), endW: n3(endW), avgStock: n3(avgStock),
    days: days,
    turns: turns === null ? null : Math.round(turns * 100) / 100,
    turnDays: turnDays === null ? null : Math.round(turnDays * 10) / 10,
    noAvgW: n3(noAvgW)
  };
}

// 本月（按北京时间的今天所在月，到今天为止）
function monthKpi(orders, prices, today) {
  const d = String(today || '').slice(0, 10);
  const a = d.slice(0, 7) + '-01';
  return periodKpi(orders, prices, a, d);
}

module.exports = { avgAsOf: avgAsOf, balAsOf: balAsOf, periodKpi: periodKpi, monthKpi: monthKpi };
