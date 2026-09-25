// AI 云函数的纯计算部分（2026-09-17）：不碰数据库、不调模型，lab 直接单测。
// 铁律：钱数、区间、命中与否一律在这里由程序算；大模型只拿这里的结果写解释，不许自己算数。
const { normSpec, priceOf, millOf, lineCost, fundUsed, HOLD_RATE } = require('./price.js');

const HOLD = typeof HOLD_RATE === 'number' ? HOLD_RATE : 0.45;   // 资金成本 元/吨/天，与 profit 页一致

// 2026-09-24 定价技术修正 31（Y03）：r2 改用镜像 price.js 正本（先消浮点尾巴再进位）
const r2 = require('./price.js').r2;
function r10(n) { return Math.round(Number(n || 0) / 10) * 10; }
function ymdAdd(ymd, n) {
  const t = new Date(String(ymd) + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function daysFrom(ymd, today) {
  const a = Date.parse(String(ymd) + 'T00:00:00Z'), b = Date.parse(String(today) + 'T00:00:00Z');
  return (a && b && b > a) ? Math.floor((b - a) / 86400000) : 0;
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

// ---------- B1 价格区间 ----------
// 只用「真正发布过价」的日子（生效日 = 当天、非周末），不补齐、不插值。
function publishedSeries(prices, spec, until) {
  const dia = Number((String(spec).match(/(\d+)/) || [])[1] || 0);
  const cat = /盘螺/.test(spec) ? '盘螺' : (/高线|线材/.test(spec) ? '高线' : '螺纹钢');
  const byDate = {};
  (prices || []).forEach(p => {
    if (Number(p.diameter) !== dia || String(p.category || '') !== cat) return;
    const d = String(p.date || '');
    if (!d || (until && d > until)) return;
    // 2026-09-25（d266b 漂日期查出）：只认工作日历上的工作日——补班的周末当天正常挂牌要算进来，法定节假日的镜像价不算（原来按周六日判，补班日的价被丢）
    if (require('./holiday.js').isWorkday(d) === false) return;
    const ct = p.createTime ? new Date(p.createTime).getTime() || 0 : 0;
    if (!byDate[d] || ct >= byDate[d].ct) byDate[d] = { d, v: Number(p.mill || 0), ct };
  });
  return Object.keys(byDate).sort().map(d => ({ date: d, mill: byDate[d].v })).filter(x => x.mill > 0);
}
function mean(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0; }
function stdev(a) { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); }
// horizon：往后看几个「发布日」；区间取约 80%（±1.28σ√h），σ 取相邻两期变动的标准差
function priceBand(prices, spec, asOf, horizon) {
  const h = Math.max(1, Math.min(10, Number(horizon) || 5));
  const s = publishedSeries(prices, spec, asOf);
  if (s.length < 3) return { spec, asOf, n: s.length, enough: false };
  const v = s.map(x => x.mill);
  const diffs = v.slice(1).map((x, i) => x - v[i]);
  const last = v[v.length - 1];
  const ma = k => mean(v.slice(-k));
  const recent = diffs.slice(-10);
  const drift = mean(recent);
  const sigma = Math.max(stdev(recent), 10);   // 挂牌价常连着几天不动，σ 给个下限，免得区间缩成一个点
  const mid = last + drift * h;
  const half = 1.28 * sigma * Math.sqrt(h);
  const trend = drift > 5 ? '偏涨' : (drift < -5 ? '偏跌' : '震荡');
  return {
    spec: normSpec(spec), asOf, enough: true, n: s.length, horizon: h,
    from: s[0].date, lastDate: s[s.length - 1].date, last,
    ma5: r2(ma(5)), ma20: r2(ma(20)),
    chg5: v.length > 5 ? last - v[v.length - 6] : last - v[0],
    chg20: v.length > 20 ? last - v[v.length - 21] : last - v[0],
    drift: r2(drift), sigma: r2(sigma),
    low: r10(mid - half), high: r10(mid + half), trend
  };
}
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
function stockBySpec(orders, prices, today) {
  const REM = require('./price.js').stockRemain(orders || [], prices);   // 2026-09-25 审核 5g-7：取价正本
  const map = {};
  (orders || []).filter(o => o && o.voided !== true).forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;
    (o.items || []).forEach(it => {
      // 2026-09-24 定价技术修正 26（Y20）：负吨订正笔算入——出库侧负数把出库吨冲回；入库侧负数当成从在库里扣掉（同 FIFO 先扣早的）
      const w = Number(it.weight || 0); if (!w) return;
      const k = normSpec(it.spec);
      if (!map[k]) map[k] = { spec: k, ins: [], outW: 0 };
      if (o.mode === 'in' && w < 0) map[k].outW += -w;
      else if (o.mode === 'in') map[k].ins.push({ date: String(o.date || ''), weight: w, unitP: Number(lineCost(it, o.date, prices).price || 0) });
      else map[k].outW += w;
    });
  });
  const out = {};
  Object.keys(map).forEach(k => {
    const g = map[k];
    g.ins.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let left = Math.max(0, g.outW), bal = 0, ageW = 0, priced = 0, pricedW = 0;   // 2026-09-24 定价技术修正 26：订正冲回多于出库时不许扣成负
    g.ins.forEach(b => {
      const take = Math.min(left, b.weight); left -= take;
      const remain = b.weight - take;
      if (remain > 0.0005) {
        bal += remain; ageW += remain * daysFrom(b.date, today);
        if (b.unitP > 0) { priced += remain * b.unitP; pricedW += remain; }
      }
    });
    if (bal <= 0.0005) return;
    // 2026-09-25 审核 5g-7：在库吨、均价引取价正本 stockRemain 的加权口径（和看板、库存页同一个数）；先进先出只用来算库龄
    const rm = REM[k] || { weight: 0, cost: 0, pricedW: 0 };
    const avg = rm.pricedW > 0 ? rm.cost / rm.pricedW : 0;
    const age = ageW / bal;
    out[k] = { spec: k, bal: rm.weight, avg: r2(avg), age: r2(age), even: avg > 0 ? r2(avg + HOLD * age) : 0, noPriceW: r2(Math.max(0, rm.weight - rm.pricedW) * 1000) / 1000 };
  });
  return out;
}
// 历史成交：对外出库/直发、已开结算或有售价的明细
function dealHistory(orders, spec, party, limit) {
  const k = normSpec(spec);
  const rows = [];
  (orders || []).filter(o => o && o.voided !== true && (o.mode === 'out' || o.mode === 'direct') && o.channel !== 'internal').forEach(o => {
    (o.items || []).forEach(it => {
      if (normSpec(it.spec) !== k) return;
      const p = Number(it.salePrice || 0); if (!(p > 0)) return;
      rows.push({ date: String(o.date || ''), party: String(o.party || ''), price: p, weight: Number(it.weight || 0), settled: o.saleSettleStatus === 'settled' });
    });
  });
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const same = party ? rows.filter(r => r.party === party) : [];
  return { all: rows.slice(0, limit || 10), sameParty: same.slice(0, limit || 10) };
}
// 建议报价区间：下沿不低于保本价；上沿参考近期同规格成交和挂牌走势。程序定数，模型只写理由。
function pricingAdvice(ctx) {
  const st = ctx.stock, hist = ctx.hist, band = ctx.band;
  const even = st && st.even > 0 ? st.even : 0;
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
  if (st && st.noPriceW > 0) flags.push(st.noPriceW + ' 吨暂无进价，保本价只按有价部分算');
  if (!recent.length) flags.push('没有这个规格的历史成交价可参考');
  if (st && st.age >= 30) flags.push('在库平均压了 ' + Math.round(st.age) + ' 天，资金成本在涨');
  if (band && band.enough && band.trend !== '震荡') flags.push('挂牌价' + band.trend);
  if (ctx.quote > 0 && floor > 0 && ctx.quote < floor) flags.push('报价 ' + ctx.quote + ' 低于保本价 ' + r2(floor));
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
    const st = ctx.stock[normSpec(r.spec)];
    const q = Number(r.quotePrice || r.salePrice || 0);
    if (st && st.even > 0 && q > 0 && q < st.even) hits.push({ rule: 'below_even', text: r.spec + ' 报价 ' + q + ' 低于保本价 ' + st.even + '（每吨少 ' + r2(st.even - q) + '）' });
    const need = Number(r.weight || 0);
    if (!st || st.bal + 0.0005 < need) hits.push({ rule: 'short_stock', text: r.spec + ' 计划 ' + need + ' 吨，在库只有 ' + (st ? st.bal : 0) + ' 吨' });
  });
  if (ctx.fundLimit > 0) {
    const pct = ctx.fundUsed / ctx.fundLimit;
    if (pct >= 0.85) hits.push({ rule: 'fund_high', text: '预付额度已用 ' + Math.round(pct * 100) + '%' });
  }
  if (ctx.unpaid && ctx.unpaid.n > 0) hits.push({ rule: 'unpaid', text: '该客户有 ' + ctx.unpaid.n + ' 张单未回款，合计 ' + r2(ctx.unpaid.amount) + ' 元' });
  if (ctx.uninvoiced && ctx.uninvoiced.n > 0) hits.push({ rule: 'uninvoiced', text: '该客户有 ' + ctx.uninvoiced.n + ' 张已结算单还没开销项票' });
  return hits;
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
// 出库成本 = 吨 × 截至区间末日的加权均价（只算取到价的入库吨）；直发成本 = 当日指导价/结算价；售价取 saleAmount。
// 2026-09-24 定价技术修正 25（Y32）：改引 kpi.js 镜像那一份（看板、经营报告、日报同一个函数）
function avgAsOf(live, prices, upto) { return require('./kpi.js').avgAsOf(live, prices, upto); }
// 2026-09-24 隔离复核 Q9（审核定）：avgFrom 给了就用它算加权均价——分公司领导 / 业务经理的单是按范围裁过的，里面没有入库单，
// 拿它算均价成本就是 0、毛利率 100%。进价内部共享：出库成本一律用全公司的加权均价
function bizWindow(orders, prices, a, b, filter, avgFrom) {
  const live = (orders || []).filter(o => o && !o.voided);
  const avg = avgAsOf(avgFrom ? avgFrom.filter(o => o && !o.voided) : live, prices, b);
  const r = { inW: 0, inAmt: 0, outW: 0, outSale: 0, outCost: 0, dW: 0, dSale: 0, dCost: 0, estLines: 0, noAvgW: 0, byParty: {} };
  live.forEach(o => {
    const dt = String(o.date || ''); if (!dt || dt < a || dt > b) return;
    if (filter && !filter(o)) return;
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0), k = normSpec(it.spec), lc = lineCost(it, o.date, prices);
      if (o.mode !== 'out' && !lc.settled) r.estLines++;
      if (o.mode === 'in') { r.inW += w; r.inAmt += lc.amount; }
      else if (o.mode === 'out') {
        r.outW += w; r.outSale += Number(it.saleAmount || 0);
        if (!(avg[k] > 0)) r.noAvgW += w;
        r.outCost += w * (avg[k] || 0);
      } else if (o.mode === 'direct') { r.dW += w; r.dSale += Number(it.saleAmount || 0); r.dCost += lc.amount; }
      if (o.mode !== 'in') {
        const p = String(o.party || '未填');
        const x = r.byParty[p] || (r.byParty[p] = { w: 0, sale: 0 });
        x.w += w; x.sale += Number(it.saleAmount || 0);
      }
    });
  });
  r.sale = r.outSale + r.dSale; r.cost = r.outCost + r.dCost; r.gross = r.sale - r.cost; r.saleW = r.outW + r.dW;
  r.rate = r.sale > 0 ? r.gross / r.sale * 100 : null;
  return r;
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

module.exports = {
  HOLD, r2, r10, ymdAdd, daysFrom,
  normPlate, loosePlate, isTrailer, comparePlate, PLATE_MIN_CONF,
  publishedSeries, priceBand, backtestBand,
  stockBySpec, dealHistory, pricingAdvice, profitScenario,
  approveRisk, customerExposure, fundUsed, millOf, METRICS, avgAsOf, bizWindow
};
