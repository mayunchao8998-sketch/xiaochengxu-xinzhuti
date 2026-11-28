// 生成文件，禁止手改：正本 cloudfunctions/ai/core.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 55f3304d6e423225afe6c79609e5e4e121bcc8cf231b998865cf1fb11d7aaec7
// AI 云函数的纯计算部分（2026-09-17）：不碰数据库、不调模型，lab 直接单测。
// 铁律：钱数、区间、命中与否一律在这里由程序算；大模型只拿这里的结果写解释，不许自己算数。
const { normSpec, specKey, priceOf, millOf, lineCost, fundUsed, HOLD_RATE } = require('./price.js');

const HOLD = typeof HOLD_RATE === 'number' ? HOLD_RATE : 0.45;   // 资金成本 元/吨/天，与 profit 页一致

// 2026-09-24 定价技术修正 31（Y03）：r2 改用镜像 price.js 正本（先消浮点尾巴再进位）
const r2 = require('./price.js').r2;
// 问1305-44：程序句出数统一格式——元 2 位＋千分位，吨、万元 3 位（CLAUDE.md 界面规矩）；一律返回字符串，末尾的 0 不被吞（0.1 万元→0.100 万元）
const _grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtYuan = n => { const v = Number(n); if (!isFinite(v)) return String(n); const p = (Math.round(Math.abs(v) * 100) / 100).toFixed(2).split('.'); return (v < 0 && Number(p.join('.')) !== 0 ? '-' : '') + _grp(p[0]) + '.' + p[1]; };
const fmtTon = n => { const v = Number(n); return isFinite(v) ? (Math.round(v * 1000) / 1000).toFixed(3) : String(n); };
const fmtWan = n => fmtTon(Number(n) / 10000);
function r10(n) { return Math.round(Number(n || 0) / 10) * 10; }
function ymdAdd(ymd, n) {
  const t = new Date(String(ymd) + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
// 2026-10-04 R6 Q3（全计算台账）：天数按北京日序（bjday.js，与 price.js holdDaysOf、profit / inventory daysBetween 同一函数），
//   原来 Date.parse(ymd + 'T00:00:00Z') 按 UTC 切日，传进带时刻的时间（北京 0～8 点那段 UTC 还在前一天）就算不出或差一天。
//   认不出的日期、未来日期按 0（同 holdDaysOf）
const { bjDayNo } = require('./bjday.js');
const PLPL = require('./planpl.js');   // 2026-10-15 G00：layerBreakeven
function daysFrom(ymd, today) {
  const d = bjDayNo(today) - bjDayNo(ymd);
  return d > 0 ? d : 0;
}

// ---------- A1 车牌 ----------
// 归一：全角转半角、去空格和分隔符、字母大写。9/17 对账清过 14 个带空格的车牌，同一类脏数据。
function normPlate(s) {
  return String(s || '')
    .replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[\s·•\-_.]/g, '')
    .toUpperCase();
}
// 易混字符：只提示、不判错（置信度再高也可能是 O/0 这类）
const CONFUSE = { O: '0', D: '0', Q: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };
function loosePlate(s) { return normPlate(s).replace(/[ODQILZSBG]/g, c => CONFUSE[c]); }
// 挂车：车尾拍到的是挂车号（带「挂」），和牵引车车牌本来就不同，不能算不符
function isTrailer(p) { return /挂$/.test(normPlate(p)); }
const PLATE_MIN_CONF = 70;   // 腾讯车牌识别 Confidence 0~100；低于它的一律「待人工看」

// expected：出库单上这辆车的车牌；reads：[{ side:'head'|'tail', plate, conf }]
// 结论：match 一致 / mismatch 不符（算一次拦截）/ unsure 待人工看（不算拦截）/ unread 没认出
function comparePlate(expected, reads) {
  const exp = normPlate(expected);
  const got = (reads || []).filter(r => r && normPlate(r.plate));
  if (!exp) return { status: 'unsure', reason: '出库单上没有车牌' };
  if (!got.length) return { status: 'unread', reason: '照片里没认出车牌' };
  if (got.some(r => normPlate(r.plate) === exp)) return { status: 'match', reason: '车牌一致' };
  const heads = got.filter(r => !isTrailer(r.plate));
  if (!heads.length) return { status: 'unsure', reason: '只认出挂车号，牵引车车牌没认出' };
  if (heads.some(r => loosePlate(r.plate) === loosePlate(exp))) return { status: 'unsure', reason: '只差易混字符（如 O/0、I/1），请人工看一眼' };
  const best = heads.slice().sort((a, b) => Number(b.conf || 0) - Number(a.conf || 0))[0];
  if (Number(best.conf || 0) < PLATE_MIN_CONF) return { status: 'unsure', reason: '识别置信度低（' + Math.round(best.conf || 0) + '），请人工看一眼' };
  return { status: 'mismatch', reason: '照片车牌 ' + normPlate(best.plate) + ' 与出库单 ' + exp + ' 不一致' };
}

// 挂牌价统计已搬到 priceband.js（api 周报封存与 ai 共用同一份）
const { publishedSeries, priceBand, mean, stdev } = require('./priceband.js');
// 回测：预判区间对第 horizon 个之后的「实际发布价」。没发布价的日子不算样本（口径见 METRICS.b1）。
function backtestBand(pred, prices) {
  const s = publishedSeries(prices, pred.spec).filter(x => x.date > pred.lastDate);
  if (s.length < pred.horizon) return { settled: false };
  const actual = s[pred.horizon - 1];
  return { settled: true, date: actual.date, actual: actual.mill, hit: actual.mill >= pred.low && actual.mill <= pred.high,
           err: r2(actual.mill - (pred.low + pred.high) / 2) };
}

// ---------- B2/B3 保本价、情景 ----------
// 与 pages/profit/index.js 的 buildStock 同口径：FIFO 扣出库，剩余批次按 lineCost 取价，库龄按剩余量加权。
// 2026-10-15 G00：保本价 even ＝ 剩余先进先出层的加权平均进价 ＋ 按层的资金成本（0.45 元/吨/天 × 各层库龄，按吨加权），算法在 planpl.layerBreakeven（纯函数）。
//   无价层、缺入库日的层不混入、不按 0 顶替，有则 incomplete:true（reasons 写 NO_PRICE / NO_DATE / PENDING）；寄存货（stockOwner 非空）整单剔除。
//   opt.band：分公司／科室领导投影——只给库龄档（ageBand），资金成本按档中点算，age 也给中点而不是精确天数。
//   旧字段 bal / avg / age / even / noPriceW / cost / over 保留（even 的算法已按层改）；新增 fund、pricedW、incomplete、reasons、est、ageBand、fifoMode。
function stockBySpec(orders, prices, today, opt) {
  const PRC = require('./price.js'), cutDay = PRC.stockCutDay(today);   // 2026-10-10 未来单不算在库：按 today（历史查询即 asOf）截止
  const bk = String((opt && opt.book) || '');   // 问1203：book 显式（自营＝''）；本账的单按 stockOwner === book 取，别家账不进
  orders = (orders || []).filter(o => o && String(o.stockOwner || '') === bk);   // 2026-10-15 G00：寄存货不进自营在库、保本价（6f1f6826 同口径）
  const POOL = PRC.stockLayers(orders, prices, cutDay, bk), REM = PRC.stockShape(POOL);   // 2026-09-25 审核 5g-7：取价正本（stockRemain 即此二者）
  const todayNo = bjDayNo(today);
  const map = {};
  (orders || []).filter(o => o && o.voided !== true).forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;
    if (String(o.date || '') > cutDay) return;
    (o.items || []).forEach((it, li) => {
      // 2026-09-24 定价技术修正 26（Y20）：负吨订正笔算入——出库侧负数把出库吨冲回；入库侧负数当成从在库里扣掉（同 FIFO 先扣早的）
      const w = Number(it.weight || 0); if (!w) return;
      const k = specKey(it.spec);   // 2026-10-04 R6 Q1：分桶键用规格键 specKey（「×12米」并进 ×12000，同 FIFO）；显示照旧用原规格串
      if (!map[k]) map[k] = { spec: k, ins: [], outW: 0 };
      if (o.mode === 'in' && w < 0) map[k].outW += -w;
      else if (o.mode === 'in') map[k].ins.push({ id: String(o._id || ''), code: String(o.code || o._id || ''), date: String(o.date || ''), line: li + 1, weight: w, unitP: Number(lineCost(it, o.date, prices).price || 0) });
      else map[k].outW += w;
    });
  });
  const out = {};
  Object.keys(map).forEach(k => {
    const g = map[k];
    g.ins.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let left = Math.max(0, g.outW), bal = 0, ageW = 0, priced = 0, pricedW = 0, oldAge = 0;   // 2026-09-24 定价技术修正 26：订正冲回多于出库时不许扣成负
    const srcIns = [];   // 2026-10-16 C02：在库还剩的入库单（单号、剩余吨），数字格「出处 ›」用
    g.ins.forEach(b => {
      const take = Math.min(left, b.weight); left -= take;
      const remain = b.weight - take;
      if (remain > 0.0005) {
        if (b.id) srcIns.push({ code: b.code, id: b.id, t: Math.round(remain * 1000) / 1000, batch: b.date, line: b.line });   // 2026-10-18 出处半屏：批次＝入库日期，原行＝该入库单里的行号（都是已有数据）
        bal += remain; ageW += remain * daysFrom(b.date, today); oldAge = Math.max(oldAge, daysFrom(b.date, today));   // 问089-6：最老一批剩余库龄（库龄（最久）指标用）
        if (b.unitP > 0) { priced += remain * b.unitP; pricedW += remain; }
      }
    });
    // 2026-09-25 审核 5g-7：在库吨、均价引取价正本 stockRemain 的加权口径（和看板、库存页同一个数）；先进先出只用来算库龄
    const rm = REM[k] || { weight: 0, cost: 0, pricedW: 0 };
    // 2026-10-09 领导库存核查 C：超卖规格（出多于进）不再从结果里消失——在库 0、标出超卖吨 over；其余字段按没货给
    const over = Number(rm.over || 0) > 0.0005 ? Number(rm.over) : 0;
    if (bal <= 0.0005) {
      if (over) out[k] = { spec: k, bal: 0, avg: 0, age: 0, even: 0, noPriceW: 0, cost: 0, over: over };
      return;
    }
    const avg = rm.pricedW > 0 ? rm.cost / rm.pricedW : 0;
    const age = ageW / bal;
    const ps = POOL.specs[k] || { layers: [] };
    const be = PLPL.layerBreakeven(ps.layers, todayNo, { band: !!(opt && opt.band), pendingMilli: (ps.corrPendM || 0) + (ps.pendOutM || 0) + (ps.overM || 0) });
    const ol = opt && opt.band ? null : oldestLayerEven(ps.layers, todayNo);   // 问770：先进先出（最老有价层）成本/库龄/保本，分公司／科室领导不带
    // 2026-10-09 领导库存核查 C：带出 stockRemain 的在库成本 cost（只含已计价部分），压款直接用它，不再 bal×avg
    out[k] = { spec: k, bal: rm.weight, avg: be.pricedMilli > 0 ? be.avg : r2(avg), age: opt && opt.band ? be.ageDays : r2(age), even: be.even, fund: be.fund, ageP: opt && opt.band ? undefined : be.ageDays, pricedW: r2(be.pricedMilli) / 1000,
      oldAge: oldAge, fifoCost: ol ? ol.cost : 0, fifoAge: ol ? ol.age : 0, fifoEven: ol ? ol.even : 0, incomplete: be.incomplete, reasons: be.reasons, est: be.est, ageBand: be.ageBand, fifoMode: POOL.mode,
      noPriceW: r2(Math.max(0, rm.weight - rm.pricedW) * 1000) / 1000, cost: r2(Number(rm.cost || 0)), over: over, srcIns: srcIns };
  });
  return out;
}
// 历史成交：对外出库/直发、已开结算或有售价的明细
function dealHistory(orders, spec, party, limit) {
  const k = specKey(spec);   // 2026-10-04 R6 Q1：按规格键配对（同 stockBySpec）
  const rows = [];
  (orders || []).filter(o => o && o.voided !== true && (o.mode === 'out' || o.mode === 'direct') && o.channel !== 'internal').forEach(o => {
    (o.items || []).forEach(it => {
      if (specKey(it.spec) !== k) return;
      const p = Number(it.salePrice || 0); if (!(p > 0)) return;
      rows.push({ date: String(o.date || ''), party: String(o.party || ''), price: p, weight: Number(it.weight || 0), settled: o.saleSettleStatus === 'settled' });
    });
  });
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const same = party ? rows.filter(r => r.party === party) : [];
  return { all: rows.slice(0, limit || 10), sameParty: same.slice(0, limit || 10) };
}
// 问770：最老一层有价剩余的先进先出保本（成本＝该层剩余成本÷剩余吨，库龄＝今天−入库日，保本＝成本＋0.45×库龄）；没有有价有日期的层返回 null。
function oldestLayerEven(layers, todayNo) {
  let best = null;
  (Array.isArray(layers) ? layers : []).forEach(l => {
    if (!(Number(l && l.leftMilli) > 0)) return;
    if (l.leftFen === null || l.leftFen === undefined || !Number.isSafeInteger(l.leftFen)) return;
    if (!l.date || !Number.isFinite(l.dayNo) || !Number.isFinite(todayNo)) return;
    if (!best || l.dayNo < best.dayNo) best = l;
  });
  if (!best) return null;
  const age = Math.max(0, todayNo - best.dayNo), cost = r2(best.leftFen * 10 / Number(best.leftMilli));
  return { cost: cost, age: age, even: r2(cost + HOLD * age), est: !!best.est, date: best.date };
}
// 建议报价区间：下沿不低于保本价；上沿参考近期同规格成交和挂牌走势。程序定数，模型只写理由。
function pricingAdvice(ctx) {
  const st = ctx.stock, hist = ctx.hist, band = ctx.band;
  const even = st && st.fifoEven > 0 ? st.fifoEven : 0;   // 问770：保本只按最老一批先进先出，不用在库均价
  const recent = (hist.sameParty.length ? hist.sameParty : hist.all).slice(0, 5).map(r => r.price);
  const recentAvg = recent.length ? mean(recent) : 0;
  const freight = Number(ctx.freight || 0);
  // 挂牌价走势：区间中值相对最新挂牌的变动，带到售价上
  const shift = band && band.enough ? ((band.low + band.high) / 2 - band.last) : 0;
  const ref = recentAvg > 0 ? recentAvg + shift : 0;
  const floor = even > 0 ? even + freight : 0;
  let low = Math.max(floor, ref > 0 ? ref - 20 : floor);
  let high = Math.max(low + 10, ref > 0 ? ref + 30 : (floor > 0 ? floor + 60 : 0));
  const flags = [];
  if (!even) flags.push('这个规格在库没有取得到价的批次，保本价算不出来');
  if (!recent.length) flags.push('没有这个规格的历史成交价可参考');
  if (st && st.age >= 30) flags.push('在库平均压了 ' + Math.round(st.age) + ' 天，资金成本在涨');
  if (band && band.enough && band.trend !== '震荡') flags.push('挂牌价' + band.trend);
  if (ctx.quote > 0 && floor > 0 && ctx.quote < floor) flags.push('报价 ' + fmtYuan(ctx.quote) + ' 低于保本价 ' + fmtYuan(floor));
  return {
    even: r2(even), freight, floor: r2(floor), recentAvg: r2(recentAvg), recentN: recent.length, shift: r2(shift),
    low: low > 0 ? r10(low) : 0, high: high > 0 ? r10(high) : 0,
    quote: Number(ctx.quote || 0), quoteGap: ctx.quote > 0 && floor > 0 ? r2(ctx.quote - floor) : null,
    flags
  };
}
// B3：在库按 ±Δ 元/吨 变动时的账面盈亏（相对当前挂牌折算的成本）和资金占用
function profitScenario(stock, prices, today, deltas) {
  const ds = deltas || [-200, -100, -50, 50, 100, 200];
  let tons = 0, occupied = 0, mark = 0;
  Object.keys(stock).forEach(k => {
    const s = stock[k];
    tons += s.bal;
    occupied += s.bal * s.avg + s.bal * HOLD * s.age;
    const now = priceOf(prices, k, today);
    mark += s.bal * (now > 0 ? now : s.avg);
  });
  return {
    tons: r2(tons), occupied: r2(occupied), markValue: r2(mark), markPnl: r2(mark - occupied),
    rows: ds.map(d => ({ delta: d, pnl: r2(mark + tons * d - occupied), change: r2(tons * d) }))
  };
}

