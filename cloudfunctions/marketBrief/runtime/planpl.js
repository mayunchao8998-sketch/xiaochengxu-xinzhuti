// 生成文件，禁止手改：正本 cloudfunctions/ai/planpl.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 53377708ae229c913749c2f952d06c1f2239fb0f617abf5baf44f458df83ebb3
// 本单盈亏 / 缺报价行数（2026-09-23 待办 C1 从 pages/planapprove 原样搬出来，一个字的算法都不改）：
// 审批列表卡（前端算）和计划详情「审批要看的」（服务端 qPlanDoc 只对能批的人算）用**同一份**。
// ★ 本文件与 cloudfunctions/api/planpl.js 逐字一致（preflight【十二】镜像闸查），从这里复制过去；
//   它 require 的 price.js（连同 price.js 自己引的那几份）在 api 目录下也各有逐字镜像，api.js 是云函数里的占位壳（同 ai）。
const { priceOf, millOf, normSpec, specKey, HOLD_RATE, diaOf, r2 } = require('./price.js');
const diaOfSafe = function (sp) { return Number(diaOf(sp)); };
const { specShort } = require('./specs.js');
const CENTS = require('./cents.js');

// 千分位：与 inventory / profit / climit 同一写法，不用 JS 的本地化格式化 API
function money(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// 2026-10-03 A2-5：报价行金额（吨 × 客户报价）按行到分（shared/cents.js 整数算），合计＝行分之和，不在合计上另取整。
//   审批卡、审批页、计划页、本单盈亏小票、服务端 qPlanDoc 和批准生成销售单（api planRowsToItems）都读这一份。
//   吨或报价不大于 0 的行不算（回 null）；cents 认不出或超限也回 null，调用方当「这行算不出」，不当 0。
function quoteLineCents(r) {
  const t = Number(r && r.weight) || 0, q = Number(r && r.quotePrice) || 0;
  return t > 0 && q > 0 ? CENTS.lineCents(t, q) : null;
}
// 有报价的行合计：c 整数分（行分之和），n 计入的行数；有一行算不出 c 回 null
function quoteSumCents(rows) {
  const cs = [];
  (rows || []).forEach(function (r) { if ((Number(r.weight) || 0) > 0 && (Number(r.quotePrice) || 0) > 0) cs.push(quoteLineCents(r)); });
  return { c: cs.length ? CENTS.sumCents(cs) : 0, n: cs.length };
}
// 分 → 给人看的金额（整元千分位，定稿预览的写法）；算不出回 ''
function amtText(c) { return Number.isSafeInteger(c) ? money(Math.round(c / 100)) : ''; }

// 2026-10-02 待办 1.7 越4（审核 10-02 清单 187）：分公司/科室领导的库龄只给分档（精确天数能倒推入库日）。
//   服务端（api unitCostCalc、qPlanDoc）用 holdBand 把天数换成档名下发；这里算资金成本按档的中点。
//   「>60」没有上界，中点暂按 75（61～90 的中点），审核定。
const HOLD_BANDS = [
  { name: '≤7', max: 7, mid: 3.5 },
  { name: '8～30', max: 30, mid: 19 },
  { name: '31～60', max: 60, mid: 45.5 },
  { name: '>60', max: Infinity, mid: 75 }
];
function holdBand(days) {
  const d = Number(days) || 0;
  for (let i = 0; i < HOLD_BANDS.length; i++) if (d <= HOLD_BANDS[i].max) return HOLD_BANDS[i].name;
  return HOLD_BANDS[HOLD_BANDS.length - 1].name;
}
function holdBands(hold) {
  const out = {};
  Object.keys(hold || {}).forEach(function (k) { out[k] = holdBand(hold[k]); });
  return out;
}
// 2026-10-03 待办 1.7 清单 187 补 越C：天数先分档再取档中点（AI 保本价、库龄成本对分公司领导按中点算，不用精确天数）
function holdMid(days) { const n = holdBand(days); return HOLD_BANDS.filter(function (x) { return x.name === n; })[0].mid; }
// 库龄取值：数字照用；档名取中点（banded 标记让 daysText 也只写档）
function m2(v) { return money(r2(v).toFixed(2)); }
function holdOf(v) {
  if (typeof v === 'string') { const b = HOLD_BANDS.filter(function (x) { return x.name === v; })[0]; return { d: b ? b.mid : 0, banded: true }; }
  return { d: Number(v) || 0, banded: false };
}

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
  // 2026-10-02 待办 1.7 A1（审核 10-02 清单 187）：库龄没取到（调用方传 null）——不按 0 天算资金成本（会把成本算低），盈亏整块不出
  if (hold === null) return { has: false, miss: '库龄未取到' };
  if (p.delivery === 'ship' && (p.freight == null || p.freight === '' || !isFinite(Number(p.freight)))) return { has: false, miss: '送货运费没取到' };   // 问894-7：没带运费不当 0 出规则价
  const rows = p.rows || [];
  let missHold = false;
  let saleC = 0, costC = 0, capC = 0, wOk = 0, std = 0, dW = 0, banded = false, worst = -1;   // 2026-10-03 A2-5：销售额按行到分累加整数分
  // 2026-10-04 R6 C1（全计算台账）：采购成本、资金成本也按行到分累加整数分（同销售额；原来浮点累加最后 toFixed(2)，和逐行到分差 1 分）。
  //   采购成本行 = lineCents(吨, 当日指导价)，与批准建单后这行（未结算）的 lineCost = r2(吨 × 指导价) 同一个数；资金成本行 = lineCents(吨 × 库龄, 0.45)
  let noQuote = 0, noPrice = 0, priceDate = '';
  rows.forEach(function (r) {
    const t = Number(r.weight) || 0;
    const q = Number(r.quotePrice) || 0;
    if (!(t > 0)) return;
    if (!(q > 0)) { noQuote++; return; }
    const buy = priceOf(prices, r.spec, day);
    const mill = millOf(prices, r.spec, day);
    if (!(buy > 0) || !(mill > 0)) { noPrice++; return; }
    const lc = quoteLineCents(r);
    if (lc === null) { noPrice++; return; }   // 金额超限算不出：这行不计入，照「未计入」写出来
    if (hold && hold[specKey(r.spec)] === undefined) missHold = true;   // 问894-12：库龄表里没这个规格＝取不到库龄，不按 0 天出资金成本
    const ho = holdOf(hold && hold[specKey(r.spec)]);      // 这堆货的库龄（天）；2026-10-02 待办 1.7 越4：档名按中点
    const hd = ho.d;
    const cc = CENTS.lineCents(t, buy), pc = CENTS.lineCents(t * hd, HOLD_RATE);
    if (cc === null || pc === null) { noPrice++; return; }   // 金额超限算不出：同销售额，这行不计入
    if (ho.banded) { banded = true; worst = Math.max(worst, HOLD_BANDS.map(function (x) { return x.name; }).indexOf(hold[specKey(r.spec)])); }
    saleC += lc;
    costC += cc;
    capC += pc;
    dW += t * hd;
    wOk += t;
    std += t * (p.delivery === 'ship' ? (mill + Number(p.freight || 0) + 15) : (mill - 83)) + t * HOLD_RATE * hd;
  });
  if (missHold) return { has: false, miss: '库龄未取到' };
  if (!(wOk > 0)) {
    return { has: false, miss: noQuote > 0
      ? (noQuote + ' 行没填客户报价，算不出这单赚多少。没单价不能出单，这张计划批不了——驳回让业务经理把报价填上再报。')
      : '取不到当日指导价，算不出这单赚多少。把当天的报价单发给运维录进去再看。' };
  }
  const sale = saleC / 100, cost = costC / 100, cap = capC / 100;
  const gross = (saleC - costC - capC) / 100;        // 毛利要扣掉压货的钱，否则跟库存页、出库定价页对不上
  const diff = sale - std;
  const n2 = function (v) { return m2(Math.abs(v)); };
  return {
    has: true,
    saleText: n2(sale), costText: n2(cost), capText: n2(cap),
    // 2026-10-02 待办 1.7 越4：分档时只写档；2026-10-03 待办 1.7 清单 187 补 收紧 9：写各规格里最老的那档（按中点加权再分档会得出哪个规格都不是的档名），资金成本照旧按各档中点算
    daysText: banded ? (worst >= 0 ? HOLD_BANDS[worst].name : holdBand(dW / wOk)) : (dW / wOk).toFixed(1),
    grossText: (gross < 0 ? '−' : '') + n2(gross),
    neg: gross < 0,
    rateText: sale > 0 ? r2(gross / sale * 100).toFixed(2) + '%' : '—',
    perTonText: (gross / wOk < 0 ? '−' : '') + r2(Math.abs(gross / wOk)).toFixed(2),
    stdText: r2(std / wOk).toFixed(2),
    quoteText: r2(sale / wOk).toFixed(2),
    diffGood: diff >= 0,
    diffText: (diff >= 0 ? '高 ' : '低 ') + r2(Math.abs(diff / wOk)).toFixed(2) + ' 元',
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
// 规格怎么写给人看：螺纹钢写短规格（Φ20×9m），别的写「品类 规格」。审批卡、详情规格三价同一份
function specDisp(r) {
  const bare = String(r.spec || '').replace(r.cat || '', '');
  return r.cat === '螺纹钢'
    ? (r.spec ? specShort(r.spec) : ('Φ' + (r.dia || (bare.match(/\d+/) || [''])[0])))
    : ((r.cat || '') + ' ' + bare);
}

// 规格三价（2026-09-29 领导审批规格价第一步，docs/派活-领导审批规格价-分两步落地-20260929.md）：
//   每个规格 销售价（库管填的 quotePrice）、今日指导价（priceOf，与盈亏小票「采购成本（当日指导价）」同一口径，
//   前一工作日归并照 price.js）、二者差额。缺哪个写「未录入」，差额写「—」，不拿别的数凑。
//   成本、先进先出、比成本是第二步（10-02 后），这里不算。
function specPrices(rows, prices, day) {
  return (rows || []).filter(function (r) { return (Number(r.weight) || 0) > 0 || (Number(r.quotePrice) || 0) > 0; }).map(function (r) {
    const q = Number(r.quotePrice) || 0, g = priceOf(prices, r.spec, day), w = Number(r.weight) || 0, pc = Number(r.pieces) || 0;
    const d = q > 0 && g > 0 ? r2(q - g) : null;
    return { spec: specDisp(r), pcs: pc > 0 && r.cat !== '盘螺' ? String(pc) : '', wt: w > 0 ? w.toFixed(3) : '',   // P024：件、吨分开给，页面排数格（不再「件 · 吨」串）
      sale: q > 0 ? money(q) : '', guide: g > 0 ? money(g) : '',
      dk: d === null ? 'na' : (d >= 0 ? 'up' : 'dn'),
      dText: d === null ? '比指导 —' : (d >= 0 ? '▲ 比指导 +' : '▼ 比指导 −') + money(Math.abs(d)) };
  });
}
// ---------- 2026-10-15 G00 口径地基（Codex 盈利决策复核 §二）----------
// 整规格保本价（按剩余先进先出层加权）：layers＝权威 FIFO 的剩余层 [{ leftMilli, leftFen（取不到价为 null）, dayNo, date, est }]（price.stockLayers 的 specs[k].layers），todayNo＝今天北京日序。
//   平均进价   ＝ Σ有价层剩余成本 ÷ Σ有价层剩余吨（元/吨，整数分算）；
//   资金成本   ＝ 0.45 元/吨/天 × 各有价层库龄，按剩余吨加权（元/吨）——**按层**算，不是历史总均价、也不是把无价吨的库龄混进来；
//   保本价 even ＝ 平均进价 + 资金成本。
//   无价层（leftFen 为 null）、缺入库日的层不混入加权、也不按 0 顶替：吨数分列 noPriceMilli / noDateMilli，incomplete:true，reasons 写原因；opt.pendingMilli>0（订正待核／出库待核／超卖）同样标 incomplete。
//   opt.band：分公司／科室领导只给库龄档——资金成本按「有价层加权库龄所在档的中点」算，不返回精确库龄（ageBand 给档名）。
function layerBreakeven(layers, todayNo, opt) {
  const o = opt || {};
  let pM = 0, fen = 0, mdays = 0, noPriceM = 0, noDateM = 0, est = false;
  (Array.isArray(layers) ? layers : []).forEach(function (l) {
    const m = Number(l && l.leftMilli);
    if (!(m > 0)) return;
    if (l.leftFen === null || l.leftFen === undefined || !Number.isSafeInteger(l.leftFen)) { noPriceM += m; return; }
    if (!l.date || !Number.isFinite(l.dayNo) || !Number.isFinite(todayNo)) { noDateM += m; return; }
    const d = Math.max(0, todayNo - l.dayNo);
    pM += m; fen += l.leftFen; mdays += m * d;
    if (l.est) est = true;
  });
  const reasons = [];
  if (noPriceM > 0) reasons.push('NO_PRICE');
  if (noDateM > 0) reasons.push('NO_DATE');
  if (Number(o.pendingMilli) > 0) reasons.push('PENDING');
  const base = { pricedMilli: pM, noPriceMilli: noPriceM, noDateMilli: noDateM, incomplete: reasons.length > 0, reasons: reasons, est: est };
  if (!(pM > 0)) return Object.assign(base, { avg: 0, fund: 0, even: 0, ageDays: 0, ageBand: '', incomplete: true, reasons: reasons.length ? reasons : ['NO_STOCK'] });
  // 问1081-01：每吨分数全走整数分——avg 每吨分＝fen×1000÷pM、占款每吨分＝45×(毫吨·天)÷pM，整数半进（远离零，同 cents.js）；even＝两个整数分之和；不经浮点乘 100 取整
  const ageC = divRoundInt(mdays * 100, pM), age = mdays / pM;   // 库龄天数（不是金额）到 0.01 天也走整数
  const avgFen = divRoundInt(fen * 1000, pM);
  const fundFen = o.band ? CENTS.lineCents(holdMid(age), HOLD_RATE) : divRoundInt(Math.round(HOLD_RATE * 100) * mdays, pM);
  if (avgFen === null || fundFen === null || ageC === null) return Object.assign(base, { fen: fen, avg: 0, fund: 0, even: 0, ageDays: 0, ageBand: holdBand(age), incomplete: true, reasons: reasons.concat(['CENTS_OVERFLOW']) });
  return Object.assign(base, { fen: fen, avg: avgFen / 100, fund: fundFen / 100, even: (avgFen + fundFen) / 100, ageDays: o.band ? holdMid(age) : ageC / 100, ageBand: holdBand(age) });
}
// 整数四舍五入除法（半进、远离零）：n、d 为整数、d>0；n 或结果超安全整数回 null，不悄悄丢精度
function divRoundInt(n, d) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d <= 0) return null;
  const a = Math.abs(n); let q = Math.floor(a / d), r = a - q * d;
  if (r < 0) { q--; r += d; } else if (r >= d) { q++; r -= d; }
  if (r * 2 >= d) q++;
  return n < 0 ? (-q || 0) : q;
}

