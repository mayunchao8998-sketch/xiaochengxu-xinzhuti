// 生成文件，禁止手改：正本 cloudfunctions/ai/remind_trend.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 35aa5dac9f49a7153699c0e052c229c951697417524f75c614ca524371c7917c
// 2026-10-16 G22～G29 盈利提醒（客户与趋势类）：压价排行 / 亏损客户 / 老客户流失 / 额度快用满 / 毛利率下滑拆原因 / 进销失衡 / 改单作废掉的利润。
// ★ 与 cloudfunctions/api/remind_trend.js 逐字一致（api 在周报封存时算事实 facts，ai 读封存快照＋实时订单按领导配置的门槛出提醒 serve）。只 require 同目录 bjday / custname / speckey，不碰云库。
// ★ 账本仍是先进先出，不改任何账；封存事实全部来自 api/weeklyreport.js 同一份 FIFO 窗口（windowOf），本文件只做汇总与规则。
// ★ 先款后货：没有欠款／未回款类提醒（G22 只比成交价）。金额由系统算，读不到写「暂不可用」，不编。门槛默认值见 DEFAULTS，领导可在配置 cfg.remindTrend 里改（resolveTh 校验，坏值回默认）。
'use strict';
const { bjDay, bjDayNo, addDays, ymdOk } = require('./bjday.js');
const CN = require('./custname.js');
const { specKey } = require('./speckey.js');

const VER = 'g22-1';
const DEFAULTS = Object.freeze({
  undercutMinTrades: 3,        // G22 至少几笔成交才进排行
  undercutMinGapFen: 2000,     // G22 比平均成交价低多少（分/吨）才提醒，默认 20 元
  lossMinTrades: 3,            // G23 近 90 天至少几笔成交
  lossLowPerTonFen: 0,         // G23 毛利很低的线（分/吨）；0＝只报为负的
  staleDays: 30,               // G24 多少天没下单（默认 30）
  staleMinOrders: 3,           // G24 老客户＝至少几个下单日
  staleFactor: 2,              // G24 且超过平时间隔的几倍
  creditUsedPct: 85,           // G25 额度已用到百分之几提醒
  marginDropPoints: 1.0,       // G27 毛利率降几个点算下滑
  flowRatio: 1.3,              // G28 进货吨 ÷ 出货吨 达到几倍
  flowMinNetTons: 50,          // G28 净增至少几吨
  voidMinCount: 3,             // G29 本期作废几单起提醒
  unbilledMinCount: 1,         // G26 已出库未开票几单起提醒
  perDayMax: 3                 // 主动提醒每人每天上限
});
// 门槛统一存 aiconfig/CONFIG.remind（与 G15～G20 同一份，qRemindCfg／setRemindCfg 读写，仅公司领导与运维可改）；本组 key 带 g22_ 前缀；唯二例外是 G10 配置页已定名的 creditUsedPct（%）与 marginDropPt（个点）
// [内部名, 最小, 最大, 换算倍数]；超范围、非数字一律回默认值
const CFG_KEYS = Object.freeze({
  g22_undercutTrades: ['undercutMinTrades', 1, 50, 1],
  g22_undercutGapYuan: ['undercutMinGapFen', 0, 10000, 100],
  g22_lossTrades: ['lossMinTrades', 1, 50, 1],
  g22_lossLowPerTonYuan: ['lossLowPerTonFen', 0, 1000, 100],
  g22_staleDays: ['staleDays', 7, 365, 1],
  g22_staleOrders: ['staleMinOrders', 2, 50, 1],
  g22_staleFactor: ['staleFactor', 1, 20, 1],
  creditUsedPct: ['creditUsedPct', 1, 100, 1],
  marginDropPt: ['marginDropPoints', 0.1, 50, 1],
  g22_flowRatio: ['flowRatio', 1, 10, 1],
  g22_flowNetTons: ['flowMinNetTons', 1, 10000, 1],
  g22_voidCount: ['voidMinCount', 1, 100, 1],
  g22_unbilledCount: ['unbilledMinCount', 1, 100, 1],
  g22_perDayMax: ['perDayMax', 1, 3, 1]
});
function resolveTh(cfg) {
  const o = Object.assign({}, DEFAULTS), c = cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {};
  Object.keys(CFG_KEYS).forEach(k => {
    const m = CFG_KEYS[k], v = c[k];
    if (typeof v === 'number' && isFinite(v) && v >= m[1] && v <= m[2]) o[m[0]] = Math.round(v * m[3] * 1000) / 1000;
  });
  return o;
}