// ---------- L4 审批风险（规则） ----------
function approveRisk(ctx) {
  const hits = [];
  (ctx.rows || []).forEach(r => {
    const st = ctx.stock[specKey(r.spec)];   // 2026-10-04 R6 Q1：同 stockBySpec 的桶键
    const q = Number(r.quotePrice || r.salePrice || 0);
    if (st && st.fifoEven > 0 && q > 0 && q < st.fifoEven) hits.push({ rule: 'below_even', text: r.spec + ' 报价 ' + fmtYuan(q) + ' 低于保本价 ' + fmtYuan(st.fifoEven) + '（每吨少 ' + fmtYuan(st.fifoEven - q) + '）' });
    const need = Number(r.weight || 0);
    if (!st || st.bal + 0.0005 < need) hits.push({ rule: 'short_stock', text: r.spec + ' 计划 ' + fmtTon(need) + ' 吨，在库只有 ' + fmtTon(st ? st.bal : 0) + ' 吨' });
  });
  if (ctx.fundLimit > 0) {
    const pct = ctx.fundUsed / ctx.fundLimit;
    if (pct >= 0.85) hits.push({ rule: 'fund_high', text: '预付额度已用 ' + Math.round(pct * 100) + '%' });
  }
  // 2026-09-26 审核 5ej ④ 76d：额度为 0（或负）而已经用了——也要提醒
  else if (typeof ctx.fundLimit === 'number' && ctx.fundUsed > 0.005) hits.push({ rule: 'fund_high', text: '预付额度 ' + fmtYuan(ctx.fundLimit) + ' 元，已用 ' + fmtYuan(ctx.fundUsed) + ' 元' });
  // 2026-09-26 Codex 第九轮 76：额度没读上（fundLimit 为 null）——照实提一句，不按 480 万算
  else if (ctx.fundLimit === null) hits.push({ rule: 'fund_down', text: '额度暂不可用' });
  if (ctx.unpaid && ctx.unpaid.n > 0) hits.push({ rule: 'unpaid', text: '该客户有 ' + ctx.unpaid.n + ' 张单未回款，合计 ' + fmtYuan(ctx.unpaid.amount) + ' 元' });
  if (ctx.uninvoiced && ctx.uninvoiced.n > 0) hits.push({ rule: 'uninvoiced', text: '该客户有 ' + ctx.uninvoiced.n + ' 张已结算单还没开销项票' });
  return hits;
}
// 问1196 H14：风险优先级（越小越先说）；同级保持原顺序
const RISK_RANK = { below_even: 0, short_stock: 1, fund_high: 2, unpaid: 3, uninvoiced: 4, fund_down: 5 };
function riskOrder(hits) {
  return (Array.isArray(hits) ? hits : []).map((h, i) => ({ h, i })).sort((a, b) => ((RISK_RANK[a.h.rule] === undefined ? 9 : RISK_RANK[a.h.rule]) - (RISK_RANK[b.h.rule] === undefined ? 9 : RISK_RANK[b.h.rule])) || a.i - b.i).map(x => x.h);
}
function customerExposure(orders, party) {
  const unpaid = { n: 0, amount: 0 }, uninvoiced = { n: 0 };
  (orders || []).filter(o => o && o.voided !== true && (o.mode === 'out' || o.mode === 'direct') && String(o.party || '') === party).forEach(o => {
    if (o.payStatus === 'unpaid') { unpaid.n++; unpaid.amount += Number(o.totalSale || 0); }
    if (o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced') uninvoiced.n++;
  });
  return { unpaid, uninvoiced };
}

// ---------- 进销存与毛利（与 pages/report/index.js 的 win() 同一算法，lab/d74 逐数比对）----------
// 2026-10-03 V1-2（C3）：出库成本改先进先出（shared/fifo.js 一份引擎，层是全公司一本账）；同日待定、此前无货、缺价、无售价的吨和收入同组移出列待核，
//   不进成本毛利（noAvgW 改装待核吨；gSale＝毛利口径的收入，毛利率按它算）。直发成本 = 当日指导价/结算价；售价取 saleAmount。
//   原「吨 × 截至区间末日的加权均价」停用；avgAsOf 留给还在用均价的老口径（看板不经这里）
// 2026-09-24 定价技术修正 25（Y32）：改引 kpi.js 镜像那一份（看板、经营报告、日报同一个函数）
function avgAsOf(live, prices, upto) { return require('./kpi.js').avgAsOf(live, prices, upto); }
// 2026-09-24 隔离复核 Q9（审核定）：avgFrom 给了就用它算加权均价——分公司领导 / 业务经理的单是按范围裁过的，里面没有入库单，
// 拿它算均价成本就是 0、毛利率 100%。进价内部共享：出库成本一律用全公司的加权均价
const fidOf = o => String((o && (o._id || o.code)) || '');
function bizWindow(orders, prices, a, b, filter, avgFrom) {
  const live = (orders || []).filter(o => o && !o.voided);
  const FP = require('./kpi.js').fifoPeriod(avgFrom || orders, prices, b), FR = FP.R, booking = FP.ready !== false;   // 2026-10-11 终审 P1-X2：FIFO 不可靠（ready:false）时不再退回合并口径，钱一律 null，AI 不据此给盈利结论
  const voidedCode = {}; (avgFrom || orders || []).forEach(o => { if (o && o.voided && o.code) voidedCode[o.code] = 1; });   // booking 不入账「更正指向已作废原单」的单，直发明细同样跳过
  // V1-2：层按全公司；2026-10-10 终审 P1-3：期间按 booking 归属、截到 b（同 kpi.periodKpi／周报），退不了才并回原单
  const okId = {}, dirId = {};   // dirId：范围内（orders 已按岗位裁过）直发单——引擎层按全公司建，直发行要按它挑出本范围的
  const r = { inW: 0, inAmt: 0, outW: 0, outSale: 0, outCost: 0, dW: 0, dSale: 0, dOkSale: 0, dCost: 0, estLines: 0, noAvgW: 0, pendSale: 0, byParty: {} };
  live.forEach(o => {
    const dt = String(o.date || ''); if (!dt || dt < a || dt > b) return;
    if (filter && !filter(o)) return;
    if (booking && o.correctsCode && voidedCode[o.correctsCode]) return;
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0), lc = lineCost(it, o.date, prices);
      if (o.mode !== 'out' && !lc.settled) r.estLines++;
      if (o.mode === 'in') { r.inW += w; r.inAmt += lc.amount; }
      else if (o.mode === 'out') {
        r.outW += w;
        okId[fidOf(o)] = 1;   // 出库成本循环后按先进先出取（只算在范围、过了 filter 的单）
      } else if (o.mode === 'direct') { dirId[fidOf(o)] = 1; if (!booking) { r.dW += w; r.dSale += Number(it.saleAmount || 0); r.dCost += lc.amount; } }   // booking 时直发走下面引擎直发行（F2-G）
      if (o.mode !== 'in') {
        const p = String(o.party || '未填');
        const x = r.byParty[p] || (r.byParty[p] = { w: 0, sale: 0 });
        x.w += w; x.sale += Number(it.saleAmount || 0);
      }
    });
  });
  if (!booking) {   // 2026-10-11 P1-X2：销售额、成本、毛利、毛利率、待核等依赖先进先出的数全部 null（不填 0）；入库额、吨数、直发、按客户的行销售额不依赖引擎，照给
    r.saleW = r.outW + r.dW;
    return Object.assign(r, { ready: false, code: FP.code, missing: FP.missing, outSale: null, outCost: null, sale: null, cost: null, gSale: null, gross: null, rate: null, pendSale: null, noAvgW: null });
  }
  const f = require('./kpi.js').fifoWin(FR, a, b, { pred: o => !!okId[fidOf(o)] });
  r.outCost = f.cogs; r.noAvgW = f.pendW; r.pendSale = f.pendSale;
  if (booking) r.outW = f.okW + f.pendW;   // 出库净吨取引擎同一组明细（更正负吨落在更正日）
  r.outSale = f.okSale + f.pendSale;   // 2026-10-10 终审 P1-3：出库销售额与计毛利收入、待核收入同一组引擎明细（销售额＝计毛利收入＋待核收入逐行成立）
  // 2026-10-11 F2-G：直发与出库同一引擎同一规则——有待核吨（无进价／无售价）的直发行整行移出计毛利收入与成本、吨记待核；待核收入进 pendSale 与 dSale（同看板 directSale、同 outSale 含待核）
  (FR.direct || []).forEach(X => {
    if (X.date < a || X.date > b) return;
    if (!X.src || !dirId[fidOf(X.src)]) return;   // 只算本范围已过 filter、窗口内、未作废链的直发单（引擎直发行是全公司的）
    r.dW += X.milli / 1000;
    if (X.pendMilli > 0) { r.noAvgW += Math.abs(X.milli) / 1000; r.pendSale += (X.okSaleFen + X.pendSaleFen) / 100; r.dSale += (X.okSaleFen + X.pendSaleFen) / 100; return; }
    r.dSale += X.okSaleFen / 100; r.dCost += X.okCogsFen / 100; r.dOkSale += X.okSaleFen / 100;
  });
  r.sale = r.outSale + r.dSale; r.cost = r.outCost + r.dCost; r.saleW = r.outW + r.dW;
  r.gSale = f.okSale + r.dOkSale; r.gross = r.gSale - r.cost;
  r.rate = r.gSale > 0 ? r.gross / r.gSale * 100 : null;
  // 2026-10-16 J10：每个数的来源单号（吨＝入库单／出库单直发单的吨，毛利＝同一批行的毛利分）；verifyBiz 另起一条路核对，核不过的数标待核、不出数
  r.trace = bizTrace(live, FR, a, b, filter, okId, dirId);
  return r;
}
// J10 来源单号：入库取原始单据逐单吨数；出库＋直发取引擎事件按单汇总（吨 milli、毛利分）。只带单号、_id、吨与毛利分，不带客户、价格
function bizTrace(live, FR, a, b, filter, okId, dirId) {
  const inM = {}, outM = {};
  live.forEach(o => {
    const dt = String(o.date || ''); if (!dt || dt < a || dt > b || (filter && !filter(o)) || o.mode !== 'in') return;
    const e = inM[o.code || o._id] || (inM[o.code || o._id] = { code: String(o.code || o._id), id: String(o._id || ''), milli: 0 });
    (o.items || []).forEach(it => { e.milli += Math.round(Number(it.weight || 0) * 1000); });
  });
  const take = (X, ok) => {
    if (X.date < a || X.date > b || !X.src || !ok[fidOf(X.src)]) return;
    const k = String(X.src.code || X.code || X.src._id), e = outM[k] || (outM[k] = { code: k, id: String(X.src._id || ''), milli: 0, grossFen: 0 });
    e.milli += X.milli;
    e.grossFen += X.okSaleFen - X.okCogsFen;
  };
  (FR.outs || []).forEach(X => take(X, okId));
  (FR.direct || []).forEach(X => take(X, dirId));
  const arr = m => Object.keys(m).sort().map(k => m[k]);
  return { in: arr(inM), out: arr(outM) };
}
// J10 核对：与上面取数不同的路——逐单回到原始单据，吨数按单据明细重加；毛利按逐单合计对总数。
//   返回 { hold: ['out'|'gross'|'in'...], bad: [{ k, code }] }；hold 里的数不许出数。
//   orders：本范围读到的原始单据（含直发）；r：bizWindow 结果。
function verifyBiz(r, orders) {
  const bad = [], hold = [];
  const t = r && r.trace; if (!t || r.ready === false) return { hold: [], bad: [] };
  const raw = {}; (orders || []).forEach(o => { if (o && !o.voided) { const k = String(o.code || o._id), w = (o.items || []).reduce((n, it) => n + Math.round(Math.abs(Number(it.weight || 0)) * 1000), 0); raw[k] = (raw[k] || 0) + w; } });
  const sumM = a => a.reduce((n, x) => n + x.milli, 0);
  t.in.forEach(x => { if (raw[x.code] !== x.milli) bad.push({ k: 'in', code: x.code }); });
  if (Math.round(r.inW * 1000) !== sumM(t.in)) bad.push({ k: 'in', code: '' });
  t.out.forEach(x => { if (x.milli > 0 && raw[x.code] !== undefined && raw[x.code] !== x.milli) bad.push({ k: 'out', code: x.code }); });
  if (Math.round(r.saleW * 1000) !== sumM(t.out)) bad.push({ k: 'out', code: '' });
  if (r.gross !== null && r.gross !== undefined && Math.round(r.gross * 100) !== t.out.reduce((n, x) => n + x.grossFen, 0)) bad.push({ k: 'gross', code: '' });
  bad.forEach(x => { if (hold.indexOf(x.k) < 0) hold.push(x.k); });
  if (hold.indexOf('out') >= 0 && hold.indexOf('gross') < 0) hold.push('gross');   // 出库的单对不上，毛利是从同一批单算的，一并待核
  return { hold, bad };
}

