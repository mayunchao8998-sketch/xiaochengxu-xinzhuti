// 本单盈亏 / 缺报价行数（2026-09-23 待办 C1 从 pages/planapprove 原样搬出来，一个字的算法都不改）：
// 审批列表卡（前端算）和计划详情「审批要看的」（服务端 qPlanDoc 只对能批的人算）用**同一份**。
// ★ 本文件与 cloudfunctions/api/planpl.js 逐字一致（preflight【十二】镜像闸查），从这里复制过去；
//   它 require 的 price.js（连同 price.js 自己引的那几份）在 api 目录下也各有逐字镜像，api.js 是云函数里的占位壳（同 ai）。
const { priceOf, millOf, normSpec, HOLD_RATE } = require('./price.js');

// 千分位：与 inventory / profit / climit 同一写法，不用 JS 的本地化格式化 API
function money(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// 本单盈亏（2026-08-30 加）：领导批之前就该看见这批货赚多少，不用自己去翻定价单和指导价。
//   销售额   ＝ 库管逐规格填的客户报价 × 吨数。**系统绝不自己编价**，没填就是算不出。
//   采购成本 ＝ 该规格当日的我方采购单价（priceOf ＝ 建龙价 − 当期价差），取不到也是算不出。
//   规则价   ＝ 自提 建龙价−83；送货 建龙价＋该地区运费＋15。批准建单的日期就是**今天**
//              （云函数 actReviewPlan 用 beijingToday），所以这里也按今天取价，跟建单完全一致。
//   资金成本 ＝ 0.45 × 该规格库龄 × 吨。库龄是库里这堆货压了多久（FIFO 剩余批次按吨加权，
//              holdDaysOf，与出库定价页同一口径）。**不是**「批准到提货几天」——
//              2026-09-01 之前这里写死为 0，理由是「计划批准即提货」，那是把两个天数搞混了：
//              客户今天提的货是 8 月中入库的，钱已经压了半个月，规则价里那 0.45×天 就是这个。
//   规则价    ＝ 自提 建龙价−83+0.45×库龄；送货 建龙价＋运费＋15+0.45×库龄。
// 这是**按指导价暂估**，不是钢厂结算价；结算回填后毛利会变，票面上要盖「暂估」戳说清楚。
function calcPL(p, prices, day, hold) {
  const rows = p.rows || [];
  let sale = 0, cost = 0, cap = 0, wOk = 0, std = 0, dW = 0;
  let noQuote = 0, noPrice = 0, priceDate = '';
  rows.forEach(function (r) {
    const t = Number(r.weight) || 0;
    const q = Number(r.quotePrice) || 0;
    if (!(t > 0)) return;
    if (!(q > 0)) { noQuote++; return; }
    const buy = priceOf(prices, r.spec, day);
    const mill = millOf(prices, r.spec, day);
    if (!(buy > 0) || !(mill > 0)) { noPrice++; return; }
    const hd = (hold && hold[normSpec(r.spec)]) || 0;     // 这堆货的库龄（天）
    sale += t * q;
    cost += t * buy;
    cap += t * HOLD_RATE * hd;
    dW += t * hd;
    wOk += t;
    std += t * (p.delivery === 'ship' ? (mill + Number(p.freight || 0) + 15) : (mill - 83)) + t * HOLD_RATE * hd;
  });
  if (!(wOk > 0)) {
    return { has: false, miss: noQuote > 0
      ? (noQuote + ' 行没填客户报价，算不出这单赚多少。没单价不能出单，这张计划批不了——驳回让业务经理把报价填上再报。')
      : '取不到当日指导价，算不出这单赚多少。把当天的报价单发给运维录进去再看。' };
  }
  const gross = sale - cost - cap;        // 毛利要扣掉压货的钱，否则跟库存页、出库定价页对不上
  const diff = sale - std;
  const n2 = function (v) { return money(Math.abs(v).toFixed(2)); };
  return {
    has: true,
    saleText: n2(sale), costText: n2(cost), capText: n2(cap),
    daysText: (dW / wOk).toFixed(1),
    grossText: (gross < 0 ? '−' : '') + n2(gross),
    neg: gross < 0,
    rateText: sale > 0 ? (gross / sale * 100).toFixed(2) + '%' : '—',
    perTonText: (gross / wOk < 0 ? '−' : '') + Math.abs(gross / wOk).toFixed(2),
    stdText: (std / wOk).toFixed(2),
    quoteText: (sale / wOk).toFixed(2),
    diffGood: diff >= 0,
    diffText: (diff >= 0 ? '高 ' : '低 ') + Math.abs(diff / wOk).toFixed(2) + ' 元',
    diffAmtText: n2(diff),
    deliverText: p.delivery === 'ship' ? '送货' : '自提',
    // 部分行算不出时照样出数，但要说明漏了几行，别让人以为这就是全部
    partText: (noQuote + noPrice) > 0
      ? ('另有 ' + (noQuote + noPrice) + ' 行' + (noQuote > 0 ? '没填报价' : '取不到指导价') + '，未计入')
      : ''
  };
}

// 缺客户报价的行数。2026-09-02 用户定：没单价就不能提提货单，服务端（api 的
// missingSalePrice）会硬拦，前端这里必须同步拦住——只加服务端不改前端，等于留一个
// 「点了必然弹失败」的死按钮，领导还不知道该找谁补价。
function noQuoteN(rows) {
  return (rows || []).filter(function (r) {
    return (Number(r.weight) || 0) > 0 && !((Number(r.quotePrice) || 0) > 0);
  }).length;
}
module.exports = { calcPL: calcPL, noQuoteN: noQuoteN, money: money };