// 计划盈亏四个数（G00）：①本单先进先出毛利 ②本单资金成本 ③扣资金成本后收益 ④整规格保本价。字义统一：毛利 ＝ 收入 − 先进先出出库成本，**不含**资金成本。
//   shadow ＝ fifo.fifoShadowQueue 里这张计划的结果（{ status, grossFen, fundingFen, afterFundFen, reasons }）；没算出来（unavailable）就整块「暂不可算」，不给半截数。
//   evenMap ＝ 规格键 → layerBreakeven 的结果；某行规格取不到保本价就不给计划级保本价（specs 里照列该行并标 incomplete），不拿别的规格凑。
//   opt.unit ＝ 分公司／科室领导：资金成本按库龄档中点重算（opt.hold ＝ 规格键 → 档名），不用精确库龄；本函数不输出任何层、入库日、层进价。
//   旧的 calcPL（指导价暂估，grossText 含资金成本）原样保留供前端兼容；新页面读 pl4。
function calcPL4(p, shadow, evenMap, opt) {
  const o = opt || {}, rows = (p && Array.isArray(p.rows) ? p.rows : []).filter(function (r) { return (Number(r.weight) || 0) > 0; });
  const fen2 = function (f) { return Number.isSafeInteger(f) ? (f < 0 ? '−' : '') + m2(Math.abs(f) / 100) : ''; };
  const out = { ver: 'pl4-1', label: '账面成本层，不是实物批次', status: 'unavailable', reasons: [], saleFen: null, cogsFen: null, fifoGrossFen: null, fundingFen: null, afterFundFen: null,
    fifoGrossText: '', fundText: '', afterFundText: '', specs: [], breakeven: null, breakevenText: '', breakevenIncomplete: false };
  if (shadow && shadow.status === 'ok') {
    let fund = shadow.fundingFen;
    if (o.unit) {
      let fs = 0;
      rows.forEach(function (r) {
        if (fs === null) return;
        const ho = holdOf(o.hold && o.hold[specKey(r.spec)]);
        const c = ho.banded ? CENTS.lineCents((Number(r.weight) || 0) * ho.d, HOLD_RATE) : null;
        fs = c === null ? null : fs + c;
      });
      fund = fs;
    }
    if (Number.isSafeInteger(fund)) {
      out.status = 'ok'; out.saleFen = shadow.saleFen; out.cogsFen = shadow.cogsFen; out.fifoGrossFen = shadow.grossFen; out.fundingFen = fund; out.afterFundFen = shadow.grossFen - fund;
      out.fifoGrossText = fen2(out.fifoGrossFen); out.fundText = fen2(fund); out.afterFundText = fen2(out.afterFundFen);
      out.est = shadow.est === true;
    } else out.reasons = ['NO_HOLD_BAND'];
  } else out.reasons = shadow && Array.isArray(shadow.reasons) && shadow.reasons.length ? shadow.reasons.slice() : [String((shadow && shadow.reason) || 'NO_SHADOW')];
  let wSum = 0, evSum = 0, missing = 0, inc = false;
  rows.forEach(function (r) {
    const e = evenMap && evenMap[specKey(r.spec)], t = Number(r.weight) || 0;
    if (!e || !(e.even > 0)) { missing++; out.specs.push({ spec: specDisp(r), even: null, evenText: '', incomplete: true, reasons: [e && e.reasons && e.reasons.length ? e.reasons[0] : 'NO_STOCK'] }); return; }
    wSum += t; evSum += t * e.even; if (e.incomplete) inc = true;
    const s = { spec: specDisp(r), even: e.even, evenText: m2(e.even), avg: e.avg, fund: e.fund, ageBand: e.ageBand, incomplete: !!e.incomplete, reasons: (e.reasons || []).slice() };
    if (!o.unit) { s.ageDays = e.ageDays; s.fen = e.fen; s.pM = e.pricedMilli; }   // 问894-12：整规格成本要的总分和有价毫吨只给非单位领导（单位领导不给 G06，也不露货值）
    out.specs.push(s);
  });
  if (rows.length && missing === 0 && wSum > 0) {
    out.breakeven = r2(evSum / wSum); out.breakevenText = m2(out.breakeven); out.breakevenIncomplete = inc;
  } else if (rows.length) out.breakevenIncomplete = true;
  return out;
}