// ---------- 指标口径（写死，比赛材料直接引用） ----------
const METRICS = {
  a1: '车牌核对：分母 = 已核对的车次（aichecks 中 status 为 match/mismatch/unsure/unread 的记录数）；拦截次数 = status=mismatch 的记录数；unsure/unread 只提示，不计拦截。时间窗按记录的 at 字段。',
  a2: '单据识别准确率：分母 = 人工确认过的字段数（新旧两条路径同一张图、同一批字段）；分子 = 识别值与人工最终值一致的字段数。未经人工确认的识别不计。',
  b1: '价格预判命中率：分母 = 已到期的预判数（预判后第 horizon 个实际发布价已出现）；分子 = 该发布价落在 [low, high] 区间内的数。没发布价的日子不算样本，未到期的不计。',
  b2: '定价建议偏差：同一客户、同一规格，建议生成后 7 天内开出的销售结算价，与建议区间中值之差；没有成交的不计。',
  calls: '调用次数：ailogs 集合按 action 计数，ok=true 为成功；每人每天上限见 aiconfig.dailyLimit（默认 200）。',
  a1qa: '凭证质检：aichecks.qa 中每条提示计 1 次（模糊 blur、分辨率低 small、疑似无章 nostamp、无文字 notext），只提示不拦截。',
  l4: '审批风险提示：分母 = 生成过风险记录的计划数（aichecks type=risk）；有提示 = hits 非空的计划数。只提示，不影响审批。',
  assistant: '助手问答：ailogs 中 action=assistant 的记录；intent 字段记录识别出的意图，refused=true 为越权或不支持被拒。'
};

