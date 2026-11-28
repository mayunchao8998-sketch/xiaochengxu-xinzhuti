// 每日经营简报：一份数，三个地方用（领导邮件、云函数日报、以后要做的日报页）。
//
// 为什么单独成文件：2026-08-28 栽过两次「同一个指标两套算法」——车数在周报和看板
// 各算一遍，改了一处漏了另一处。所以凡是要往外报的数，算法只许有一份。
// 这里只做「把 orders/prices 揉成一份简报」的胶水，真正的口径全部借用 utils/price.js
// 的 lineCost / stockRemain 和 utils/cars.js 的车次，不自己重写。
//
// 口径（跟看板 pages/stock、经营报告 pages/report、桌面《山晋国贸出入库总表》一致）：
//   · 采购额、在库货值 = lineCost + stockRemain，结算过的用结算价，没结算的按发货当日指导价暂估
//   · 出库成本 = 先进先出（2026-10-03 V1-2，shared/fifo.js 一份引擎）：每笔出库只分到此前已入库的层；
//     同日待定、此前无货、缺价、无售价的部分吨和收入同组移出列待核，不进成本、不进毛利（原「吨 × 截至当日均价」停用）
//   · 车数 = 车次，走 cars.js，单内按车牌去重、绝不跨单去重
//   · 预付额度：已用 = 从建龙提的全部货的采购额（入库 + 直发），提货就扣、卖掉不还；
//     销售额和应收一律不进额度
const { lineCost, stockRemain, fundUsed, r2 } = require('./price.js');
const KPI = require('./kpi.js');   // 2026-09-24 定价技术修正 23：均价同源
const FF = require('./fifo.js');   // 2026-10-03 V1-2：出库成本、毛利按先进先出
const { carTrips } = require('./cars.js');

// 截至 endDate（含）的各规格全历史加权均价。分母只算取到价的吨。（2026-10-03 V1-2 起简报本身不再用它算出库成本，留着给 AI 等老调用方）
// 2026-09-24 定价技术修正 22、23（Y20 / Y32）：改引 kpi.js 镜像那一份（看板、经营报告、AI 同一个函数）；负吨订正笔不再滤掉
function avgAsOf(orders, prices, endDate) { return KPI.avgAsOf(orders, prices, endDate || '9999-12-31'); }

// 2026-09-24 定价技术修正 21（Y03）：金额（两位）走镜像 r2；吨（三位）照旧
function sh(n, d) { return isFinite(n) ? round(n, d) : '认不出'; }   // 问894：检查明细里认不出的数点名，不经 r2 变成「0」
// 问1305-44：程序句出数统一格式——元 2 位＋千分位，吨、万元 3 位（CLAUDE.md 界面规矩）；一律返回字符串，末尾的 0 不被吞（0.1 万元→0.100 万元）
const _grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtYuan = n => { const v = Number(n); if (!isFinite(v)) return String(n); const p = (Math.round(Math.abs(v) * 100) / 100).toFixed(2).split('.'); return (v < 0 && Number(p.join('.')) !== 0 ? '-' : '') + _grp(p[0]) + '.' + p[1]; };
const fmtTon = n => { const v = Number(n); return isFinite(v) ? (Math.round(v * 1000) / 1000).toFixed(3) : String(n); };
const fmtWan = n => fmtTon(Number(n) / 10000);
function round(n, d) { if (d === 2) return r2(n); const p = Math.pow(10, d); return Math.round(Number(n || 0) * p) / p; }

