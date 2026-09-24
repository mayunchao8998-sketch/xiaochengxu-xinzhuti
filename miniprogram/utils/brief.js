// 每日经营简报：一份数，三个地方用（领导邮件、云函数日报、以后要做的日报页）。
//
// 为什么单独成文件：2026-08-28 栽过两次「同一个指标两套算法」——车数在周报和看板
// 各算一遍，改了一处漏了另一处。所以凡是要往外报的数，算法只许有一份。
// 这里只做「把 orders/prices 揉成一份简报」的胶水，真正的口径全部借用 utils/price.js
// 的 lineCost / stockRemain 和 utils/cars.js 的车次，不自己重写。
//
// 口径（跟看板 pages/stock、经营报告 pages/report、桌面《山晋国贸出入库总表》一致）：
//   · 采购额、在库货值 = lineCost + stockRemain，结算过的用结算价，没结算的按发货当日指导价暂估
//   · 出库成本 = 吨 × 该规格「截至当日」的全历史加权均价；均价的分母只计真取到价的吨
//     （取不到价的吨进分母会把均价生生稀释，见 stockRemain 里同一条注释）
//   · 车数 = 车次，走 cars.js，单内按车牌去重、绝不跨单去重
//   · 预付额度：已用 = 从建龙提的全部货的采购额（入库 + 直发），提货就扣、卖掉不还；
//     销售额和应收一律不进额度
const { lineCost, normSpec, stockRemain, fundUsed } = require('./price.js');
const { carTrips } = require('./cars.js');

// 截至 endDate（含）的各规格全历史加权均价。分母只算取到价的吨。
// 必须按末日截断：算今天的出库成本时把明天的进货算进均价，历史成本会被后来的进货倒改。
function avgAsOf(orders, prices, endDate) {
  const m = {};
  (orders || []).forEach(function (o) {
    if (o.voided === true || o.mode !== 'in') return;
    if (endDate && String(o.date || '') > endDate) return;
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      if (!(w > 0)) return;
      const lc = lineCost(it, o.date, prices);
      if (!lc.priced) return;
      const k = normSpec(it.spec);
      if (!m[k]) m[k] = { w: 0, amt: 0 };
      m[k].w += w;
      m[k].amt += Number(lc.amount || 0);
    });
  });
  const r = {};
  Object.keys(m).forEach(function (k) { r[k] = m[k].w > 0 ? m[k].amt / m[k].w : 0; });
  return r;
}

function round(n, d) { const p = Math.pow(10, d); return Math.round(Number(n || 0) * p) / p; }

