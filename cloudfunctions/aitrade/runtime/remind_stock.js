// 生成文件，禁止手改：正本 cloudfunctions/ai/remind_stock.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 bde0e0d01982b11ff8f62eee5e69f75014dd4c7b9ec2d8a24d29cbcf75f7d1a3
// 2026-10-16 G15～G20 库存与采购类盈利提醒：纯函数，不读库、不写库、不动先进先出账本。
// 输入由调用方按封存周报快照／订单／价格库取好后传入；取不到的整项写「暂不可用」，不编数。每条带出处与处理建议。
// 金额一律整数分、吨一律毫吨；门槛走 cfg（G00 配置，领导可改），没传用默认值。
'use strict';
const PRICE = require('./price.js');
const SPECKEY = require('./speckey.js').specKey;
const RATE_FEN = Math.round((typeof PRICE.HOLD_RATE === 'number' ? PRICE.HOLD_RATE : 0.45) * 100);   // 资金成本 分/吨/天
// 门槛默认值；真值存 aiconfig/CONFIG.remind，读写统一走 api 的 qRemindCfg／setRemindCfg（ai 侧只读），调用方作为 cfg 传入
const DEF = { holdAgeDays: 30, bandLongDays: 60, slowDays: 20, g18MinDiff: 10, g30_nearDays: 7 };   // g18MinDiff：元/吨，差 ≥ 10 才提醒（2026-10-16 审核定）
// 可设范围：键 → [最小, 最大]；超范围或缺项一律不收（缺项用默认值）。同一份 CONFIG.remind 上全部键都在这里登记，别组的键不得被当成非法而丢：
//   G10～G14（ga）g10_lowProfit g11_lowPrice g12_spread g13_freightShare g14_scaleLoss；共用 holdAgeDays bandLongDays slowDays creditUsedPct marginDropPt；
//   G18 g18MinDiff；G22～G29（gc）12 个 g22_ 键；开关 remind.off 另存（对象，不在此表）
const KEYS = {
  g10_lowProfit: [0, 5000], g11_lowPrice: [1, 5000], g12_spread: [1, 5000], g13_freightShare: [1, 100], g14_scaleLoss: [0.05, 20],
  holdAgeDays: [1, 365], bandLongDays: [1, 730], slowDays: [1, 365], creditUsedPct: [1, 100], marginDropPt: [0.1, 50],
  g18MinDiff: [1, 5000], g30_nearDays: [1, 60],   // g30_nearDays：问774 G30 四档提醒「快到保本」天数阈值，默认 7
  g22_undercutTrades: [1, 50], g22_undercutGapYuan: [0, 10000], g22_lossTrades: [1, 50], g22_lossLowPerTonYuan: [0, 1000],
  g22_staleDays: [7, 365], g22_staleOrders: [2, 50], g22_staleFactor: [1, 20], g22_flowRatio: [1, 10], g22_flowNetTons: [1, 10000],
  g22_voidCount: [1, 100], g22_unbilledCount: [1, 100], g22_perDayMax: [1, 3]
};
const FLOAT_KEYS = { g14_scaleLoss: 1, marginDropPt: 1 };   // 其余一律整数
const SWITCH_KEY = 'off';
function cfgFrom(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, out = Object.assign({}, DEF);
  Object.keys(KEYS).forEach(k => {
    if (o[k] === null || o[k] === undefined || o[k] === '') return;
    const v = Number(o[k]);
    if (!Number.isFinite(v) || (!FLOAT_KEYS[k] && !Number.isInteger(v)) || v < KEYS[k][0] || v > KEYS[k][1]) return;
    out[k] = v;
  });
  if (o[SWITCH_KEY] && typeof o[SWITCH_KEY] === 'object') out[SWITCH_KEY] = Object.assign({}, o[SWITCH_KEY]);
  return out;
}
const NA = '暂不可用';
const yuan = f => Math.round(f / 100);
const money = n => String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const m2 = fen => { const p = (Math.abs(fen) / 100).toFixed(2).split('.'); return (fen < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1]; };   // 问160-续：元两位千分位（分入）
const sgn = n => (n < 0 ? '−' : '') + money(n);
const tons = m => String(Math.round(m / 100) / 10).replace(/\.0$/, '');
const isI = n => typeof n === 'number' && Number.isFinite(n);
const mdOf = s => (typeof s === 'string' && s.length >= 10 ? s.slice(5, 10) : NA);
const cell = (label, v, tag) => (tag ? { label: label, v: v, tag: tag } : { label: label, v: v });
const cfgOf = c => Object.assign({}, DEF, c || {});
const ROLE = r => (r === 'boss_unit' ? 'unit' : r);   // 调用方传 'boss'（公司级）、'unit'（分公司／科室领导）、'admin'、'purchase'、'sales'