const r0 = n => Math.round(n);
// 问160-续：元一律两位小数加千分位（money 吃「元」，可带小数；调用处传 分/100，不再先取整）
const grp = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const money = n => { const p = Math.abs(n).toFixed(2).split('.'); return grp(p[0]) + '.' + p[1]; };
const sgn = n => (n < 0 ? '-' : '') + money(n);
const yuanOf = fen => r0(fen / 100);
const isInt = n => Number.isSafeInteger(n);
function top(arr, n, f) { return arr.slice().sort(f).slice(0, n); }
function tonsText(milli) { return (milli / 1000).toFixed(3); }   // 吨 3 位
function wanText(fen) { return (fen < 0 ? '-' : '') + (Math.abs(fen) / 1000000).toFixed(3); }   // 万元 3 位

// ---------------- 封存事实（api 周报 build 调用）----------------
function custAgg(win) {
  const m = Object.create(null);
  Object.keys(win.managers || {}).forEach(id => (win.managers[id].customers || []).forEach(c => {
    const x = m[c.customerName] || (m[c.customerName] = { name: c.customerName, qtyMilli: 0, saleFen: 0, grossFen: 0 });
    x.qtyMilli += c.quantityMilli; x.saleFen += c.saleFen; x.grossFen += c.grossFen;
  }));
  return Object.keys(m).map(k => m[k]);
}
function tradeCount(orders, a, b) {
  const m = Object.create(null);
  (orders || []).forEach(o => {
    if (!o || o.voided === true || o.stockOwner || (o.mode !== 'out' && o.mode !== 'direct')) return;
    const d = String(o.date || ''); if (!ymdOk(d) || d < a || d > b) return;
    const n = CN.custOf(o); m[n] = (m[n] || 0) + 1;
  });
  return m;
}
function weightMilli(o) {
  let w = 0;
  (o.items || []).forEach(i => { const v = Number(i && i.weight); if (!isFinite(v)) throw Error('BAD_WEIGHT'); w += Math.round(v * 1000); });
  return w;
}
// a：{ end, start, current, previous, w90, orders, invComparison }
function facts(a) {
  const out = { ver: VER, status: 'ok', cutoff: a.end, start: a.start };
  const sec = (k, f) => { try { out[k] = f(); } catch (e) { out[k] = { status: 'unavailable', reason: String(e && e.message || 'FAIL') }; } };
  sec('g22', () => {
    const tc = tradeCount(a.orders, a.start, a.end);
    const rows = custAgg(a.current).filter(c => c.qtyMilli > 0).map(c => ({ name: c.name, qtyMilli: c.qtyMilli, saleFen: c.saleFen, trades: tc[c.name] || 0 }));
    return { status: 'ok', rows: top(rows, 200, (x, y) => y.qtyMilli - x.qtyMilli), trades: Object.keys(tc).reduce((n, k) => n + tc[k], 0) };
  });
  sec('g23', () => {
    const s = addDays(a.end, -89), tc = tradeCount(a.orders, s, a.end);
    const rows = custAgg(a.w90).filter(c => c.qtyMilli > 0).map(c => ({ name: c.name, qtyMilli: c.qtyMilli, saleFen: c.saleFen, grossFen: c.grossFen, trades: tc[c.name] || 0 }));
    return { status: 'ok', from: s, rows: top(rows, 300, (x, y) => x.grossFen - y.grossFen) };
  });
  sec('g27', () => {
    const c = a.current.summary, p = a.previous && a.previous.summary;
    if (!p) return { status: 'unavailable', reason: 'NO_COMPARE' };
    const pk = Object.create(null); Object.keys(a.previous.specs).forEach(k => { pk[k] = a.previous.specs[k]; });
    const ks = Object.keys(a.current.specs).concat(Object.keys(pk).filter(k => !a.current.specs[k]));
    const specs = ks.map(k => { const x = a.current.specs[k] || {}, y = pk[k] || {}; return { k, s: x.saleFen || 0, g: x.grossFen || 0, q: x.quantityMilli || 0, s0: y.saleFen || 0, g0: y.grossFen || 0, q0: y.quantityMilli || 0 }; });
    return { status: 'ok', cur: { saleFen: c.saleFen, grossFen: c.grossFen, fundingFen: c.fundingFen }, prev: { saleFen: p.saleFen, grossFen: p.grossFen, fundingFen: p.fundingFen }, specs };
  });
  sec('g28', () => {
    let inM = 0, outM = 0;
    (a.orders || []).forEach(o => {
      if (!o || o.voided === true || o.stockOwner) return;
      const d = String(o.date || ''); if (!ymdOk(d) || d < a.start || d > a.end) return;
      if (o.mode === 'in') inM += weightMilli(o); else if (o.mode === 'out' || o.mode === 'direct') outM += weightMilli(o);
    });
    const ic = a.invComparison;
    return { status: 'ok', inMilli: inM, outMilli: outM, bookDeltaFen: ic && isInt(ic.bookValueFen) ? ic.bookValueFen : null };
  });
  sec('g29', () => {
    const rows = []; let na = 0;
    (a.orders || []).forEach(o => {
      if (!o || o.voided !== true || o.stockOwner || o.voidKind === 'oversold' || (o.mode !== 'out' && o.mode !== 'direct')) return;
      const vd = bjDay(o.voidTime); if (!vd || vd < a.start || vd > a.end) return;
      (o.items || []).forEach(it => {
        const w = Math.round(Number(it && it.weight) * 1000), sp = a.current.specs[specKey(it.spec)];
        if (!isFinite(w) || w <= 0) return;
        const per = sp && isInt(sp.grossFenPerTon === null || sp.grossFenPerTon === undefined ? NaN : r0(sp.grossFenPerTon)) ? r0(sp.grossFenPerTon) : null;
        if (per === null) { na++; return; }
        rows.push({ code: String(o.code || ''), milli: w, perTonFen: per });
      });
    });
    const codes = Object.create(null); rows.forEach(r => { codes[r.code] = 1; });
    rows.sort((x, y) => (x.code < y.code ? -1 : x.code > y.code ? 1 : 0));
    return { status: 'ok', rows: rows.slice(0, 300), unavailableLines: na, orders: Object.keys(codes).length };
  });
  return out;
}