// ---------- 2026-10-16 G06 两账打架提示 ----------
// 同一张计划：账面（先进先出）毛利 vs 整规格（决策账：按整规格剩余层加权平均进价）毛利，方向严格相反才算「打架」（一边正一边负；0 不算）。
//   book ＝ pl4.fifoGrossFen（不含资金成本）；whole ＝ pl4.saleFen − Σ round(规格平均进价 × 吨 × 100)；任一行取不到平均进价就整块不给（status:'unavailable'），不拿别的规格凑。
//   分公司／科室领导（opt.unit）不给：本函数用到的平均进价是层级信息。账本仍是先进先出，决策账只用于提示，不写任何账。
function calcG06(pl4, p, opt) {
  const o = opt || {}, out = { ver: 'g06-1', status: 'unavailable', conflict: false, bookFen: null, wholeFen: null, bookText: '', wholeText: '', direction: '', reasons: [] };
  if (o.unit) { out.reasons = ['UNIT_HIDDEN']; return out; }
  if (!pl4 || pl4.status !== 'ok' || !Number.isSafeInteger(pl4.fifoGrossFen) || !Number.isSafeInteger(pl4.saleFen)) { out.reasons = ['NO_PL4']; return out; }
  const rows = (p && Array.isArray(p.rows) ? p.rows : []).filter(function (r) { return (Number(r.weight) || 0) > 0; });
  const specs = Array.isArray(pl4.specs) ? pl4.specs : [];
  if (!rows.length || specs.length !== rows.length) { out.reasons = ['NO_SPEC']; return out; }
  let cost = 0, tons = 0;
  for (let i = 0; i < rows.length; i++) {
    const a = specs[i] && specs[i].avg, sf = specs[i] && specs[i].fen, sm = specs[i] && specs[i].pM, wm = Math.round((Number(rows[i].weight) || 0) * 1000);
    if (!(a > 0) || !Number.isSafeInteger(sf) || !(sm > 0)) { out.reasons = ['NO_AVG']; return out; }
    cost += Math.round(sf * wm / sm);   // 问894-12：整规格成本＝该规格剩余层总分×本单毫吨÷有价毫吨（整数分），不拿已舍入到分的均价回乘
    tons += Number(rows[i].weight) || 0;
  }
  out.saleFen = pl4.saleFen; out.wholeCostFen = cost; out.tons = Math.round(tons * 1000) / 1000;   // 2026-10-19 G06 六格：金额、整规格加权成本、吨数
  const fen2 = function (f) { return (f < 0 ? '−' : f > 0 ? '+' : '') + m2(Math.abs(f) / 100); };
  out.status = 'ok'; out.bookFen = pl4.fifoGrossFen; out.wholeFen = pl4.saleFen - cost;
  out.bookText = fen2(out.bookFen); out.wholeText = fen2(out.wholeFen);
  out.conflict = (out.bookFen > 0 && out.wholeFen < 0) || (out.bookFen < 0 && out.wholeFen > 0);
  if (out.conflict) out.direction = out.bookFen > 0 ? 'book_gain_whole_loss' : 'book_loss_whole_gain';
  return out;
}