// 层的来源入库单号（FIFO 层 id＝单号#行号）；去重保序，最多列 3 个，多的写「等 n 批」
function distinctCodes(ls) {
  const seen = [];
  (ls || []).forEach(l => { const c = l && typeof l.code === 'string' && l.code ? l.code : null; if (c && seen.indexOf(c) < 0) seen.push(c); });
  return seen;
}
function codesText(ls) { const d = distinctCodes(ls); return d.slice(0, 3).join(' / ') + (d.length > 3 ? ' 等 ' + d.length + ' 批' : ''); }
const cnNum = n => ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九'][n] || String(n);
function layerCostFen(l) { return isI(l.leftFen) && isI(l.leftMilli) && l.leftMilli > 0 ? l.leftFen : null; }

// G15 挂牌价低于在库成本（先进先出剩余层加权，账面成本层）：只给公司级与运维
function g15(inp) {
  const out = [];
  (inp.specs || []).forEach(sp => {
    if (!isI(sp.markFen)) return;
    const ls = sp.layers || [];
    if (!ls.length || ls.some(l => layerCostFen(l) === null)) return;
    const m = ls.reduce((a, l) => a + l.leftMilli, 0), cost = ls.reduce((a, l) => a + l.leftFen, 0);
    if (m <= 0) return;
    const perFen = Math.round(cost * 1000 / m), dFen = sp.markFen - perFen;
    if (dFen >= 0) return;
    const totalFen = Math.round(dFen * m / 1000);
    out.push({ id: 'G15', spec: sp.specKey, title: '挂牌价已低于在库成本，这批货在浮亏',
      grid: [cell('挂牌（元/吨）', m2(sp.markFen)), cell('在库成本（元/吨）', m2(perFen)), cell('每吨浮亏（元/吨）', m2(Math.abs(dFen))), cell('合计（元）', m2(Math.abs(totalFen)))],
      totalFen: totalFen, inTons: tons(m), markFen: sp.markFen, perFen: perFen, dFen: dFen, batchN: distinctCodes(ls).length || ls.length,   // 问141-06：页内条要元 2 位，带出分级原值（只加字段，grid 不变）
      source: '在库 ' + (distinctCodes(ls).length ? codesText(ls) : tons(m) + ' 吨') + ' · 先进先出加权', srcShort: '在库' + cnNum(distinctCodes(ls).length || ls.length) + '批', advice: '看测算', action: 'calc' });
  });
  return out;
}