// G24 实时事实（每个领导打开时按当天订单算；不进封存）
function cadenceFacts(orders, today, book) {   // 问1297-12：book 显式（集采分公司／物资贸易总部）只取该账的成交；不传＝自营（跳过寄存单），老行为不变
  const m = Object.create(null);
  (orders || []).forEach(o => {
    if (!o || o.voided === true || (typeof book === 'string' ? String(o.stockOwner || '') !== book : o.stockOwner) || (o.mode !== 'out' && o.mode !== 'direct')) return;
    const d = String(o.date || ''); if (!ymdOk(d) || d > today) return;
    const n = CN.custOf(o), x = m[n] || (m[n] = { name: n, days: Object.create(null), codeOf: Object.create(null) });
    x.days[d] = 1; if (!x.codeOf[d]) x.codeOf[d] = String(o.code || '');
  });
  return Object.keys(m).map(n => {
    const ds = Object.keys(m[n].days).sort(), gaps = [];
    for (let i = 1; i < ds.length; i++) gaps.push(bjDayNo(ds[i]) - bjDayNo(ds[i - 1]));
    gaps.sort((p, q) => p - q);
    return { name: n, n: ds.length, last: ds[ds.length - 1], lastCode: m[n].codeOf[ds[ds.length - 1]], typical: gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : null };
  });
}