// ---------- 2026-10-15 G03 卖还是压 / G04 先处理哪个规格（纯计算；模型只解释，数全由程序算）----------
// 复用 G00：整规格保本价走 PLPL.layerBreakeven，剩余层来自 price.stockLayers（调用方传入 specs[k].layers），不另建第二套。
// 待审计划抢同一批成本：claims＝同规格待审／已锁定计划的吨数（按服务端提交顺序），先从剩余层的最老处扣掉，本次测算再接着往后取。
const G03_RANGE_LABEL = '挂牌价统计，不是成交预测';
const G04_LAYER_LABEL = '账面成本层，不是实物批次';
const G03_QUOTE_SRC = ['manual', 'plan', 'customer'];   // 有效报价来源：用户手给、计划里的报价、客户确认价；挂牌价／指导价只做区间，不算报价
function _fenToYuan(f) { return Math.round(f) / 100; }
function _layersAfterClaims(layers, claims) {
  const rest = (Array.isArray(layers) ? layers : []).filter(l => l && Number(l.leftMilli) > 0).map(l => ({ date: l.date, dayNo: l.dayNo, id: l.id, leftMilli: Number(l.leftMilli), leftFen: (l.leftFen === null || l.leftFen === undefined) ? null : l.leftFen, est: !!l.est }));
  (Array.isArray(claims) ? claims : []).forEach(t => {
    let need = Math.round(Number(t || 0) * 1000);
    for (let i = 0; i < rest.length && need > 0; i++) {
      const L = rest[i], take = Math.min(need, L.leftMilli);
      if (L.leftFen !== null) L.leftFen = Math.round(L.leftFen * (L.leftMilli - take) / L.leftMilli);   // 按比例扣成本（整数分）
      L.leftMilli -= take; need -= take;
    }
  });
  return rest.filter(l => l.leftMilli > 0);
}
function _wAge(layers, todayNo) {
  let m = 0, md = 0;
  layers.forEach(l => { if (Number.isFinite(l.dayNo) && Number.isFinite(todayNo)) { m += l.leftMilli; md += l.leftMilli * Math.max(0, todayNo - l.dayNo); } });
  return m > 0 ? md / m : 0;
}
function g04Band(days) { const d = Number(days) || 0; return d <= 30 ? '0–30 天' : d <= 60 ? '31–60 天' : d <= 90 ? '61–90 天' : '>90 天'; }
// 卖还是压：现在卖／压 30 天／压 60 天三列锁定盈亏。盈亏 ＝ （报价 − 先进先出成本 − 费用）× 吨 − 新增利息；新增利息 ＝ 吨 × 0.45 × 天数。
// inp: { tons, quote, quoteSource, layers, claims, feePerTon, fifoReady, pendingMilli, todayNo, unit, range:{low,high} }
//   缺报价（含来源不是 manual/plan/customer）、缺成本、先进先出没就绪、吨数取不出 → status:'unavailable'，不给任何盈亏数。
//   unit（分公司／科室领导）：问770 起不给——没有层级先进先出成本，也不再按整规格均价算盈亏（reasons: UNIT_NO_FIFO）。
function sellOrHold(inp) {
  const o = inp || {}, reasons = [];
  const range = o.range && Number(o.range.low) > 0 && Number(o.range.high) > 0 ? { low: Number(o.range.low), high: Number(o.range.high) } : null;
  const base = { rangeLabel: G03_RANGE_LABEL, range: range, unit: !!o.unit, tons: Number(o.tons) || 0 };
  const tonsM = Math.round((Number(o.tons) || 0) * 1000);
  let quote = Number(o.quote) > 0 && G03_QUOTE_SRC.indexOf(o.quoteSource) >= 0 ? Number(o.quote) : 0;
  if (!quote && o.allowMark === true && o.quoteSource === 'mark' && Number(o.quote) > 0) quote = Number(o.quote);   // 2026-10-16 G05：只有周报封存快照那条路（allowMark）认「封存日指导价估算」，别处挂牌／指导价仍不算报价
  if (!(tonsM > 0)) reasons.push('NO_TONS');
  if (!quote) reasons.push('NO_QUOTE');
  if (o.fifoReady !== true) reasons.push('FIFO_NOT_READY');
  if (Number(o.pendingMilli) > 0) reasons.push('PENDING');   // 订正待核／出库待核／超卖：层的剩余不确定，不给半截数（同 G00）
  const rest = _layersAfterClaims(o.layers, o.claims);
  let taken = [], needM = tonsM;
  if (tonsM > 0 && o.fifoReady === true) {
    for (let i = 0; i < rest.length && needM > 0; i++) {
      const L = rest[i], t = Math.min(needM, L.leftMilli);
      taken.push({ id: L.id, milli: t, fen: L.leftFen === null ? null : Math.round(L.leftFen * t / L.leftMilli), dayNo: L.dayNo });
      needM -= t;
    }
    if (needM > 0) reasons.push('SHORT_STOCK');
    if (!taken.length || taken.some(x => x.fen === null)) reasons.push('NO_COST');
  }
  const fail = () => Object.assign(base, { status: 'unavailable', label: '暂不可算', reasons: reasons.filter((x, i, a) => a.indexOf(x) === i), cases: [] });
  if (reasons.length) return fail();
  // 问770：成本只认先进先出（本次取走的层）；分公司／科室领导不给层级成本，也就不给按均价算的盈亏
  if (o.unit) { reasons.push('UNIT_NO_FIFO'); return fail(); }
  const costFen = taken.reduce((a, x) => a + x.fen, 0);
  const costPerTon = Math.round(costFen * 10 / tonsM * 100) / 100;
  const feeFen = Math.round((Number(o.feePerTon) || 0) * 100 * tonsM / 1000);
  const revFen = Math.round(quote * 100 * tonsM / 1000);
  const now = revFen - costFen - feeFen;
  const cases = [0, 30, 60].map(d => {
    const intFen = Math.round(tonsM * (Number(o.rateFen) > 0 ? Number(o.rateFen) : 45) * d / 1000);   // 0.45 元 = 45 分/吨/天；毫吨 → 吨
    return { days: d, interest: _fenToYuan(intFen), pnl: _fenToYuan(now - intFen) };
  });
  const out = Object.assign(base, { status: 'ok', reasons: [], quote: quote, quoteSource: o.quoteSource, feePerTon: Number(o.feePerTon) || 0, costPerTon: costPerTon, cases: cases });
  // 出处（点「出处 ›」展开）：公司级给本次取走的账面成本层（层号、单据、吨、进价）；分公司／科室级只给五个键的规格级投影，不带层、批号、入库日、进价
  out.sources = taken.map((x, i) => ({ no: i + 1, id: String(x.id || '').split('#')[0], tons: x.milli / 1000, price: Math.round(x.fen * 10 / x.milli * 100) / 100 }));
  out.fifoLine = costPerTon;                         // 先进先出成本线：本次取走的那几层的加权成本
  return out;
}
// 同规格待审／已锁定计划 → 吨数队列（锁定在前、待审在后，各按提交时间、_id；取不到提交时间 → orderOk:false，调用方按暂不可算处理）
// 问1299-10：book＝要取的账（缺省空＝自营，行为不变；账本视图里货主已抹掉的计划本就是空）
function claimsOf(plans, specK, keyFn, book) {
  const bk = String(book || '');
  const sk = keyFn || (x => x);
  const ct = x => { const t = x.createTime; const n = t instanceof Date ? t.getTime() : (t && typeof t === 'object' && t.getTime ? t.getTime() : (typeof t === 'string' ? Date.parse(t) : Number(t))); return isFinite(n) && n ? n : null; };
  const list = (plans || []).filter(p => p && (p.status === 'pending' || p.status === 'locked') && String(p.stockOwner || '') === bk && p.mode !== 'direct' && (p.rows || []).some(r => sk(r.spec) === specK && Number(r.weight) > 0));
  const orderOk = list.every(p => ct(p) !== null);
  list.sort((a, b) => ((a.status === 'locked' ? 0 : 1) - (b.status === 'locked' ? 0 : 1)) || ((ct(a) || 0) - (ct(b) || 0)) || (String(a._id) < String(b._id) ? -1 : String(a._id) > String(b._id) ? 1 : 0));
  const claims = [];
  list.forEach(p => (p.rows || []).forEach(r => { if (sk(r.spec) === specK && Number(r.weight) > 0) claims.push(Number(r.weight)); }));
  return { claims: claims, orderOk: orderOk };
}
// 先处理哪个规格：只给规格级建议（规格、建议吨、依据），不对闻喜库下取货指令，也不改实际先进先出出库分配。
//   有效报价 → 按「变现盈亏差 × 计划吨」从高到低排；无报价 → 只给库龄档和每日资金成本提醒，不给卖出结论，按每日利息从高到低排。
//   每日利息 ＝ 该规格扣除待审占用后的剩余吨 × 0.45。建议吨 ＝ 指定吨数 ‖ 库龄超过 30 天的吨 ‖ 最老一层，且不超过剩余吨。
//   full 视图可带层（价、吨）并标「账面成本层，不是实物批次」；unit 视图只有规格、取整吨、库龄档、每日利息。
// inp: { specs:[{ spec, layers, claims, tons, quote, quoteSource, feePerTon }], todayNo, unit, fifoReady }
function specPriority(inp) {
  const o = inp || {}, rows = [], skipped = [];
  (o.specs || []).forEach(sp => {
    const rest = _layersAfterClaims(sp.layers, sp.claims), remM = rest.reduce((a, l) => a + l.leftMilli, 0);
    if (o.fifoReady !== true) { skipped.push({ spec: sp.spec, reason: 'FIFO_NOT_READY' }); return; }
    if (Number(sp.pendingMilli) > 0) { skipped.push({ spec: sp.spec, reason: 'PENDING' }); return; }
    if (!(remM > 0)) { skipped.push({ spec: sp.spec, reason: 'NO_STOCK' }); return; }
    const age = _wAge(rest, o.todayNo), band = g04Band(age);
    const agedM = rest.filter(l => Number.isFinite(l.dayNo) && Number.isFinite(o.todayNo) && o.todayNo - l.dayNo > 30).reduce((a, l) => a + l.leftMilli, 0);
    let sugM = Number(sp.tons) > 0 ? Math.round(Number(sp.tons) * 1000) : (agedM > 0 ? agedM : rest[0].leftMilli);
    sugM = Math.min(sugM, remM);
    const tons = o.unit ? Math.round(sugM / 1000) : sugM / 1000;
    const dailyFen = Math.round(remM * 45 / 1000);
    const row = { spec: sp.spec, tons: tons, band: band, daily: Math.round(dailyFen / 10) / 10, dailyFen: dailyFen };
    let q = Number(sp.quote) > 0 && G03_QUOTE_SRC.indexOf(sp.quoteSource) >= 0 ? Number(sp.quote) : 0;
    if (!q && o.allowMark === true && sp.quoteSource === 'mark' && Number(sp.quote) > 0) q = Number(sp.quote);
    const fe = o.unit ? null : oldestLayerEven(rest, o.todayNo);   // 问770：变现盈亏差只按最老一批先进先出保本；分公司／科室领导没有，只给库龄档和每日利息
    if (q && fe && fe.even > 0) {
      row.basis = 'quote';
      row.gapPerTon = Math.round((q - (Number(sp.feePerTon) || 0) - fe.even) * 100) / 100;
      row.pnl = Math.round(row.gapPerTon * (sugM / 1000) * 100) / 100;
    } else row.basis = 'age';
    row._age = age;
    if (!o.unit) row.layers = rest.map((l, i) => ({ no: i + 1, id: String(l.id || '').split('#')[0], price: l.leftFen === null ? null : Math.round(l.leftFen * 10 / l.leftMilli * 100) / 100, tons: l.leftMilli / 1000 }));
    rows.push(row);
  });
  rows.sort((a, b) => (a.basis === b.basis ? 0 : a.basis === 'quote' ? -1 : 1) || (a.basis === 'quote' ? b.pnl - a.pnl : 0) || b.dailyFen - a.dailyFen || b._age - a._age);
  rows.forEach(r => { delete r._age; if (o.unit) { delete r.pnl; delete r.gapPerTon; delete r.dailyFen; } });
  return { status: rows.length ? 'ok' : 'unavailable', rows: rows, skipped: skipped, layerLabel: o.unit ? undefined : G04_LAYER_LABEL, unit: !!o.unit };
}

// 工作日历录到哪一年（价格走势提示用；日历只许取价那条链引用，故放在 core 里取）；一年都没录返回 0
function calMaxYear() {
  const H = require('./holiday.js'), ys = Object.keys(Object.assign({}, H.HOLIDAYS, H.WORKDAYS)).map(k => Number(k.slice(0, 4))).filter(Boolean);
  return ys.length ? Math.max.apply(null, ys) : 0;
}
module.exports = {
  calMaxYear,
  HOLD, r2, r10, ymdAdd, daysFrom,
  normPlate, loosePlate, isTrailer, comparePlate, PLATE_MIN_CONF,
  publishedSeries, priceBand, backtestBand,
  stockBySpec, dealHistory, pricingAdvice, profitScenario,
  approveRisk, riskOrder, customerExposure, fundUsed, millOf, METRICS, avgAsOf, bizWindow, verifyBiz,
  sellOrHold, specPriority, claimsOf, g04Band, G03_RANGE_LABEL, G04_LAYER_LABEL
};