// G16 压库：库龄超门槛的剩余层，按 0.45 元/吨/天累计的利息已超过按现价的毛利。
//   公司领导／运维看到批次（入库单号）；分公司／科室领导只给库龄档，同规格同档汇总，且只算本单位在库池（调用方用 unitOrders 裁好再算，见 liveSpecs）
function g16(inp, role, c) {
  const out = [], today = inp.todayNo, bands = {};
  if (!isI(today)) return out;
  (inp.specs || []).forEach(sp => {
    if (!isI(sp.markFen)) return;
    (sp.layers || []).forEach((l, i) => {
      if (!isI(l.dayNo) || layerCostFen(l) === null || l.leftMilli <= 0) return;
      const age = today - l.dayNo;
      if (age < c.holdAgeDays) return;
      const grossFen = Math.round((sp.markFen - l.leftFen * 1000 / l.leftMilli) * l.leftMilli / 1000);
      const intFen = Math.round(RATE_FEN * l.leftMilli / 1000 * age);
      if (grossFen < 0 || intFen <= grossFen) return;   // 毛利已是负的归 G15（挂牌低于成本），这里只管「利息吃掉了还有的毛利」
      if (role === 'unit') {
        const long = age >= c.bandLongDays, k = sp.specKey + '|' + (long ? 'L' : 'S');
        const midAge = long ? c.bandLongDays + Math.round((c.bandLongDays - c.holdAgeDays) / 2) : Math.round((c.holdAgeDays + c.bandLongDays - 1) / 2);   // 只给档：利息按档中点算，不让人倒推精确库龄
        const b = bands[k] || (bands[k] = { spec: sp.specKey, long: long, milli: 0, intFen: 0 });
        b.milli += l.leftMilli; b.intFen += Math.round(RATE_FEN * l.leftMilli / 1000 * midAge);
        return;
      }
      const code = l.code || (l.date ? mdOf(l.date) : 'L' + (i + 1));
      out.push({ id: 'G16', spec: sp.specKey, code: code, ageDays: age, title: '批次 ' + code + ' 利息已超过毛利', grid: [cell('库龄（天）', String(age)), cell('按现价毛利（元）', m2(Math.max(grossFen, 0))), cell('累计利息（元）', m2(intFen)), cell('超出（元）', m2(Math.abs(intFen - grossFen)))],
        source: '批次 ' + code + ' · ' + (RATE_FEN / 100) + ' 元/吨/天×' + tons(l.leftMilli) + ' 吨×' + age + ' 天', advice: '看测算', action: 'calc', excessFen: intFen - grossFen, hit: '—' });   // 问088 L426：利息超毛利没有回测，历史命中写「—」
    });
  });
  Object.keys(bands).sort().forEach(k => {
    const b = bands[k], lab = b.long ? c.bandLongDays + ' 天以上' : c.holdAgeDays + '～' + (c.bandLongDays - 1) + ' 天';
    out.push({ id: 'G16', spec: b.spec, title: b.spec + ' 库龄 ' + (b.long ? c.bandLongDays : c.holdAgeDays) + ' 天以上的货，利息已超毛利',
      grid: [cell('库龄档', lab), cell('在库（吨）', tons(b.milli)), cell('累计利息（元）', m2(b.intFen))],
      source: b.spec + ' · ' + (RATE_FEN / 100) + ' 元/吨/天 · 档位汇总', advice: '看测算', action: 'calc', band: true });
  });
  return out;
}

// G17 滞销规格：在库且连续 N 天没出货；lastOutDay＝{规格: 最近一笔出库的 dayNo}，没有这份数据整项暂不可用
function g17(inp, c) {
  if (!inp.lastOutDay || typeof inp.lastOutDay !== 'object') return { na: true, items: [] };
  const out = []; let top = null;
  // 在库货值（细条的分母）＝全部规格先进先出剩余层 leftFen 之和，与看板库存货值同一先进先出口径；任一层缺成本就整个不给，不编
  const allLayers = (inp.specs || []).reduce((a, sp) => a.concat(sp.layers || []), []);
  const stockFen = allLayers.length && allLayers.every(l => layerCostFen(l) !== null) ? allLayers.reduce((a, l) => a + l.leftFen, 0) : null;
  (inp.specs || []).forEach(sp => {
    const d = inp.lastOutDay[sp.specKey], m = (sp.layers || []).reduce((a, l) => a + (l.leftMilli || 0), 0);
    if (!isI(d) || !isI(inp.todayNo) || m <= 0) return;
    const idle = inp.todayNo - d;
    if (!top || idle > top.idleDays) top = { spec: sp.specKey, idleDays: idle, tons: tons(m) };   // 没触发时周报那一格也要给「最久没出货的规格」，不编
    if (idle < c.slowDays) return;
    const costFen = (sp.layers || []).every(l => layerCostFen(l) !== null) ? sp.layers.reduce((a, l) => a + l.leftFen, 0) : null;
    // 看测算半屏的数：占库存资金＝上面 costFen（FIFO 剩余层 leftFen 之和）；日占用＝在库吨×RATE_FEN；累计＝日占用×没出货天数；挂牌价＝sp.markFen；在库成本＝剩余层加权每吨。取不到的写 null，不编
    const dayFen = Math.round(RATE_FEN * m / 1000), perFen = costFen === null ? null : Math.round(costFen * 1000 / m), mk = isI(sp.markFen) ? sp.markFen : null;
    const calc = { costFen: costFen, dayFen: dayFen, accFen: dayFen * idle, markFen: mk, perFen: perFen, diffFen: (mk !== null && perFen !== null) ? mk - perFen : null, tons: tons(m), idleDays: idle, slowDays: c.slowDays,
      stockFen: stockFen, stockPct: (costFen !== null && stockFen > 0) ? Math.round(costFen * 100 / stockFen) : null };
    out.push({ id: 'G17', spec: sp.specKey, idleDays: idle, calc: calc, grid: [cell('没出货（天）', String(idle)), cell('在库（吨）', tons(m)), cell('占库存资金（万元）', costFen === null ? NA : (costFen / 1000000).toFixed(3)), cell('门槛（天）', String(c.slowDays))],
      source: '出库单 最近一笔 ' + (inp.lastOutDate && inp.lastOutDate[sp.specKey] ? mdOf(inp.lastOutDate[sp.specKey]) : NA), advice: '看测算', action: 'calc' });
  });
  return { na: false, items: out.sort((a, b) => b.idleDays - a.idleDays), top: top };
}