// ---------------- 规则（读时按门槛）----------------
function g22(f, th) {
  if (!f || f.status !== 'ok') return { status: 'unavailable', reason: f && f.reason || 'NO_FACTS' };
  const tq = f.rows.reduce((n, c) => n + c.qtyMilli, 0), ts = f.rows.reduce((n, c) => n + c.saleFen, 0);
  if (!(tq > 0)) return { status: 'unavailable', reason: 'NO_TRADES' };
  const avg = ts * 1000 / tq;
  const rows = f.rows.filter(c => c.trades >= th.undercutMinTrades).map(c => {
    const per = c.saleFen * 1000 / c.qtyMilli, gap = avg - per;
    return { name: c.name, gapFen: gap, gapYuan: r0(gap / 100), trades: c.trades, giveFen: gap * c.qtyMilli / 1000 };
  }).filter(c => c.gapFen > 0).sort((x, y) => y.gapFen - x.gapFen).slice(0, 3);
  const worst = rows[0] || null;
  const hit = !!worst && worst.gapFen >= th.undercutMinGapFen;
  return { status: 'ok', rows, trades: f.trades, maxGapYuan: worst ? worst.gapYuan : 0, hit,
    alert: hit ? { title: worst.name + ' 压价最狠，让利最多', cells: [{ k: '低于平均成交价（元/吨）', v: money(worst.gapFen / 100) }, { k: '成交（笔）', v: String(worst.trades) }, { k: '让利合计（元）', v: money(worst.giveFen / 100), hot: true }], source: '本周成交 ' + f.trades + ' 笔', action: '看客户' } : null };
}
function g23(f, th) {
  if (!f || f.status !== 'ok') return { status: 'unavailable', reason: f && f.reason || 'NO_FACTS' };
  const bad = f.rows.filter(c => c.trades >= th.lossMinTrades && (c.grossFen < 0 || (th.lossLowPerTonFen > 0 && c.grossFen * 1000 / c.qtyMilli < th.lossLowPerTonFen)));
  const rows = f.rows.filter(c => c.trades >= th.lossMinTrades).slice(0, 3).map(c => ({ name: c.name, grossYuan: yuanOf(c.grossFen), grossFen: c.grossFen }));
  const neg = bad.filter(c => c.grossFen < 0), sum = bad.reduce((n, c) => n + yuanOf(c.grossFen), 0);
  const w = bad.slice().sort((x, y) => x.grossFen - y.grossFen)[0] || null;
  return { status: 'ok', rows, hit: bad.length > 0, count: bad.length, negCount: neg.length, sumYuan: sum,
    block: bad.length ? { title: bad.length + ' 个客户近 90 天毛利' + (neg.length === bad.length ? '为负' : '为负或很低'), cells: [{ k: '客户（家）', v: String(bad.length), hot: true }, { k: '合计（元）', v: sgn(bad.reduce((n, c) => n + c.grossFen, 0) / 100), hot: true }], source: '成交 近 90 天', action: '看客户' } : null,
    card: w ? { id: 'G23', mag: Math.abs(Math.round(w.grossFen)), key: 'G23|' + w.name, title: w.name + ' 近 90 天累计毛利' + (w.grossFen < 0 ? '为负' : '很低'), cells: [{ k: '累计毛利（元）', v: sgn(w.grossFen / 100), hot: true }, { k: '成交（笔）', v: String(w.trades) }, { k: '吨数（吨）', v: tonsText(w.qtyMilli) }], source: '成交 近 90 天 · 先进先出', action: '看客户' } : null };
}
function g24(rows, g23f, today, th) {
  if (!Array.isArray(rows)) return { status: 'unavailable', reason: 'NO_ORDERS' };
  const nowNo = bjDayNo(today), g90 = Object.create(null);
  if (g23f && g23f.status === 'ok') g23f.rows.forEach(c => { g90[c.name] = c.grossFen; });
  const hits = rows.filter(c => c.n >= th.staleMinOrders && c.typical !== null).map(c => ({ c, since: nowNo - bjDayNo(c.last) }))
    .filter(x => x.since >= th.staleDays && x.since > x.c.typical * th.staleFactor).sort((x, y) => y.since - x.since);
  const cards = hits.slice(0, 3).map(x => ({ id: 'G24', mag: g90[x.c.name] === undefined ? 0 : Math.abs(Math.round(g90[x.c.name])), key: 'G24|' + x.c.name, title: x.c.name + ' 好久没下单了',
    cells: [{ k: '上次下单（天前）', v: String(x.since), hot: true }, { k: '往常间隔（天）', v: String(Math.max(1, x.c.typical)) }, { k: '近 90 天毛利（元）', v: g90[x.c.name] === undefined ? '暂不可用' : sgn(g90[x.c.name] / 100) }],
    source: x.c.lastCode ? '成交记录 ' + x.c.lastCode : '成交记录', action: '看客户' }));
  return { status: 'ok', count: hits.length, cards };
}
// list：[{ name, prepaidFen, occupiedFen, state }]（state 取 custcredit.summarize 的 ok／none／unknown）
function g25(list, th) {
  if (!Array.isArray(list)) return { status: 'unavailable', reason: 'NO_CREDIT' };
  const cards = list.filter(c => c && c.state === 'ok' && c.prepaidFen > 0 && c.occupiedFen / c.prepaidFen * 100 >= th.creditUsedPct)
    .sort((x, y) => y.occupiedFen / y.prepaidFen - x.occupiedFen / x.prepaidFen).slice(0, 3)
    .map(c => ({ id: 'G25', key: 'G25|' + c.name, title: c.name + ' 预付额度快用满了',
      cells: [{ k: '额度（万元）', v: wanText(c.prepaidFen) }, { k: '已用（万元）', v: wanText(c.occupiedFen) }, { k: '剩余（万元）', v: wanText(c.prepaidFen - c.occupiedFen), hot: true }, { k: '已用（%）', v: String(r0(c.occupiedFen / c.prepaidFen * 100)), hot: true }],
      source: '额度台账 · 今日', action: '看额度', fen: { prepaid: c.prepaidFen, occupied: c.occupiedFen } }));   // 问141-02：审批页提醒条要万元三位小数，卡上的文字只有一位，随卡带分（同一口径，不另算）
  return { status: 'ok', count: cards.length, cards };
}
// 2026-10-16 审核定标准分解（元）：毛利（扣压库利息后）变化 = 销量 + 价差 + 结构 + 压库利息，四项相加恒等于总变化。
//   销量 = （本期总吨 − 上期总吨）× 上期每吨毛利；价差 = 两期都卖的规格 Σ 本期吨 ×（本期每吨毛利 − 上期每吨毛利）；结构 = 毛利变化（扣利息前）减去销量、价差后的其余；压库利息 = −（本期利息 − 上期利息）。
function rateParts(f) {
  const Sc = f.cur.saleFen, Sp = f.prev.saleFen;
  if (!(Sc > 0) || !(Sp > 0)) return null;
  const Qc = f.specs.reduce((n, x) => n + (x.q || 0), 0), Qp = f.specs.reduce((n, x) => n + (x.q0 || 0), 0);
  if (!(Qc > 0) || !(Qp > 0)) return null;
  const gptP = f.prev.grossFen / Qp;   // 分/（吨×1000）
  let price = 0;
  f.specs.forEach(x => { if (x.q > 0 && x.q0 > 0) price += x.q * (x.g / x.q - x.g0 / x.q0); });
  const vol = (Qc - Qp) * gptP, dGross = f.cur.grossFen - f.prev.grossFen, mix = dGross - vol - price, fund = -(f.cur.fundingFen - f.prev.fundingFen);
  const curRate = (f.cur.grossFen - f.cur.fundingFen) / Sc * 100, prevRate = (f.prev.grossFen - f.prev.fundingFen) / Sp * 100;
  return { curRate, prevRate, sc: Sc, sp: Sp, total: curRate - prevRate, totalFen: dGross + fund, parts: { price, volume: vol, mix, funding: fund } };
}
function g27(f, th) {
  if (!f || f.status !== 'ok') return { status: 'unavailable', reason: f && f.reason || 'NO_FACTS' };
  if (!f.cur || !f.prev) return { status: 'unavailable', reason: 'NO_PREV' };   // 读不到上周：暂不可用，不编
  const p = rateParts(f);
  if (!p) return { status: 'unavailable', reason: 'NO_SALES' };
  const d = Math.round(p.total * 10) / 10, hit = p.total <= -th.marginDropPoints;
  const t = x => (Math.round(x * 10) / 10), yuan = x => Math.round(x / 100);
  const parts = [['价差', p.parts.price], ['销量', p.parts.volume], ['结构', p.parts.mix], ['压库利息', p.parts.funding]].map(x => ({ k: x[0], yuan: yuan(x[1]) }));
  const totalYuan = yuan(p.totalFen);
  const diff = totalYuan - parts.reduce((n, x) => n + x.yuan, 0);   // 逐项取整后差几元，补到绝对值最大项，合计才等于总变化
  if (diff) { let q = 0; parts.forEach((x, i) => { if (Math.abs(x.yuan) > Math.abs(parts[q].yuan)) q = i; }); parts[q].yuan += diff; }
  // 上屏按「点」拆：本期毛利率−上期毛利率 = Σ各项毛利变化÷本期销售额 −上期毛利率×销售额变化÷本期销售额（恒等式）；后一项并入销量。四项逐项取到 0.1 点，差额补到绝对值最大项，相加＝变化点数
  const pr = p.parts, rawPts = [pr.price / p.sc * 100, pr.volume / p.sc * 100 - p.prevRate * (p.sc - p.sp) / p.sc, pr.mix / p.sc * 100, pr.funding / p.sc * 100];
  const tn = rawPts.map(x => Math.round(x * 10)), want = Math.round(p.total * 10), gap = want - tn.reduce((n, x) => n + x, 0);
  if (gap) { let q = 0; tn.forEach((x, i) => { if (Math.abs(x) > Math.abs(tn[q])) q = i; }); tn[q] += gap; }
  const ptsName = ['价差', '销量', '结构', '压库利息'], partsPts = tn.map((x, i) => ({ k: ptsName[i], pts: x / 10 }));
  const sp1 = x => (x < 0 ? '-' : '') + Math.abs(x).toFixed(1);
  return { status: 'ok', curRate: t(p.curRate), prevRate: t(p.prevRate), deltaPts: d, totalYuan, parts, partsPts, hit, exact: p,
    cells: [{ k: '毛利率（%）', v: t(p.curRate).toFixed(1) }, { k: '上周（%）', v: t(p.prevRate).toFixed(1) }, { k: '变化（点）', v: (d < 0 ? '-' : '') + Math.abs(d).toFixed(1) }],
    alert: hit ? { title: '毛利率比上周降了 ' + Math.abs(d).toFixed(1) + ' 个点', cells: partsPts.map(x => ({ k: x.k + '（点）', v: sp1(x.pts), hot: x.k === '价差' })), source: '周报封存 · 先进先出（扣压库利息后）', action: '看测算' } : null };
}
function g28(f, th) {
  if (!f || f.status !== 'ok') return { status: 'unavailable', reason: f && f.reason || 'NO_FACTS' };
  const net = f.inMilli - f.outMilli, hit = net >= th.flowMinNetTons * 1000 && f.inMilli >= f.outMilli * th.flowRatio;
  const fund = f.bookDeltaFen === null ? '暂不可用' : (f.bookDeltaFen > 0 ? '+' : f.bookDeltaFen < 0 ? '-' : '') + wanText(Math.abs(f.bookDeltaFen));
  return { status: 'ok', hit, inTons: r0(f.inMilli / 1000), outTons: r0(f.outMilli / 1000), netTons: r0(net / 1000),
    cells: [{ k: '进货（吨）', v: tonsText(f.inMilli) }, { k: '出货（吨）', v: tonsText(f.outMilli) }, { k: '净增（吨）', v: tonsText(net) }],
    alert: hit ? { title: '进货快过出货，库存又多了', cells: [{ k: '进货（吨）', v: tonsText(f.inMilli) }, { k: '出货（吨）', v: tonsText(f.outMilli) }, { k: '净增（吨）', v: tonsText(net), hot: true }, { k: '库存资金（万元）', v: fund }], source: '入库单 / 出库单 本周汇总', action: '看库存' } : null };
}
function g29(f, th) {
  if (!f || f.status !== 'ok') return { status: 'unavailable', reason: f && f.reason || 'NO_FACTS' };
  const milli = f.rows.reduce((n, r) => n + r.milli, 0);
  const loss = f.rows.reduce((n, r) => n + Math.max(0, r.perTonFen) * r.milli / 1000, 0), lossYuan = yuanOf(loss);
  const cnt = f.orders, hit = cnt >= th.voidMinCount && lossYuan > 0;
  const first = f.rows[0] || null, per = first ? yuanOf(first.perTonFen) : 0;
  const src = first ? '作废单 ' + first.code + ' 起 · 作废前毛利 ' + per + '/吨 × ' + tonsText(milli) + ' 吨' : '';
  return { status: 'ok', hit, count: cnt, tons: r0(milli / 1000), lossYuan, unavailableLines: f.unavailableLines,
    cells: [{ k: '作废（单）', v: String(cnt) }, { k: '吨数（吨）', v: tonsText(milli) }, { k: '利润（元）', v: cnt ? '-' + money(loss / 100) : '0.00' }],
    alert: hit ? { title: '本周有改单作废，利润受损', cells: [{ k: '作废（单）', v: String(cnt) }, { k: '吨数（吨）', v: tonsText(milli) }, { k: '掉的利润（元）', v: money(loss / 100), tag: '估算', hot: true }], source: src, action: '看明细' } : null,
    card: hit ? { id: 'G29', mag: Math.round(loss), key: 'G29|' + (first ? first.code : ''), title: '改单作废掉了利润', cells: [{ k: '作废（单）', v: String(cnt) }, { k: '掉的利润（元）', v: money(loss / 100), tag: '估算', hot: true }], source: src.replace('作废单 ' + (first ? first.code : '') + ' 起', '作废单'), action: '看明细' } : null };
}

