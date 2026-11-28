// 生成文件，禁止手改：正本 cloudfunctions/ai/kpi.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 5b5fd8c2b9749e6750fbc44560e998a58eaf66cd19dea872c8194802a944435e
// 经营指标一份算法：毛利（利润）、周转次数、周转天数。
// 马超 2026-09-13：「看板首页换利润以及周转次数或者天数」「次数天数都要」。
// **口径跟经营报告逐字同源**（原来只有 report 页有，首页要显示就必须共用一份，
// 否则同一个词在两页出两个数——这是本项目反复踩过的坑）：
//   · 均价：按区间末日截断（历史月不被后来的进货倒改）的先进先出剩余层均价（2026-10-11 起与 stockRemain 同一份）；缺价吨不进池子
//   · 出库成本 = 先进先出（2026-10-09 夜用户定「统一 FIFO」：与报告、日报、AI 的 bizWindow 同一份 fifo.fifoBuild + fifoWin）
//     同日先后不明、此前无货、缺进价、缺售价的出库吨和收入同组移出列待核（noAvgW / pendSale），不进成本、不进毛利；毛利率按计毛利收入 gSale 算
//   · 直发同周报：引擎直发行（厂里直接提的货，不进库），待核整行移出
//   · 毛利 = 计毛利收入(出库已配成本的收入+直发) − 成本(出库+直发成本)；sale 仍是全部销售额（出库+直发）
//   · 结存不含直发（直发不进承岳库）
//   · 周转次数 = 期间出货吨 ÷ 平均库存；周转天数 = 期间天数 ÷ 周转次数
//     （两个数同一个基准：平均库存 =（期初结存＋期末结存）÷2。基准不同就会「同一个词两个数」）
const { lineCost, r2, stockAvg, stockLayers } = require('./price.js');   // 2026-09-24 定价技术修正 2（Y03）：金额舍入用正本 r2（先消浮点尾巴再进位）
const FIFO = require('./fifo.js');   // 2026-10-09 用户定看板毛利统一 FIFO

// 问941：KPI 统计数值全是运算/汇总，不是显示格——保持数值，null/undefined/''/NaN/非数字串一律按 0，不出空串、不出 NaN
function n3(x) { const v = Number(x); return isFinite(v) ? Math.round(v * 1000) / 1000 : 0; }

// 截至 upto 的均价（按规格）
// 2026-10-11 用户终定「在库成本改先进先出，全小程序含 AI」：均价与库存页 stockRemain 同一份先进先出剩余层（price.stockAvg）——
//   有价在库吨 > 0 取 在库货值 ÷ 有价在库吨；出完了取最后一个被耗尽的有价入库层的进价；从没取到过价的规格不给（noAvgW 照旧说破）。
//   只取业务日 ≤ upto 的单据（历史月不被后来的进货倒改）。（10-09 的移动加权作废；movingPool 已移到 lab/legacy_moving_pool.js，只作对照）
function avgAsOf(orders, prices, upto, book) {   // 问1203：book 显式（自营＝''）
  return stockAvg(orders, prices, upto, book);   // 2026-11-11 问894-9：日期取舍交给 stockLayers（空日期当最早、计入），不再自己滤
}