// G18 挂牌上涨没跟：审批中的报价低于现挂牌；少赚＝差×吨数；本人单只给本人（调用方已按本人过滤 inp.quote）
function g18(inp, c) {
  const q = inp.quote, minD = cfgOf(c).g18MinDiff;
  if (!q || !isI(q.quoteFen) || !isI(inp.markNowFen) || !isI(q.milli)) return null;
  const dFen = inp.markNowFen - q.quoteFen;
  if (dFen <= 0 || dFen < minD * 100) return null;
  const lessFen = Math.round(dFen * q.milli / 1000);
  return { id: 'G18', spec: q.spec, title: '挂牌已上涨，这单还按老价报',
    grid: [cell('本单报价（元/吨）', m2(q.quoteFen)), cell('现挂牌（元/吨）', m2(inp.markNowFen)), cell('差（元/吨）', m2(dFen)), cell('少赚（元）', m2(lessFen))],
    lessFen: lessFen, source: '价格库 ' + (inp.markAt || NA), advice: '改价后再审', action: 'reprice' };
}

// G19 进价偏高：入库采购价高于同期挂牌、也高于同规格其他批次最低价；多付为估算
function g19(inp) {
  const out = [];
  (inp.inbound || []).forEach(b => {
    if (!isI(b.priceFen) || !isI(b.listFen) || !isI(b.milli) || !(b.milli > 0)) return;
    const others = (inp.inbound || []).filter(x => x !== b && SPECKEY(x.spec) === SPECKEY(b.spec) && isI(x.priceFen)).map(x => x.priceFen);
    if (!others.length) return;
    const minO = Math.min.apply(null, others);
    if (b.priceFen <= b.listFen || b.priceFen <= minO) return;
    const payFen = Math.round((b.priceFen - b.listFen) * b.milli / 1000);
    out.push({ id: 'G19', spec: b.spec, code: b.code || null, title: '这批进价比同期挂牌和其他批次都高',
      grid: [cell('本批进价（元/吨）', m2(b.priceFen)), cell('同期挂牌（元/吨）', m2(b.listFen)), cell('其他批次最低（元/吨）', m2(minO)), cell('多付（元）', m2(payFen), '估算')],
      overpayFen: payFen, source: '入库 ' + (b.code || NA) + ' 采购价 ' + money(yuan(b.priceFen)) + ' 对同期挂牌 ' + money(yuan(b.listFen)) + ' × ' + tons(b.milli) + ' 吨', advice: '看测算', action: 'calc' });
  });
  return out;
}

// G20 缺货丢单：近期询价对可用库存有缺口；错过毛利＝缺口×同规格近 30 天均毛利，取不到写暂不可用（不编）
function g20(inp, role) {
  const out = [];
  (inp.inquiries || []).forEach(q => {
    if (!isI(q.milli) || !isI(q.n) || !isI(q.availableMilli)) return;
    const gap = q.milli - q.availableMilli;
    if (gap <= 0) return;
    const mg = isI(q.avgMarginFenPerTon) ? q.avgMarginFenPerTon : null;
    const missFen = mg === null ? null : Math.round(mg * gap / 1000);
    const money_ = role === 'purchase' ? null : (missFen === null ? NA : m2(missFen));
    const grid = [cell('询价（笔）', String(q.n)), cell('缺口（吨）', tons(gap))];
    if (money_ !== null) grid.push(missFen === null ? cell('错过毛利（元）', NA) : cell('错过毛利（元）', money_, '估算'));
    out.push({ id: 'G20', spec: q.spec, title: q.spec + ' 缺货，有询价没接住', grid: grid, missFen: role === 'purchase' ? undefined : missFen,
      gapTons: tons(gap), srcShort: role === 'purchase' ? '补货缺口 ' + tons(gap) + ' 吨' : '补货缺口 ' + tons(gap) + ' 吨 × ' + (mg === null ? NA : '近 30 天均毛利 ' + yuan(mg) + '/吨'),
      source: role === 'purchase' ? '询价 ' + (q.code ? q.code + ' 起 · ' : q.n + ' 笔 · ') + '缺口 ' + tons(gap) + ' 吨 · 可用库存不足' : '询价 ' + (q.code ? q.code + ' 起' : q.n + ' 笔') + ' × ' + (mg === null ? NA : '近 30 天同规格均毛利 ' + yuan(mg) + '/吨'), advice: '去补货', action: 'restock', restockSpec: q.spec, restockMilli: gap });
  });
  return out;
}