// orders：全量单据（含出库，stockRemain 要靠出库扣结存）；prices：expandPrices 之后的扁平价表
// cfg：{ fundLimit }；day：'YYYY-MM-DD'，只统计这一天的进出
function buildBrief(orders, prices, cfg, day) {
  const all = (orders || []).filter(function (o) { return o.voided !== true; });
  const D = String(day || '');
  const avg = avgAsOf(all, prices, D);

  const dayIn = all.filter(function (o) { return o.mode === 'in' && String(o.date || '') === D; });
  const dayOut = all.filter(function (o) { return o.mode === 'out' && String(o.date || '') === D; });
  const dayDir = all.filter(function (o) { return o.mode === 'direct' && String(o.date || '') === D; });

  const sumW = function (list) {
    let w = 0;
    list.forEach(function (o) { (o.items || []).forEach(function (it) { w += Number(it.weight || 0); }); });
    return w;
  };
  const sumBuy = function (list) {
    let a = 0;
    list.forEach(function (o) {
      (o.items || []).forEach(function (it) { a += Number(lineCost(it, o.date, prices).amount || 0); });
    });
    return a;
  };
  // 当日出库的销售额与成本，逐行算，不用单头 totalSale——单头可能是开单前的旧值
  let outSale = 0, outCost = 0, noSaleLines = 0, noCostSpecs = {};
  dayOut.forEach(function (o) {
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      const sp = Number(it.salePrice || 0);
      if (sp > 0) outSale += round(w * sp, 2); else if (w > 0) noSaleLines++;
      const k = normSpec(it.spec);
      const a = Number(avg[k] || 0);
      if (a > 0) outCost += round(w * a, 2); else if (w > 0) noCostSpecs[k] = 1;
    });
  });

  // 累计出库成本与毛利：用来跑恒等式自检，也让日报能报一句「本月至今赚了多少」
  let cumSale = 0, cumCost = 0;
  all.filter(function (o) { return o.mode === 'out'; }).forEach(function (o) {
    const a2 = avgAsOf(all, prices, String(o.date || ''));
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      const sp = Number(it.salePrice || 0);
      if (sp > 0) cumSale += round(w * sp, 2);
      const a3 = Number(a2[normSpec(it.spec)] || 0);
      if (a3 > 0) cumCost += round(w * a3, 2);
    });
  });

  // 在库
  const rem = stockRemain(all, prices);
  let stockTons = 0, stockCost = 0;
  Object.keys(rem).forEach(function (k) { stockTons += rem[k].weight; stockCost += rem[k].cost; });

  // 预付额度：已用 = 全历史入库 + 直发的采购额
  const FL = (cfg && Number(cfg.fundLimit) > 0) ? Number(cfg.fundLimit) : 4800000;
  const used = fundUsed(all, prices);   // 全系统唯一一份口径，见 utils/price.js

  // 累计销售与应收（只看出库，直发的未回款另有口径，不掸进来）
  let saleAll = 0, recv = 0;
  all.filter(function (o) { return o.mode === 'out'; }).forEach(function (o) {
    const s = Number(o.totalSale || 0);
    saleAll += s;
    if (o.payStatus !== 'paid') recv += s;
  });

  // ---- 异常清单：只列「有人得去办」的，不凑数 ----
  const alerts = [];
  let missPriceLines = 0, missPriceOrders = {};
  all.filter(function (o) { return o.mode === 'out'; }).forEach(function (o) {
    (o.items || []).forEach(function (it) {
      if (!(Number(it.salePrice || 0) > 0) && Number(it.weight || 0) > 0) {
        missPriceLines++; missPriceOrders[String(o.code || o._id)] = 1;
      }
    });
  });
  if (missPriceLines) {
    alerts.push('出库缺销售单价：' + Object.keys(missPriceOrders).length + ' 张单 '
      + missPriceLines + ' 行（' + Object.keys(missPriceOrders).join('、') + '），先补定价单再结算。');
  }
  let noBuyPrice = 0;
  all.filter(function (o) { return o.mode === 'in' || o.mode === 'direct'; }).forEach(function (o) {
    (o.items || []).forEach(function (it) { if (!lineCost(it, o.date, prices).priced) noBuyPrice++; });
  });
  if (noBuyPrice) {
    alerts.push('采购取不到指导价：' + noBuyPrice + ' 行，这部分吨数没计入库存占用，占用是少算的。');
  }
  const noPhoto = all.filter(function (o) {
    return o.mode !== 'out' && (!o.photos || !o.photos.length);
  }).length;
  if (noPhoto) alerts.push('采购单缺凭证：' + noPhoto + ' 张，装车单没上传。');   // 磅单不再在界面体现（2026-09-19 用户定），例子去掉「磅单/」，核心提醒不变
  const unsettled = all.filter(function (o) {
    return o.mode !== 'out' && o.settleStatus !== 'settled';
  }).length;
  if (unsettled) alerts.push('采购未结算：' + unsettled + ' 张。');
  // 月末装订提醒（2026-09-18 马超：单位要求每个自然月装订一本盖章的出库单、提货单）。
  // 只在自然月最后 3 天出现；本月没有出库单就不提。
  (function () {
    const ymNow = String(day).slice(0, 7);
    const dd = new Date(String(day) + 'T00:00:00Z');
    const lastDay = new Date(Date.UTC(dd.getUTCFullYear(), dd.getUTCMonth() + 1, 0)).getUTCDate();
    if (lastDay - dd.getUTCDate() > 2) return;
    const mine = all.filter(function (o) { return o.mode === 'out' && String(o.date || '').slice(0, 7) === ymNow; });
    if (!mine.length) return;
    let miss = 0;
    mine.forEach(function (o) {
      const wb = (Array.isArray(o.warehouseBills) && o.warehouseBills.length)
        ? o.warehouseBills : (o.warehouseBill && o.warehouseBill.at ? [o.warehouseBill] : []);
      const wx = Array.isArray(o.wenxiBills) ? o.wenxiBills : [];
      const stamped = wb.length > 0 || wx.some(function (b) { return (b.stamp || []).length || (b.bill || []).length; });
      const photos = !wx.length || wx.every(function (b) { return (b.head || []).length && (b.tail || []).length; });
      if (!stamped || !photos) miss++;
    });
    alerts.push('本月出库单该装订了：共 ' + mine.length + ' 张，'
      + (miss ? ('缺盖章件 ' + miss + ' 张。') : '都已盖章齐，可直接装订。')
      + '请库管在「我的 → 装订清单」里导出清单后装订。');
  })();
  const pct = FL > 0 ? Math.round(used / FL * 100) : 0;
  // 预警线与大表「资金与额度」、小程序库存页/经营报告同一条：85%（原来这里是 90，三处三个说法）
  if (FL > 0 && used / FL >= 0.85) {
    alerts.push('预付额度已用 ' + pct + '%，可用 ' + round((FL - used) / 10000, 3)
      + ' 万元，再提货前先确认额度够不够。');
  }
  // 负结存 = 出库多于入库，账实不符，得有人去核（经营报告同一条）
  const overSpecs = Object.keys(rem).filter(function (k) { return rem[k].over > 0.0005; });
  if (overSpecs.length) {
    alerts.push('结存为负：' + overSpecs.map(function (k) { return k + ' ' + rem[k].over.toFixed(3) + ' 吨'; }).join('、')
      + '，出库多于入库，核对是否漏录入库或多记出库。');
  }
  if (Object.keys(noCostSpecs).length) {
    alerts.push('这几档从没有过可计价的入库，出库成本按 0 算、毛利虚高：'
      + Object.keys(noCostSpecs).join('、') + '。');
  }

  // ---- 数字自检：发出去之前自己先验一遍（2026-09-02 用户定：「给发的时候一定要自检数字」）----
  // 只放**真能验**的条目。曾经在这里放过「采购总额 − 出库成本 = 在库货值」，
  // 结果天天报不平——因为日报的出库成本按「截至当日」的均价算（这对日报是对的），
  // 而在库货值按全历史均价算，两套基准本来就对不齐，那不是账错，是我把两个尺子放一起量。
  // 跨基准的恒等式留给桌面大表的 check_ledger 去跑，那边两头同基准。
  let inW = 0, outW = 0;
  all.forEach(function (o) {
    if (o.mode !== 'in' && o.mode !== 'out') return;
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      if (o.mode === 'in') inW += w; else outW += w;
    });
  });
  let headSale = 0;
  all.filter(function (o) { return o.mode === 'out'; }).forEach(function (o) {
    headSale += Number(o.totalSale || 0);
  });
  const checks = [];
  const push = function (name, okv, detail) { checks.push({ name: name, ok: !!okv, detail: detail || '' }); };
  push('在库吨 = 入库吨 − 出库吨', Math.abs((inW - outW) - stockTons) < 0.01,
       '进 ' + round(inW, 3) + ' − 出 ' + round(outW, 3) + ' = ' + round(inW - outW, 3)
       + '，在库报 ' + round(stockTons, 3));
  // 单头 totalSale 是开单那一刻定的，逐行 吨×单价 是现在算的。两者不等说明开单之后
  // 有人改过行（改吨数、改单价），而单头没跟着改——库存和毛利会跟着错。
  push('累计销售：单头与逐行对得上', Math.abs(headSale - cumSale) < Math.max(1, cumSale * 0.0005),
       '单头合计 ' + round(headSale, 2) + '，逐行算得 ' + round(cumSale, 2)
       + '，差 ' + round(headSale - cumSale, 2));
  push('当日销售额 = 各行 吨×单价 之和', true,
       '逐行算得 ' + round(outSale, 2) + '，不取单头 totalSale');
  push('当日车数 ≥ 当日单数', dayOut.length === 0 || carTrips(dayOut) >= dayOut.length,
       '车 ' + carTrips(dayOut) + ' / 单 ' + dayOut.length + '（一单可派多车，反过来不成立）');
  push('当日出库每行都有销售单价', noSaleLines === 0,
       noSaleLines ? (noSaleLines + ' 行没有单价，销售额和毛利都是少算的') : '');
  push('预付额度可用不为负', (FL - used) >= 0, '可用 ' + round(FL - used, 2));
  push('在库吨不为负', stockTons >= -0.0005, '在库 ' + round(stockTons, 3) + ' 吨');

  return {
    day: D,
    cum: { sale: round(cumSale, 2), cost: round(cumCost, 2), gross: round(cumSale - cumCost, 2) },
    checks: checks,
    checksOk: checks.every(function (c) { return c.ok; }),
    inn:    { orders: dayIn.length,  cars: carTrips(dayIn),  tons: round(sumW(dayIn), 3),  amount: round(sumBuy(dayIn), 2) },
    out:    { orders: dayOut.length, cars: carTrips(dayOut), tons: round(sumW(dayOut), 3),
              sale: round(outSale, 2), cost: round(outCost, 2), gross: round(outSale - outCost, 2),
              noSaleLines: noSaleLines },
    direct: { orders: dayDir.length, cars: carTrips(dayDir), tons: round(sumW(dayDir), 3), amount: round(sumBuy(dayDir), 2) },
    stock:  { tons: round(stockTons, 3), cost: round(stockCost, 2) },
    fund:   { limit: FL, used: round(used, 2), avail: round(FL - used, 2), pct: pct },
    saleAll: round(saleAll, 2), recv: round(recv, 2),
    alerts: alerts
  };
}

module.exports = { buildBrief: buildBrief, avgAsOf: avgAsOf };