// ---------------- 谁能看、几条、几点 ----------------
// 公司领导（含贸易分公司领导＝整单位）与运维；分公司／科室领导、业务经理、库管、物采、客户、闻喜库一律不给。unitScoped：boss 且只管部分单位
function roleSee(role, unitScoped) { return role === 'admin' || (role === 'boss' && !unitScoped); }
// G26 已出库未开票：读封存周报 risk.unbilled（单数、吨数、金额＝出库吨数×本单售价、最久天数＝封存周末减最早出库日）；取不到的写「暂不可用」，不编；先款后货，不含回款
// 问1231-03：三本账各有各的封存快照（role:boss 自营／unit:单位），都认；别家账的挡在调用侧 bookDeny
function isBookKey(k) { return k === 'role:boss' || (typeof k === 'string' && k.indexOf('unit:') === 0 && k.length > 5); }
function g26(doc, th) {
  const r = doc && isBookKey(doc.scopeKey) && doc.snapshotStatus === 'sealed' && doc.ready && doc.complete && doc.risk && doc.risk.status === 'ok' ? doc.risk.unbilled : null;
  if (!r || !isInt(r.count) || !isInt(r.milli)) return { status: 'unavailable', reason: 'NO_UNBILLED_IN_SNAPSHOT' };
  const end = doc.period && doc.period.current && doc.period.current[1];
  const dn = d => Math.floor(Date.parse(d + 'T00:00:00Z') / 86400000);
  const days = ymdOk(r.oldestDate) && ymdOk(end) ? Math.max(0, dn(end) - dn(r.oldestDate)) : null;
  const amt = isInt(r.amountFen) && r.amountFen >= 0 ? yuanOf(r.amountFen) : null, NA = '暂不可用';
  const amtText = amt === null ? NA : money(r.amountFen / 100), daysText = days === null ? NA : String(days), tons = (r.milli / 1000).toFixed(3);   // 问085 G26：吨 3 位小数
  const hit = r.count >= th.unbilledMinCount, code = r.firstCode ? String(r.firstCode) : '';
  const base = { status: 'ok', hit, count: r.count, tons: r.milli / 1000, amountYuan: amt, days,
    cells: [{ k: '单数（单）', v: String(r.count) }, { k: '吨数（吨）', v: tons }, { k: '金额（元）', v: r.count ? amtText : '0.00' }] };
  const src = code ? '出库单 ' + code + ' 起' : NA;
  base.alert = hit ? { title: '已出库但还没开票的单', cells: [{ k: '单数（单）', v: String(r.count) }, { k: '吨数（吨）', v: tons }, { k: '金额（元）', v: amtText, hot: true }, { k: '最久（天）', v: daysText }], source: src, action: '去开票' } : null;
  base.card = hit ? { id: 'G26', mag: isInt(r.amountFen) && r.amountFen >= 0 ? r.amountFen : 0, key: 'G26|' + code, title: '已出库未开票的单', cells: [{ k: '单数（单）', v: String(r.count) }, { k: '最久（天）', v: daysText, hot: true }], source: '出库单', action: '去开票' } : null;
  return base;
}
const ORDER = ['G25', 'G23', 'G29', 'G26', 'G24'];
function quiet(hour) { return hour >= 22 || hour < 7; }
function schedule(cards, o) {
  const x = o || {}, max = Math.min(3, Number.isFinite(x.max) ? x.max : 3), sent = Math.max(0, Number(x.sentToday) || 0);
  const list = cards.slice().sort((p, q) => ORDER.indexOf(p.id) - ORDER.indexOf(q.id));
  if (quiet(Number(x.hour))) return { cards: [], held: list.length, why: 'QUIET' };
  const left = Math.max(0, max - sent);
  return { cards: list.slice(0, left), held: Math.max(0, list.length - left), why: list.length > left ? 'CAP' : '' };
}