// G30 四档提醒（问774）：每批在库货按「当日指导价」对保本线——保本线＝采购价＋运费＋日息×库龄，余量＝指导价−保本线，天数＝余量÷日息。
//   四档：profit 盈利（距保本天数＞阈值，不提醒）、near 快到保本（≤阈值）、at 已到保本（0≤余量＜日息）、below 低于保本（余量为负）。只出后三档。
//   运费：inp.freightFen（调用方给，无计划按 93 元/吨＝9300 分，freightAssumed 照留）；出库日取今天；暂估层（est）与无价层不参与，不拿暂估价冒充。
//   档位判定与 api/planpick.js 的 tierOf 同口径（d6130 互核）；一律整数分。输入 inp.specs 同 G15／G16（liveSpecs 的输出，markFen＝指导价）。
const G30_FREIGHT_FEN = PRICE.FREIGHT_FEN;
function tier30(marginFen, nearDays) {
  if (!isI(marginFen)) return null;
  if (marginFen < 0) return 'below';
  if (!(RATE_FEN > 0)) return marginFen > 0 ? 'profit' : 'at';
  if (marginFen < RATE_FEN) return 'at';
  return marginFen <= nearDays * RATE_FEN ? 'near' : 'profit';
}
function g30(inp, c) {
  const out = [], today = inp.todayNo, cf = cfgOf(c), nd = cf.g30_nearDays;
  if (!isI(today)) return out;
  const fr = isI(inp.freightFen) && inp.freightFen >= 0 ? inp.freightFen : G30_FREIGHT_FEN, assumed = !(isI(inp.freightFen) && inp.freightFen > 0) || inp.freightAssumed === true;
  const TXT = { near: '快到保本线', at: '已到保本线', below: '已低于保本线' };
  (inp.specs || []).forEach(sp => {
    if (!isI(sp.markFen) || sp.markFen <= 0) return;
    (sp.layers || []).forEach((l, i) => {
      if (l.est === true || !isI(l.dayNo) || layerCostFen(l) === null || l.leftMilli <= 0) return;
      const age = Math.max(0, today - l.dayNo), unit = Math.round(l.leftFen * 1000 / l.leftMilli), be = unit + fr + RATE_FEN * age, margin = sp.markFen - be, t = tier30(margin, nd);
      if (t === null || t === 'profit') return;
      const code = l.code || (l.date ? mdOf(l.date) : 'L' + (i + 1));
      const left = t === 'near' ? Math.floor(margin / RATE_FEN) : 0;
      out.push({ id: 'G30', spec: sp.specKey, code: code, lot: code, tier: t,
        title: '批次 ' + code + ' ' + TXT[t],
        grid: [cell('采购价（元/吨）', m2(unit)), cell('保本线（元/吨）', m2(be)), cell('余量（元/吨）', m2(margin))],
        magFen: Math.round(Math.abs(margin) * l.leftMilli / 1000), marginFen: margin, daysLeft: t === 'near' ? left : null, freightAssumed: assumed,
        source: '批次 ' + code + ' · 指导价 ' + m2(sp.markFen) + ' 元/吨 · 运费 ' + m2(fr) + (assumed ? '（按 93 元/吨估）' : '') + ' · 日息 ' + (RATE_FEN / 100) + ' 元/吨/天×' + age + ' 天',
        advice: '看测算', action: 'calc' });
    });
  });
  return out;
}