// 2026-10-16 G18 涨价没跟上（审批卡提醒条，只提示不拦）：本单报价＝计划行 quotePrice，现挂牌＝价格库当期指导价（priceOf，建龙价−价差）；
//   报价低于现挂牌才出；差＝挂牌−报价（元/吨），少赚＝差×该行吨数；多行取少赚最多的一行。门槛 minDiff（元/吨，G00 提醒配置 g18MinDiff，默认 10）。
//   与 ai/remind_stock.g18 同一规则（那边整数分，这边元），drill d1996 对拍。取不到价格库／没填报价则不出。
function calcG18(rows, prices, day, opt) {
  const o = opt || {}, minD = Number.isFinite(o.minDiff) ? o.minDiff : 10;
  let best = null;
  (rows || []).forEach(function (r) {
    const q = Number(r.quotePrice) || 0, w = Number(r.weight) || 0;
    if (!(q > 0) || !(w > 0)) return;
    const g = priceOf(prices, r.spec, day);
    if (!(g > 0)) return;
    const d = r2(g - q);
    if (!(d >= minD) || !(d > 0)) return;
    const less = r2(d * w);
    if (!best || less > best.less) best = { spec: specDisp(r), quote: q, mark: g, diff: d, less: less, w: w, row: r };
  });
  if (!best) return { ver: 'g18-1', status: 'none' };
  const dia = diaOfSafe(best.row.spec);
  let at = '', top = '';
  (prices || []).forEach(function (p) {
    if (Number(p.diameter) !== dia || String(p.date || '') > String(day || '') || !p.date) return;
    if (p.date > top) { top = p.date; at = p.createTime || ''; }
  });
  let markAt = top ? top.slice(5) : '';
  if (top && top === String(day || '') && at) {
    const t = new Date(at).getTime();
    if (!isNaN(t)) { const b = new Date(t + 8 * 3600000); markAt = '今日 ' + String(b.getUTCHours()).padStart(2, '0') + ':' + String(b.getUTCMinutes()).padStart(2, '0'); }
  }
  const y = function (n) { return money(Math.round(n)); };
  return { ver: 'g18-1', status: 'ok', spec: best.spec, quoteYuan: best.quote, markYuan: best.mark, diffYuan: best.diff, lessYuan: best.less,
    title: '挂牌已涨到 ' + y(best.mark) + '，这单还按老价 ' + y(best.quote) + ' 报',
    grid: [{ label: '本单报价', v: y(best.quote) }, { label: '现挂牌', v: y(best.mark) }, { label: '差', v: y(best.diff) }, { label: '少赚', v: y(best.less) }],
    source: '价格库 ' + (markAt || '暂不可用'), advice: '改价后再审' };
}
module.exports = { calcG18: calcG18, calcG06: calcG06, holdBand: holdBand, holdBands: holdBands, holdMid: holdMid, calcPL: calcPL, noQuoteN: noQuoteN, money: money, specDisp: specDisp, specPrices: specPrices,
  quoteLineCents: quoteLineCents, quoteSumCents: quoteSumCents, amtText: amtText, layerBreakeven: layerBreakeven, calcPL4: calcPL4 };