// doc：封存周报快照；o：{ orders, today, cfg, credit, hour, sentToday }。返回周报五节＋今天先办卡；读不到的节写「暂不可用」，不回落实时
function serve(doc, o) {
  const x = o || {}, th = resolveTh(x.cfg);
  const f = doc && isBookKey(doc.scopeKey) && doc.snapshotStatus === 'sealed' && doc.ready && doc.complete && doc.rtrend && doc.rtrend.ver === VER && doc.rtrend.status === 'ok' ? doc.rtrend : null;
  const out = { status: f ? 'ok' : 'unavailable', reason: f ? '' : 'NO_TREND_IN_SNAPSHOT', asOfText: f ? '数据截至 ' + f.cutoff + '（周报封存）' : '', th };
  const s = { g22: g22(f && f.g22, th), g23: g23(f && f.g23, th), g27: g27(f && f.g27, th), g28: g28(f && f.g28, th), g29: g29(f && f.g29, th), g26: g26(doc, th) };
  if (!f) Object.keys(s).forEach(k => { if (k === 'g26') return; s[k] = { status: 'unavailable', reason: 'NO_TREND_IN_SNAPSHOT' }; });
  out.sections = s;
  const live24 = Array.isArray(x.orders) && ymdOk(x.today) ? g24(cadenceFacts(x.orders, x.today, x.book), f && f.g23, x.today, th) : { status: 'unavailable', reason: 'NO_ORDERS' };
  const live25 = g25(x.credit, th);
  out.g24 = live24; out.g25 = live25;
  const cards = [].concat(live25.cards || [], s.g23.card ? [s.g23.card] : [], s.g29.card ? [s.g29.card] : [], s.g26.card ? [s.g26.card] : [], live24.cards || []);
  out.proactive = schedule(cards, { hour: x.hour, sentToday: x.sentToday, max: th.perDayMax });
  return out;
}

module.exports = { VER, DEFAULTS, CFG_KEYS, resolveTh, facts, cadenceFacts, g22, g23, g24, g25, g27, g28, g29, rateParts, roleSee, quiet, schedule, serve, ORDER };