// 没触发时回答卡给的「平静卡」：同一批事实、不报警（G15 挂牌不低于成本；G20 询价都接得住）。只给有事实的第一条，不编
function calm(inp, role) {
  const out = [];
  if (role === 'unit') return out;   // 分公司：预览只有「今天先办」主动卡，没触发回答只一句话，不出卡（2026-10-16 审核）
  if (role !== 'purchase') {
    for (const sp of (inp.specs || [])) {
      if (!isI(sp.markFen)) continue;
      const ls = sp.layers || [];
      if (!ls.length || ls.some(l => layerCostFen(l) === null)) continue;
      const m = ls.reduce((a, l) => a + l.leftMilli, 0), cost = ls.reduce((a, l) => a + l.leftFen, 0);
      if (m <= 0) continue;
      const perFen = Math.round(cost * 1000 / m);
      if (sp.markFen - perFen < 0) continue;
      out.push({ id: 'G15', calm: true, spec: sp.specKey, title: sp.specKey + ' 挂牌高于在库成本', grid: [cell('挂牌（元/吨）', m2(sp.markFen)), cell('在库成本（元/吨）', m2(perFen)), cell('在库（吨）', tons(m))],
        source: '在库 ' + (distinctCodes(ls).length ? codesText(ls) : tons(m) + ' 吨') + ' · 先进先出加权', advice: '', action: '' });
      break;
    }
  }
  for (const q of (inp.inquiries || [])) {
    if (!isI(q.milli) || !isI(q.n) || !isI(q.availableMilli) || q.milli - q.availableMilli > 0) continue;
    out.push({ id: 'G20', calm: true, spec: q.spec, title: q.spec + ' 询价都接得住', grid: [cell('询价（笔）', String(q.n)), cell('缺口（吨）', '0'), cell('可用（吨）', tons(q.availableMilli))],
      source: '询价 ' + (q.code ? q.code + ' 起' : q.n + ' 笔') + ' × 可用库存', advice: '', action: '' });
    break;
  }
  return out;
}

// 总入口：按岗位给各条。boss／admin 全部；unit 只有 G16 库龄档；purchase 只有 G19 与 G20（不含毛利）；sales 只有 G18；其余空
function build(inp, role, cfg) {
  inp = inp || {}; const c = cfgOf(cfg), r = ROLE(role);
  const res = { ver: 'g15-1', role: r, items: [], na: [] };
  if (r === 'boss' || r === 'admin') {
    res.items = [].concat(g15(inp), g16(inp, 'boss', c), g19(inp), g20(inp, 'boss'));
    const s = g17(inp, c); if (s.na) res.na.push('G17'); else { res.slow = s.items; res.slowTop = s.top; }
    const q = g18(inp, c); if (q) res.items.push(q);
  } else if (r === 'unit') res.items = g16(inp, 'unit', c);
  else if (r === 'purchase') res.items = [].concat(g19(inp), g20(inp, 'purchase'));
  if ((r === 'boss' || r === 'admin' || r === 'purchase') && !Array.isArray(inp.inquiries)) res.na.push('G20');   // 询价事实没取到：整项写暂不可用，不拿空当没有
  else if (r === 'sales') { const q = g18(inp, c); if (q) res.items.push(q); }
  if (!res.items.length && (r === 'boss' || r === 'admin' || r === 'purchase')) res.calm = calm(inp, r);
  // 问842：explain＝点开能给出原因（有依据数格）；拿不出原因的条下发 false，前端不画「›」、不弹半屏
  res.items.forEach(it => { it.explain = Array.isArray(it.grid) && it.grid.length > 0; });
  return res;
}
// 同期挂牌价（分）：取规格直径对应、日期不晚于 date 的最近一条，指导价＝mill−spread；读不到返回 null
function listFenOn(prices, spec, date) {
  if (!/Φ\d/.test(String(spec || '')) || !Array.isArray(prices)) return null;
  const dia = PRICE.diaOf(spec), cat = PRICE.catOf(spec);   // 与 priceOf 同口径：直径加品类都对上才算同期挂牌，盘螺不吃螺纹钢的价
  let best = null;
  prices.forEach(p => { if (p && Number(p.diameter) === dia && String(p.category || '') === cat && typeof p.date === 'string' && p.date <= date && isI(Number(p.mill)) && isI(Number(p.spread)) && (!best || p.date > best.date)) best = p; });
  return best ? Math.round((Number(best.mill) - Number(best.spread)) * 100) : null;
}