// 截至 upto 的逐规格结存（直发不进库，不算）
// 2026-11-11 问894-9：不再自己遍历单据，直接取 stockLayers 的在库毫吨（剔寄存货、未来单、作废，与货值页、毛利同一批单；超卖进 overM 不记负）
function balAsOf(orders, upto, book) {
  const sp = stockLayers(orders, [], upto, book).specs, m = {};
  Object.keys(sp).forEach(function (k) { m[k] = sp[k].weightM / 1000; });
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

// 期间指标用的 FIFO：只走 booking 归属（asOf 截断；传全部单据含作废，引擎自己跳过作废并认作废原单的更正）。
// 2026-10-11 终审 P1-X2（Codex 复核）：booking 报不可靠或来源 issues 非空时**不再自动退回默认合并口径**（合并口径不截期末，
//   期末之后补的一张更正会改写已截期数字，且来源有错仍出确定利润）——改失败关闭：返回 { R:null, basis:'booking', ready:false, code, missing }，
//   码同周报（weeklyreport.js：FIFO_NOT_READY / FIFO_SOURCE_INVALID）。正常路径仍返回 { R, basis:'booking' }，一个键不加。
//   调用方必须先看 ready === false：不得把失败写成 0 或当正常。
function fifoPeriod(orders, prices, upto, book) {   // 问1203：book 显式（自营＝''）；按 stockOwner === book 取，别家账不进池
  // 2026-10-15 审核裁定：寄存货（stockOwner 非空）不是公司自营货、没有公司采购成本，不进自营 FIFO（混进池里会把寄存入库的低成本层算给自营出库）；调用方有没有先剔，这里都再剔一次
  const all = (orders || []).filter(function (o) { return o && String(o.stockOwner || '') === String(book || ''); });
  const costOf = function (it, o) { return lineCost(it, o.date, prices); };
  const R = FIFO.fifoBuild(all, costOf, { attribution: 'booking', asOf: upto });
  if (R && R.ready !== false && !(R.issues && R.issues.length)) return { R: R, basis: 'booking' };
  return { R: null, basis: 'booking', ready: false, code: 'FIFO_NOT_READY', missing: ['FIFO_SOURCE_INVALID'] };
}

// 问1166：盘螺磅差文案、待核明细不再给（用户令：任何单据不出现待核、磅差）；旧 coilNoteOf／coilPendOf 逻辑停用
function coilNoteOf(R, a, b, pendW) { return ''; }
function coilPendOf(R, a, b, pendW) { return []; }

// 区间经营指标。a、b 是 'YYYY-MM-DD'（含两端）
function periodKpi(orders, prices, a, b, book) {
  const live = (orders || []).filter(function (o) { return o && !o.voided; });
  let outW = 0, dW = 0;
  // 2026-10-10 终审 P1-3：期间指标按已实现的 booking 归属（更正单落在更正日，不并回原单期间），按期末截止日截断，
  //   与周报 weeklyreport.js 同一权威引擎同一选项；销售额、计毛利收入、待核收入、成本、毛利由同一组出库明细生成，等式逐行成立。
  //   booking 不支持的数据（订正链、已扣层的负入库、孤儿订正等）2026-10-11 起失败关闭：结果 ready:false 且金额为 null（见 fifoPeriod），不再退回合并口径。
  const FP = fifoPeriod(orders, prices, b, book);
  if (FP.ready === false) {
    // 2026-10-11 P1-X2：FIFO 不可靠 → 销售额、成本、毛利、毛利率、待核等钱与依赖引擎的吨一律 null（不填 0）；
    //   只给不依赖引擎的实物结存（期初、期末、平均库存、天数）。周转用出货吨，出货吨来自引擎，同样不给。
    const bw = sumMap(balAsOf(live, prevDay(a), book)), ew = sumMap(balAsOf(live, b, book));
    return {
      ready: false, code: FP.code, missing: FP.missing, basis: 'booking',
      sale: null, cost: null, gross: null, rate: null, gSale: null, pendSale: null,
      outSale: null, outCost: null, directSale: null, directCost: null,
      outW: null, directW: null, noAvgW: null, turns: null, turnDays: null,
      beginW: n3(bw), endW: n3(ew), avgStock: n3((bw + ew) / 2), days: daysBetweenInc(a, b)
    };
  }
  const f = fifoWin(FP.R, a, b, { pred: function (o) { return !(o && o._other); } });   // 2026-11-08 问820：待核只算缺的那部分，不整行剔除
  const outCost = f.cogs, noAvgW = f.pendW, pendSale = f.pendSale;   // 待核吨与收入：不进成本、不进毛利
  // 出库吨（含别单位，周转看全公司）与直发吨取引擎同一组明细的净吨：更正的负吨落在更正日，与销售额、成本同一事件；更正指向已作废原单的单引擎整笔不入账
  FP.R.outs.forEach(function (X) { if (X.date >= a && X.date <= b) outW += X.milli / 1000; });
  // 10-11 直发同周报：引擎直发行 pendMilli>0 整行待核（待核收入进 pendSale 与 directSale，不进计毛利收入与成本）
  let dK = 0, dC = 0, dP = 0, dN = 0;
  FP.R.direct.forEach(function (X) {
    if (X.date < a || X.date > b || X.src._other) return;
    dW += X.milli / 1000;
    if (X.pendMilli > 0) { dP += X.okSaleFen + X.pendSaleFen; dN += Math.abs(X.milli) / 1000; } else { dK += X.okSaleFen; dC += X.okCogsFen; }
  });
  // 分项先各自取到分，再由分项相加，保证显示的行与行之间等式逐行成立
  const okSaleR = r2(f.okSale), dKR = r2(dK / 100), dPR = r2(dP / 100), pendR = r2(pendSale + dP / 100);
  const dSaleR = r2(dKR + dPR);   // 直发销售额＝不待核＋待核直发收入（同出库销售额含待核），sale＝出库销售额＋直发销售额
  const outSaleR = r2(okSaleR + r2(pendSale)), saleR = r2(outSaleR + dSaleR), gSaleR = r2(okSaleR + dKR);
  const outCostR = r2(outCost), dCostR = r2(dC / 100), costR = r2(outCostR + dCostR), grossR = r2(gSaleR - costR);
  const beginW = sumMap(balAsOf(live, prevDay(a), book));
  const endW = sumMap(balAsOf(live, b, book));
  const avgStock = (beginW + endW) / 2;
  const days = daysBetweenInc(a, b);
  // 平均库存 ≤0（期初期末都空/卖超）时，次数与天数都不成立，给 null 让页面显「—」，绝不硬写 0
  const turns = avgStock > 0.0005 ? (outW / avgStock) : null;
  const turnDays = (turns !== null && turns > 0.0000001) ? (days / turns) : null;
  const c2 = r2;   // 2026-09-24 定价技术修正 2（Y03）：原来直接乘百取整，正好半分会差 1 分
  return {
    sale: saleR,
    cost: costR,
    gross: grossR,
    rate: gSaleR > 0.0005 ? grossR / gSaleR * 100 : null,
    gSale: gSaleR, pendSale: pendR,
    // 分项（马超 2026-09-16「利润/成本都弄明白」）：出库、直发各自的销售额与成本，供明细下钻。
    outSale: outSaleR, outCost: outCostR,
    directSale: dSaleR, directCost: dCostR,
    outW: n3(outW), directW: n3(dW),
    beginW: n3(beginW), endW: n3(endW), avgStock: n3(avgStock),
    days: days,
    turns: turns === null ? null : Math.round(turns * 100) / 100,
    turnDays: turnDays === null ? null : Math.round(turnDays * 10) / 10,
    basis: FP.basis,
    noAvgW: n3(noAvgW + dN),
    // 2026-11-08 问820：待核全部来自盘螺磅差（超 COIL_TOL）时给文案「（盘螺磅差 X.XX‰，超 COIL_TOL）」，看板第 115 行用；还有别的原因就给空，走通用文案
    noAvgCoil: coilNoteOf(FP.R, a, b, noAvgW + dN),
    noAvgCoilD: coilPendOf(FP.R, a, b, noAvgW + dN)
  };
}

// 本月（按北京时间的今天所在月，到今天为止）
function monthKpi(orders, prices, today, book) {
  const d = String(today || '').slice(0, 10);
  const a = d.slice(0, 7) + '-01';
  return periodKpi(orders, prices, a, d, book);
}

// 2026-10-03 V1-2（C3）：区间出库盈亏按先进先出（shared/fifo.js 一份引擎）。报告、日报、AI 用这个；2026-10-09 用户定看板 periodKpi 也接（统一 FIFO，看板布局不动）。
// R = fifo.fifoBuild(全部有效单据, lineCost)；只取记账日在 [a, b] 的出库行（跨月更正记在更正日那行；引擎不可靠时 fifoPeriod 给 ready:false、R 为 null，调用方须先判，不得把空当 0），opt.pred(单) 再筛（如别单位 _other 不算钱），opt.mgrOf(单) 给经理分组。
// 金额回元、吨回吨。pend* = 待核（同日待定、此前无货、缺价、无售价）同组移出的吨和收入，不进成本、不进毛利。
// 问820：盘螺出多于入的磅差说明行（日报、AI 共用）：规格 ＋「盘螺磅差 X.XXX 吨（Y.YY‰）」＋ 未超 COIL_TOL 计入毛利／超 COIL_TOL 超出部分待核
function coilLines(R, a, b, pred) { return []; }   // 问1166：不再出磅差说明行

function fifoWin(R, a, b, opt) {
  const o = opt || {};
  const f = { cogs: 0, okSale: 0, okW: 0, pendW: 0, pendSale: 0, pendSpec: {}, est: false, mgr: {} };
  ((R && R.outs) || []).forEach(function (X) {
    if (X.date < a || X.date > b) return;
    if (o.pred && !o.pred(X.src)) return;
    // 引擎在冲回行上记的待核吨是不带号的量（周报靠它认整行待核）；这里按行本身的正负还原，冲回待核行才是减不是加
    let pm = X.milli < 0 ? -Math.abs(X.pendMilli) : X.pendMilli;
    let kC = X.okCogsFen, kS = X.okSaleFen, kM = X.okMilli, kP = X.pendSaleFen, kE = X.est;
    // 2026-11-08 问820 审核裁定：待核只算缺的那部分（取代 10-11 的整行剔除）：一行里配上的部分照常计入销售额(计毛利)、成本、毛利，缺的部分按吨数比例拆出收入、记待核；
    //   已计＋待核＝整行，分毫不差（settleLine 保证）。看板、经营报告、导出、日报邮件、AI 同此算。
    f.cogs += kC; f.okSale += kS; f.okW += kM; f.pendW += pm; f.pendSale += kP;
    if (pm) f.pendSpec[X.key] = (f.pendSpec[X.key] || 0) + pm;
    if (kE) f.est = true;
    if (o.mgrOf) {
      const m = o.mgrOf(X.src), g = f.mgr[m] || (f.mgr[m] = { cogs: 0, okSale: 0, pendSale: 0 });
      g.cogs += kC; g.okSale += kS; g.pendSale += kP;
    }
  });
  const y = function (fen) { return fen / 100; }, t = function (mi) { return mi / 1000; };
  Object.keys(f.pendSpec).forEach(function (k) { f.pendSpec[k] = t(f.pendSpec[k]); });
  Object.keys(f.mgr).forEach(function (m) { const g = f.mgr[m]; f.mgr[m] = { cogs: y(g.cogs), okSale: y(g.okSale), pendSale: y(g.pendSale) }; });
  return { cogs: y(f.cogs), okSale: y(f.okSale), okW: t(f.okW), pendW: t(f.pendW), pendSale: y(f.pendSale), pendSpec: f.pendSpec, est: f.est, mgr: f.mgr };
}

module.exports = { fifoPeriod: fifoPeriod, avgAsOf: avgAsOf, balAsOf: balAsOf, periodKpi: periodKpi, monthKpi: monthKpi, fifoWin: fifoWin, coilLines: coilLines };