// orders：全量单据（含出库，stockRemain 要靠出库扣结存）；prices：expandPrices 之后的扁平价表
// cfg：{ fundLimit }；day：'YYYY-MM-DD'，只统计这一天的进出
function buildBrief(orders, prices, cfg, day) {
  // 2026-10-15 审核裁定：日报是公司自营口径，寄存货（stockOwner 非空）的入库、销售不进（寄存货不是公司自营货、没有公司采购成本）
  const MAIL_BOOK = String((cfg && cfg.book) || '');   // 问1203／问1226-02：日报账本显式（自营＝''），由调用方经 cfg.book 传入
  orders = (orders || []).filter(function (o) { return !!o && String(o.stockOwner || '') === MAIL_BOOK; });
  const all = (orders || []).filter(function (o) { return o.voided !== true; });
  const D = String(day || '');
  const FP = KPI.fifoPeriod(orders, prices, D, MAIL_BOOK), FR = FP.R, profitOk = FP.ready !== false;   // 2026-10-11 终审 P1-X2：FIFO 不可靠（ready:false）时本日报不出销售额、成本、毛利这组钱，写待核，不填 0；
  // 2026-10-03 V1-2；2026-10-10 终审 P1-3：按 booking 归属截到简报日（同看板、周报），更正落在更正日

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
  // 当日出库的销售额，逐行算，不用单头 totalSale——单头可能是开单前的旧值
  let outSale = 0, noSaleLines = 0, badSa = 0;
  dayOut.forEach(function (o) {
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      const sa = Number(it.saleAmount || 0);   // 2026-10-10 F2 A5：销售额取行 saleAmount（同 kpi / fifo），不再按行取整吨乘单价
      if (!isFinite(sa)) { badSa++; return; }   // 问894：认不出的金额不并成 0
      if (sa !== 0) outSale += sa; else if (w > 0) noSaleLines++;
    });
  });
  // 2026-10-03 V1-2：当日、累计的出库成本和毛利取先进先出；毛利＝不含待核的收入 − 分到的层成本，待核吨列进异常
  const NOFIFO = { cogs: 0, okSale: 0, okW: 0, pendW: 0, pendSale: 0, pendSpec: {} };   // 仅占位：profitOk 为假时下面凡出钱的字段都改写 null，不会把这些 0 当数发出去
  const fd = profitOk ? KPI.fifoWin(FR, D, D) : NOFIFO, fc = profitOk ? KPI.fifoWin(FR, '0000-00-00', D) : NOFIFO;
  const outCost = fd.cogs, noCostSpecs = fd.pendSpec;
  // 2026-10-11 F4-G：累计三数含直发（同看板 periodKpi、周报）：取引擎直发行（FR 按全公司单建，fc 也不筛单位，范围一致）；
  //   pendMilli>0 的直发整行移出计毛利收入与成本、吨记待核、收入仍计入销售；更正指向已作废原单的单引擎本就不入账
  const dc = { okSale: 0, pendSale: 0, cogs: 0, pendW: 0 };
  if (profitOk) ((FR && FR.direct) || []).forEach(function (X) {
    if (X.date > D) return;
    if (X.pendMilli > 0) { dc.pendW += Math.abs(X.milli) / 1000; dc.pendSale += (X.okSaleFen + X.pendSaleFen) / 100; return; }
    dc.okSale += X.okSaleFen / 100; dc.cogs += X.okCogsFen / 100;
  });

  // 累计销售：用来跑恒等式自检（单头对逐行）
  let cumSale = 0;
  all.filter(function (o) { return o.mode === 'out'; }).forEach(function (o) {
    (o.items || []).forEach(function (it) {
      cumSale += Number(it.saleAmount || 0);   // 2026-10-10 F2 A5：同上，取行 saleAmount
    });
  });

  // 在库
  const rem = stockRemain(all, prices, D);   // 2026-10-10 未来单不算在库：只计业务日 ≤ 简报日（且 ≤ 今天北京日）的单
  let stockTons = 0, stockCost = 0;
  Object.keys(rem).forEach(function (k) { stockTons += rem[k].weight; stockCost += rem[k].cost; });

  // 预付额度：已用 = 全历史入库 + 直发的采购额
  // 2026-09-26 Codex 第九轮 76：CONFIG 读超时 / 权限错（cfg.fundDown）→ 额度暂不可用：不拿 480 万顶、不算可用、不告警；只有确实没配置才走期初 480 万
  // 2026-09-27 71（76e 挪入）：额度字段在却是坏值（不是数字）同读不到——额度暂不可用，不走期初
  const fundDown = !!(cfg && cfg.fundDown) || !!(cfg && cfg.fundLimit !== undefined && fundNum(cfg.fundLimit) === null);
  // 2026-09-26 审核 5ej ③ 76d：额度是数字（含 0、负数）就照实写，不退回 480 万；只有 CONFIG 确实没配（没这个字段）才走期初 480 万
  // 2026-09-26 审核 5en ⑤ 76e：额度数值的判定三处同一句（api getConfig、ai fundLimitOf、brief）——数字，或能转成有限数的非空字符串；别的当没配
  function fundNum(v) { if (typeof v === 'number') return isFinite(v) ? v : null; if (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))) return Number(v); return null; }
  const FL = fundDown ? 0 : (cfg && fundNum(cfg.fundLimit) !== null ? fundNum(cfg.fundLimit) : 4800000);
  const used = fundUsed(all, prices, MAIL_BOOK);   // 全系统唯一一份口径，见 utils/price.js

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
  const pct = FL > 0 ? Math.round(used / FL * 100) : (!fundDown && used > 0.005 ? 100 : 0);   // 2026-09-26 5en ③ 76e：额度 ≤0 已用 >0 记 100%、出告警
  // 预警线与大表「资金与额度」、小程序库存页/经营报告同一条：85%（原来这里是 90，三处三个说法）
  if (!fundDown && (FL > 0 ? used / FL >= 0.85 : used > 0.005)) {
    alerts.push('预付额度已用 ' + pct + '%，可用 ' + fmtWan(FL - used)
      + ' 万元，再提货前先确认额度够不够。');
  }
  // 负结存 = 出库多于入库，账实不符，得有人去核（经营报告同一条）
  const overSpecs = Object.keys(rem).filter(function (k) { return rem[k].over > 0.0005; });
  if (overSpecs.length) {
    alerts.push('结存为负：' + overSpecs.map(function (k) { return k + ' ' + rem[k].over.toFixed(3) + ' 吨'; }).join('、')
      + '，出库多于入库，核对是否漏录入库或多记出库。');
  }
  if (!profitOk) alerts.push('成本核算未就绪（先进先出来源有误），暂不出销售额、成本、毛利。');   // 2026-10-11 P1-X2
  if (Object.keys(noCostSpecs).length) {   // 问1166：旧「当日出库待核、未计入毛利」改写成真实缺项（缺进价或售价），不隐藏
    alerts.push('当日出库缺进价或售价、未计入毛利：'
      + Object.keys(noCostSpecs).map(function (k) { return k + ' ' + fmtTon(noCostSpecs[k]) + ' 吨'; }).join('、') + '。');
  }
  if (profitOk) KPI.coilLines(FR, D, D).forEach(function (t) { alerts.push('当日' + t + '。'); });   // 问820：盘螺磅差一律注明吨数和千分比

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
  // 2026-09-26 审核 5ea ⑤：第四个参数 unchecked——数据读不到、这一项没法核（不算过，也不拦信），自检里标「未核」
  const push = function (name, okv, detail, unchecked) { checks.push(Object.assign({ name: name, ok: !!okv, detail: detail || '' }, unchecked ? { unchecked: true } : {})); };
  push('在库吨 = 入库吨 − 出库吨', Math.abs((inW - outW) - stockTons) < 0.01,
       '进 ' + sh(inW, 3) + ' − 出 ' + sh(outW, 3) + ' = ' + sh(inW - outW, 3)
       + '，在库报 ' + sh(stockTons, 3));
  // 单头 totalSale 是开单那一刻定的，逐行 吨×单价 是现在算的。两者不等说明开单之后
  // 有人改过行（改吨数、改单价），而单头没跟着改——库存和毛利会跟着错。
  push('累计销售：单头与逐行对得上', Math.abs(headSale - cumSale) < Math.max(1, cumSale * 0.0005),
       '单头合计 ' + sh(headSale, 2) + '，逐行算得 ' + sh(cumSale, 2)
       + '，差 ' + sh(headSale - cumSale, 2));
  push('当日销售额 = 各行 吨×单价 之和', !badSa,
       '逐行算得 ' + (badSa ? '认不出（' + badSa + ' 行）' : round(outSale, 2)) + '，不取单头 totalSale');
  push('当日车数 ≥ 当日单数', dayOut.length === 0 || carTrips(dayOut) >= dayOut.length,
       '车 ' + carTrips(dayOut) + ' / 单 ' + dayOut.length + '（一单可派多车，反过来不成立）');
  push('当日出库每行都有销售单价', noSaleLines === 0,
       noSaleLines ? (noSaleLines + ' 行没有单价，销售额和毛利都是少算的') : '');
  push('预付额度可用不为负', fundDown || (FL - used) >= 0, fundDown ? '额度暂不可用' : '可用 ' + fmtYuan(FL - used) + ' 元', fundDown);   // 2026-09-26 审核 5ea ⑤：读不到时标「未核」
  push('在库吨不为负', stockTons >= -0.0005, '在库 ' + fmtTon(stockTons) + ' 吨');

  return Object.assign({
    day: D,
    cum: profitOk ? { sale: round(fc.okSale + fc.pendSale + dc.okSale + dc.pendSale, 2), cost: round(fc.cogs + dc.cogs, 2), gross: round(fc.okSale + dc.okSale - fc.cogs - dc.cogs, 2), pendW: round(fc.pendW + dc.pendW, 3) } : { sale: null, cost: null, gross: null, pendW: null },   // 2026-10-03 V1-2：先进先出，毛利不含待核
    checks: checks,
    checksOk: checks.every(function (c) { return c.ok; }),
    inn:    { orders: dayIn.length,  cars: carTrips(dayIn),  tons: round(sumW(dayIn), 3),  amount: round(sumBuy(dayIn), 2) },
    out:    { orders: dayOut.length, cars: carTrips(dayOut), tons: round(sumW(dayOut), 3),
              sale: profitOk ? round(fd.okSale + fd.pendSale, 2) : null, cost: profitOk ? round(outCost, 2) : null, gross: profitOk ? round(fd.okSale - outCost, 2) : null,
              gSale: profitOk ? round(fd.okSale, 2) : null, pendW: profitOk ? round(fd.pendW, 3) : null,   // 2026-10-03 V1-2：毛利口径的收入（不含待核）、待核吨
              noSaleLines: noSaleLines },
    direct: { orders: dayDir.length, cars: carTrips(dayDir), tons: round(sumW(dayDir), 3), amount: round(sumBuy(dayDir), 2) },
    stock:  { tons: round(stockTons, 3), cost: round(stockCost, 2) },
    fund:   fundDown ? { down: true, limit: null, used: round(used, 2), avail: null, pct: null } : { limit: FL, used: round(used, 2), avail: round(FL - used, 2), pct: pct },
    saleAll: round(saleAll, 2), recv: round(recv, 2),
    alerts: alerts
  }, profitOk ? {} : { profitReady: false });
}

module.exports = { buildBrief: buildBrief, avgAsOf: avgAsOf };