// 实时在库层（分公司／科室领导没有封存风险快照时用）：同 api weeklyreport.riskFacts 取层口径，FIFO 没跑通整体返回 null（写暂不可用，不编）
function liveSpecs(orders, prices, asOf, book) {   // 问1203：book 显式（自营＝''），本账的单按 stockOwner === book 取
  const pool = PRICE.stockLayers(orders, prices, asOf, book), R = pool && pool.R;
  if (!R || R.ready === false || (Array.isArray(R.issues) && R.issues.length)) return null;
  const out = [];
  Object.keys(pool.specs || {}).forEach(k => {
    const ls = (pool.specs[k].layers || []).filter(l => Number(l.leftMilli) > 0); if (!ls.length) return;
    const m = Math.round(PRICE.priceOf(prices, k, asOf) * 100);
    out.push({ specKey: k, markFen: Number.isSafeInteger(m) && m > 0 ? m : null,
      layers: ls.map(l => ({ code: typeof l.id === 'string' && l.id.indexOf('#') > 0 ? l.id.slice(0, l.id.indexOf('#')) : null, date: l.date || null, dayNo: Number.isFinite(l.dayNo) ? l.dayNo : null, leftMilli: l.leftMilli, leftFen: Number.isSafeInteger(l.leftFen) ? l.leftFen : null, est: l.est === true })) })   // 问774：est 带出，G30 不拿暂估价冒充;
  });
  return out;
}
// 本单位在库池：分公司／科室领导只许用本单位的单做先进先出（入库单、出库单都按单上的 orgUnit，没写的归「公司领导」）；别的单位的批次不进池，混进来也不改结果
function unitOrders(orders, unit) {
  const u = String(unit || '');
  return u ? (orders || []).filter(o => o && o.mode !== 'in' && String(o.orgUnit || '公司领导') === u) : [];   // 2026-10-16 审查补口 F：同 data.inUnit——入库单一律归公司领导，不进单位池
}

// G20 的询价事实：口径同 aitrade/source-facts（level 'inquiry'＝待审 pending 的内部计划／客户计划，不含直发；已占库的 locked 与出库中的 pending 算占用，不算询价）。
//   可用库存＝实时在库吨（FIFO 层剩余）−占用；缺口按规格合计，询价笔数＝该规格有行的待审计划数；
//   同规格近 30 天均毛利＝近 30 天无待核出库的 先进先出毛利 ÷ 吨（取不到就是 null，规则里写「暂不可用」，不编）。
//   FIFO 没跑通或数据坏了整体返回 null（整项暂不可用）。计划／订单由调用方按全公司口径传（G20 只给公司领导、运维、采购，不含单位领导）。
function liveInquiries(orders, plans, prices, asOf, todayNo, book) {   // 问1297-12：book 显式（''＝自营；集采分公司／物资贸易总部＝本账）时，库存层与计划只取该账；不传＝老行为（自营，计划跳过寄存）
  const { toMilli } = require('./cents.js'), { specKey } = require('./speckey.js');
  const hasBook = typeof book === 'string', inBk = x => String((x && x.stockOwner) || '') === book;
  if (hasBook) orders = (orders || []).filter(inBk);
  const pool = hasBook ? PRICE.stockLayers(orders, prices, asOf, book) : PRICE.stockLayers(orders, prices, asOf), R = pool && pool.R;
  if (!R || R.ready === false || (Array.isArray(R.issues) && R.issues.length)) return null;
  const avail = {};
  Object.keys(pool.specs || {}).forEach(k => { avail[k] = (pool.specs[k].layers || []).reduce((a, l) => a + (l.leftMilli > 0 ? l.leftMilli : 0), 0); });
  // 2026-10-16 S4：与 stockagg.reservedBySpec 同口径——日期在今天之后的未作废出库单还没减结存，同规格的货不能再被询价当成可用
  for (const o of orders || []) {
    if (!o || o.voided === true || o.mode !== 'out' || typeof o.date !== 'string' || !(o.date > asOf)) continue;
    for (const it of Array.isArray(o.items) ? o.items : []) { const m = toMilli(it.weight); if (m === null || !(m > 0)) continue; const k = specKey(it.spec); avail[k] = (avail[k] || 0) - m; }
  }
  const occ = p => p.mode !== 'direct' && (p.status === 'locked' || (p.issuing === true && ['pending', 'approved'].indexOf(p.status) >= 0 && (p.orderId === undefined || p.orderId === null || p.orderId === '')));
  const want = {};
  for (const p of plans || []) {
    if (!p || p.voided === true || (hasBook ? !inBk(p) : p.stockOwner) || p.mode === 'direct') continue;
    const seen = {};
    for (const r of Array.isArray(p.rows) ? p.rows : []) {
      const m = toMilli(r.weight); if (m === null || !(m > 0)) continue;
      const k = specKey(r.spec);
      if (occ(p)) { avail[k] = (avail[k] || 0) - m; continue; }
      if (p.status !== 'pending') continue;
      const w = want[k] || (want[k] = { spec: r.spec, plans: 0, milli: 0, code: null, codeAt: null });
      const ct = p.createTime || p.createdAt, at = ct instanceof Date ? ct.toISOString() : String(ct || p._id || ''), pc = String(p.schemeCode || '');
      if (pc && (w.codeAt === null || at < w.codeAt)) { w.code = pc; w.codeAt = at; }   // 询价单号＝该规格最早一张待审计划的方案号
      w.milli += m; if (!seen[k]) { seen[k] = true; w.plans++; }
    }
  }
  const from = todayNo - 30, mg = {};
  (R.outs || []).forEach(x => {
    if (!x || !(x.okMilli > 0) || x.pendMilli > 0 || !isI(x.okSaleFen) || !isI(x.okCogsFen)) return;
    const dn = require('./bjday.js').bjDayNo(Date.parse(String(x.date) + 'T04:00:00Z'));
    if (!(dn > from && dn <= todayNo)) return;
    const a = mg[x.key] || (mg[x.key] = { fen: 0, milli: 0 }); a.fen += x.okSaleFen - x.okCogsFen; a.milli += x.okMilli;
  });
  return Object.keys(want).sort().map(k => ({ spec: want[k].spec, code: want[k].code, n: want[k].plans, milli: want[k].milli, availableMilli: Math.max(0, avail[k] || 0),
    avgMarginFenPerTon: mg[k] && mg[k].milli > 0 ? Math.round(mg[k].fen * 1000 / mg[k].milli) : null }));
}
// 公司级输入（问 AI 的 remindFor 与 aitrade 推送生产者共用一份）：实时在库层（带入库单号）、各规格最近出库日、入库明细、询价事实。
//   任何一块取不到就缺那一块（上面各条规则对缺的整项写暂不可用，不编）；plans 不是数组（没读到）则不给 inquiries，不拿空当没有。
function companyInput(orders, plans, prices, asOf, todayNo, book) {   // 问1297-12：book 同 liveInquiries；不传＝老行为
  const inp = { todayNo: todayNo };
  try { const live = typeof book === 'string' ? liveSpecs((orders || []).filter(o => o && String(o.stockOwner || '') === book), prices, asOf, book) : liveSpecs(orders, prices, asOf); if (live) inp.specs = live; } catch (err) { /* 调用方可回落封存快照 */ }
  try {
    const os = (orders || []).filter(o => o && !o.voided), dn = d => require('./bjday.js').bjDayNo(Date.parse(d + 'T04:00:00Z'));
    inp.lastOutDay = {}; inp.lastOutDate = {}; inp.inbound = [];
    os.forEach(o => (o.items || []).forEach(it => {
      if (o.mode === 'out' && typeof o.date === 'string' && it.spec) { const d = dn(o.date), sk = SPECKEY(it.spec); if (!(inp.lastOutDay[sk] >= d)) { inp.lastOutDay[sk] = d; inp.lastOutDate[sk] = o.date; } }   // A24：lastOutDate 与 lastOutDay 同键同规则，G17 出处显示 MM-DD   // 键用规格键（与 liveSpecs／g17 查表同口径），不用订单里的原始写法
      if (o.mode === 'in' && it.settled && Number(it.costPrice) > 0 && Number(it.weight) > 0) { const lf = listFenOn(prices, it.spec, o.date); if (lf !== null) inp.inbound.push({ code: o.code, spec: it.spec, milli: Math.round(it.weight * 1000), priceFen: Math.round(it.costPrice * 100), listFen: lf }); }
    }));
  } catch (err) { delete inp.lastOutDay; delete inp.lastOutDate; inp.inbound = []; }
  if (Array.isArray(plans)) { try { const q = liveInquiries(orders, plans, prices, asOf, todayNo, book); if (q) inp.inquiries = q; } catch (err) { /* G20 整项暂不可用 */ } }
  return inp;
}
module.exports = { companyInput: companyInput, unitOrders: unitOrders, liveInquiries: liveInquiries, liveSpecs: liveSpecs, liveSpecsBook: liveSpecs, listFenOn: listFenOn, build: build, g15: g15, g16: g16, g17: g17, g18: g18, g19: g19, g20: g20, g30: g30, tier30: tier30, G30_FREIGHT_FEN: G30_FREIGHT_FEN, RATE_FEN: RATE_FEN, NA: NA, DEF: DEF, KEYS: KEYS, FLOAT_KEYS: FLOAT_KEYS, cfgFrom: cfgFrom };
