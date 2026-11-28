// 生成文件，禁止手改：正本 cloudfunctions/ai/remind_order.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 5601862905b09abdb2fac07123c55f331fa524584545e2d4951179325bfb98b1
// 2026-10-16 G10～G14 盈利提醒（订单侧）：纯函数，不读库。api 与 ai 各一份同内容（lab/preflight 镜像门核）。
//   G10 利润过低（审批卡）  G11 卖低了（审批卡／问 AI）  G12 同规格价差（周报）  G13 运费吃利润（审批卡）  G14 磅差损耗（结算）
// 门槛走一份配置（提醒门槛页，领导可改）；金额全由系统算，读不到的不编、不出提醒。
const { specKey } = require('./speckey.js');
const VER = 'rm-1';
// 门槛默认值与提醒门槛页行序一致（后四行属 G15～G20，这里只给默认值与校验，不出规则）
const DEFS = {
  lowProfit: { v: 30, min: 0, max: 5000, name: '利润过低', unit: '元/吨' },
  lowPrice: { v: 30, min: 1, max: 5000, name: '卖低了', unit: '元/吨' },
  spread: { v: 30, min: 1, max: 5000, name: '同规格价差', unit: '元/吨' },
  freightShare: { v: 50, min: 1, max: 100, name: '运费吃利润', unit: '%' },
  scaleLoss: { v: 0.5, min: 0.05, max: 20, name: '结算少收', unit: '%' },
  holdA: { v: 30, min: 1, max: 365, name: '压库吃利润 一档', unit: '天' },
  holdB: { v: 60, min: 1, max: 730, name: '压库吃利润 二档', unit: '天' },
  idle: { v: 20, min: 1, max: 365, name: '滞销规格', unit: '天' },
  credit: { v: 85, min: 1, max: 100, name: '额度快用满', unit: '%' },
  marginDrop: { v: 1, min: 0.1, max: 50, name: '毛利率下滑', unit: '个点' },
  g18MinDiff: { v: 10, min: 1, max: 5000, name: '涨价没跟上', unit: '元/吨' },
  g30_nearDays: { v: 7, min: 1, max: 60, name: '快到保本天数', unit: '天' },   // 2026-11-08 问774 G30 四档提醒：页面行不展示，写入只走 setRemindCfg，范围与 ai/remind_stock.js KEYS 一致   // 2026-10-16 G18：页面行不展示，写入只走 setRemindCfg（合并时并入）
  // 2026-10-16 G22～G29（gc 趋势提醒）12 个门槛：内部名＝存储名，范围与 ai/remind_stock.js KEYS、remind_trend.js CFG_KEYS 一致，默认值＝remind_trend DEFAULTS（金额键存元，读时 ×100 成分）；页面不展示，写入只走 setRemindCfg
  g22_undercutTrades: { v: 3, min: 1, max: 50, name: '压价排行成交笔数', unit: '笔' },
  g22_undercutGapYuan: { v: 20, min: 0, max: 10000, name: '压价低于平均成交价', unit: '元/吨' },
  g22_lossTrades: { v: 3, min: 1, max: 50, name: '亏本客户成交笔数', unit: '笔' },
  g22_lossLowPerTonYuan: { v: 0, min: 0, max: 1000, name: '毛利很低线', unit: '元/吨' },
  g22_staleDays: { v: 30, min: 7, max: 365, name: '老客户断单天数', unit: '天' },
  g22_staleOrders: { v: 3, min: 2, max: 50, name: '老客户下单日数', unit: '日' },
  g22_staleFactor: { v: 2, min: 1, max: 20, name: '超过平时间隔倍数', unit: '倍' },
  g22_flowRatio: { v: 1.3, min: 1, max: 10, name: '进货比出货倍数', unit: '倍' },
  g22_flowNetTons: { v: 50, min: 1, max: 10000, name: '净增吨数', unit: '吨' },
  g22_voidCount: { v: 3, min: 1, max: 100, name: '作废单数', unit: '单' },
  g22_unbilledCount: { v: 1, min: 1, max: 100, name: '出库未开票单数', unit: '单' },
  g22_perDayMax: { v: 3, min: 1, max: 3, name: '主动提醒每人每天上限', unit: '条' }
};
const KEYS = Object.keys(DEFS);
// 存储键（aiconfig/CONFIG.remind 里的名字）：G10～G14 加 g10_ 这类前缀；压库两档、滞销与 G15～G20 共用同名键；后两行 G22～G29 暂定名
const STORE = { lowProfit: 'g10_lowProfit', lowPrice: 'g11_lowPrice', spread: 'g12_spread', freightShare: 'g13_freightShare', scaleLoss: 'g14_scaleLoss', holdA: 'holdAgeDays', holdB: 'bandLongDays', idle: 'slowDays', credit: 'creditUsedPct', marginDrop: 'marginDropPt', g18MinDiff: 'g18MinDiff', g30_nearDays: 'g30_nearDays', g22_undercutTrades: 'g22_undercutTrades', g22_undercutGapYuan: 'g22_undercutGapYuan', g22_lossTrades: 'g22_lossTrades', g22_lossLowPerTonYuan: 'g22_lossLowPerTonYuan', g22_staleDays: 'g22_staleDays', g22_staleOrders: 'g22_staleOrders', g22_staleFactor: 'g22_staleFactor', g22_flowRatio: 'g22_flowRatio', g22_flowNetTons: 'g22_flowNetTons', g22_voidCount: 'g22_voidCount', g22_unbilledCount: 'g22_unbilledCount', g22_perDayMax: 'g22_perDayMax' };
// 内部名 → 存储名的补丁（只含本次改的项）；开关留在 remind.off（键用内部名）
function toStore(patch) {
  const out = {};
  Object.keys(patch || {}).forEach(function (k) { if (k !== 'off' && STORE[k]) out[STORE[k]] = Number(patch[k]); });
  return out;
}
// 提醒门槛页的行（定稿预览 G10 配置页，顺序固定）：keys 是该行的数值项，开关用第一项的名字
const ROWS = [
  { key: 'lowProfit', keys: ['lowProfit'], name: '利润过低', sub: '每吨毛利低于', unit: '元' },
  { key: 'lowPrice', keys: ['lowPrice'], name: '卖低了', sub: '低于近 30 天平均成交价', unit: '元' },
  { key: 'spread', keys: ['spread'], name: '同规格价差', sub: '最低比最高低', unit: '元' },
  { key: 'freightShare', keys: ['freightShare'], name: '运费吃利润', sub: '占本单毛利', unit: '%' },
  { key: 'scaleLoss', keys: ['scaleLoss'], name: '结算少收', sub: '结算比出库少', unit: '%' },
  { key: 'holdA', keys: ['holdA', 'holdB'], name: '压库吃利润', sub: '库龄超过', unit: '天' },
  { key: 'idle', keys: ['idle'], name: '滞销规格', sub: '连续未出货', unit: '天' },
  { key: 'credit', keys: ['credit'], name: '额度快用满', sub: '已用达到', unit: '%' },
  { key: 'marginDrop', keys: ['marginDrop'], name: '毛利率下滑', sub: '环比下降', unit: '个点' }
];
function cfgOf(doc) {
  const out = {};
  KEYS.forEach(function (k) { const raw = doc ? doc[STORE[k]] : undefined, n = raw === null || raw === undefined || raw === '' ? NaN : Number(raw); out[k] = Number.isFinite(n) && n >= DEFS[k].min && n <= DEFS[k].max ? n : DEFS[k].v; });
  out.off = {};   // 每行右侧开关：关了的规则不出提醒（默认全开）
  KEYS.forEach(function (k) { if (doc && doc.off && doc.off[k] === true) out.off[k] = true; });
  return out;
}
// 改门槛：只收已知键、有限数、在范围内；任何一项不合格整次不收（不半改）
function patchCfg(cur, patch) {
  const next = Object.assign({}, cfgOf(cur));
  const ks = Object.keys(patch || {});
  if (!ks.length) return { ok: false, msg: '没有要改的门槛' };
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i], d = Object.prototype.hasOwnProperty.call(DEFS, k) ? DEFS[k] : undefined;   // 只认自有键，constructor／toString 这类原型链名不算
    if (k === 'off') {
      const po = patch.off;
      if (!po || typeof po !== 'object') return { ok: false, msg: '开关格式不对' };
      const nk = Object.keys(po);
      for (let j = 0; j < nk.length; j++) { if (!Object.prototype.hasOwnProperty.call(DEFS, nk[j]) || typeof po[nk[j]] !== 'boolean') return { ok: false, msg: '没有这个开关' }; if (po[nk[j]]) next.off[nk[j]] = true; else delete next.off[nk[j]]; }
      continue;
    }
    if (!d) return { ok: false, msg: '没有这个门槛' };
    const n = Number(patch[k]);
    if (!Number.isFinite(n) || n < d.min || n > d.max || (Number.isInteger(d.v) && Number.isInteger(d.min) && !Number.isInteger(n))) return { ok: false, msg: d.name + '要在 ' + d.min + '～' + d.max + ' ' + d.unit + ' 之间' };
    next[k] = n;
  }
  if (next.holdA >= next.holdB) return { ok: false, msg: '压库两档要一档小于二档' };
  return { ok: true, cfg: next };
}
function r1(v) { return Math.round(v * 10) / 10; }
function num(v, d) {
  if (!Number.isFinite(v)) return '暂不可用';
  const x = Math.round(v * Math.pow(10, d || 0)) / Math.pow(10, d || 0);
  const s = Math.abs(x).toFixed(d || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (x < 0 ? '-' : '') + s;
}
function num1(v) { const s = num(v, 1); return s.replace(/\.0$/, ''); }
function tonsOf(rows) { let t = 0; (rows || []).forEach(function (r) { const w = Number(r.weight) || 0; if (w > 0) t += w; }); return Math.round(t * 1000) / 1000; }
function cell(l, n, cls) { return { l: l, n: n, cls: cls || '' }; }

// 出处：真批次号（本单扣到的成本层的入库单号）＋「先进先出」；取不到批次号只写「先进先出」，不写通用占位
function lotLabel(lots) {
  const a = Array.isArray(lots) ? lots.filter(Boolean) : [];
  if (!a.length) return '先进先出';
  return '批次 ' + (a.length > 2 ? a[0] + ' 等 ' + a.length + ' 批' : a.join('、')) + ' · 先进先出';
}
// —— G10 利润过低：账面（先进先出）与整体（加权平均进价）每吨毛利，任一低于门槛即提醒 ——
function g10(pl4, g06, tons, cfg, opt) {
  const th = cfg.lowProfit; if (cfg.off && cfg.off.lowProfit) return null;
  if (!pl4 || pl4.status !== 'ok' || !Number.isSafeInteger(pl4.fifoGrossFen) || !(tons > 0)) return null;
  const book = pl4.fifoGrossFen / 100 / tons;
  const wholeOk = g06 && g06.status === 'ok' && Number.isSafeInteger(g06.wholeFen);
  const whole = wholeOk ? g06.wholeFen / 100 / tons : null;
  const low = book < th || (whole !== null && whole < th);
  if (!low) return null;
  const unit = !!(opt && opt.unit);
  const cells = unit ? [cell('门槛', num1(th))] : [cell('账面毛利', num1(book), book < 0 ? 'neg' : ''), cell('整体毛利', whole === null ? '暂不可用' : num1(whole), whole !== null && whole < 0 ? 'neg' : ''), cell('门槛', num1(th))];
  return { id: 'g10', kind: 'lowProfit', title: '这单每吨毛利低于门槛', cells: cells, label: lotLabel(opt && opt.lots), act: '看测算',
    impactFen: unit ? null : Math.round(pl4.fifoGrossFen), mag: unit ? 0 : Math.round(Math.max(0, th - (whole !== null && whole < book ? whole : book)) * tons * 100), bookTon: unit ? null : r1(book), wholeTon: unit || whole === null ? null : r1(whole), th: th };
}

// —— G11 卖低了：本单价对近 30 天同规格成交加权均价、该客户上次价；orders 由调用方按权限范围给（分公司领导只给本单位） ——
function dayAdd(ymd, n) { const t = Date.parse(ymd + 'T00:00:00Z'); return new Date(t + n * 86400e3).toISOString().slice(0, 10); }
function priceFacts(p, orders, today, cfg, opt) {
  const th = cfg.lowPrice, unit = !!(opt && opt.unit), from = dayAdd(today, -29);
  const party = String((p && (p.customerName || p.party)) || '');
  const selfIds = [String(p && p._id || '\u0000'), String(p && p.schemeCode || '\u0000')];
  const by = {};
  (p && p.rows || []).forEach(function (r) {
    const w = Number(r.weight) || 0, q = Number(r.quotePrice) || 0; if (!(w > 0) || !(q > 0)) return;
    const k = specKey(r.spec); if (!k) return;
    const a = by[k] || (by[k] = { k: k, spec: String(r.spec), s: 0, w: 0 }); a.s += q * w; a.w += w;
  });
  const keys = Object.keys(by); if (!keys.length) return [];
  const out = [];
  keys.forEach(function (k) {
    const a = by[k], sale = a.s / a.w;
    let ps = 0, pw = 0, n = 0, last = null;
    (orders || []).forEach(function (o) {
      if (!o || o.voided === true || (o.mode !== 'out' && o.mode !== 'direct') || o.channel === 'internal') return;
      if (selfIds.indexOf(String(o.planId || '')) >= 0 || selfIds.indexOf(String(o.planCode || '')) >= 0) return;
      const d = String(o.date || ''); if (d < from || d > today) return;
      (o.items || []).forEach(function (it) {
        if (specKey(it.spec) !== k) return;
        const pr = Number(it.salePrice) || 0, w = Number(it.weight) || 0; if (!(pr > 0) || !(w > 0)) return;
        ps += pr * w; pw += w; n++;
      });
    });
    (orders || []).forEach(function (o) {
      if (!o || o.voided === true || (o.mode !== 'out' && o.mode !== 'direct') || o.channel === 'internal' || !party || String(o.party || '') !== party) return;
      if (selfIds.indexOf(String(o.planId || '')) >= 0 || selfIds.indexOf(String(o.planCode || '')) >= 0) return;
      (o.items || []).forEach(function (it) {
        if (specKey(it.spec) !== k) return;
        const pr = Number(it.salePrice) || 0; if (!(pr > 0)) return;
        if (!last || String(o.date || '') > last.date) last = { date: String(o.date || ''), price: pr, code: String(o.code || '') };
      });
    });
    const avg = n >= 3 && pw > 0 ? ps / pw : null;
    const lastP = !unit && last ? last.price : null;
    const dAvg = avg !== null ? avg - sale : null, dLast = lastP !== null ? lastP - sale : null;
    if (!(opt && opt.all) && !((dAvg !== null && dAvg >= th) || (dLast !== null && dLast >= th))) return;   // all：问 AI 时不触发也要给数
    out.push({ spec: a.spec, sale: r1(sale), avg: avg === null ? null : r1(avg), last: lastP, lastDate: last ? last.date : '', lastCode: last ? last.code : '', n: n, dAvg: dAvg === null ? null : r1(dAvg), dLast: dLast, tons: a.w, worst: Math.max(dAvg || 0, dLast || 0) });
  });
  out.sort(function (x, y) { return y.worst - x.worst; });
  return out;
}
function g11(p, orders, today, cfg, opt) {
  if (cfg.off && cfg.off.lowPrice) return null;
  const f = priceFacts(p, orders, today, cfg, opt); if (!f.length) return null;
  const w = f[0], multi = f.length > 1 || (p.rows || []).length > 1;
  const byAvg = w.dAvg !== null && w.dAvg >= cfg.lowPrice;
  const cells = [cell('本单价', num1(w.sale), 'warn')];
  if (byAvg || w.dLast === null) {
    if (w.avg !== null) cells.push(cell('近 30 天平均成交价', num1(w.avg)));
    if (w.last !== null) cells.push(cell('该客户上次', num1(w.last)));
  } else { cells.push(cell('上次价', num1(w.last)), cell('差', '-' + num1(w.dLast), 'neg')); }   // 只比客户上次价低：三格 本单价／上次价／差（预览 G11 问 AI 卡）
  const title = byAvg ? '售价比近 30 天同规格平均成交价低 ' + num1(w.dAvg) + ' 元/吨' : '售价比这个客户上次价低 ' + num1(w.dLast) + ' 元/吨';
  return { id: 'g11', kind: 'lowPrice', title: (multi ? w.spec + ' ' : '') + title, cells: cells, label: byAvg ? '成交 近 30 天 ' + w.n + ' 笔' : '成交 ' + w.lastDate + (w.lastCode ? ' · ' + w.lastCode : ''), act: '看测算',
    impactFen: Math.round(Math.max(w.dAvg || 0, w.dLast || 0) * w.tons * 100), mag: Math.round(Math.max(w.dAvg || 0, w.dLast || 0) * w.tons * 100), th: cfg.lowPrice, spec: w.spec };
}

// —— 问 AI「这单价格合适吗」：不触发也给三格，触发再带提醒条（同一份 priceFacts，不另算） ——
function priceCheck(p, orders, today, cfg, opt) {
  const f = priceFacts(p, orders, today, cfg, Object.assign({}, opt || {}, { all: true }));
  if (!f.length) return { status: 'unavailable', label: '暂不可算', cells: [], strip: null, th: cfg.lowPrice };
  const w = f[0], strip = g11(p, orders, today, cfg, opt);
  if (w.avg === null && w.last === null) return { status: 'unavailable', label: '暂不可算', cells: [], strip: null, th: cfg.lowPrice };   // 没有可比的成交，不说「在区间内」
  const cells = [cell('本单价', num1(w.sale), 'warn')];
  if (w.avg !== null) cells.push(cell('近 30 天平均成交价', num1(w.avg)));
  if (w.last !== null) cells.push(cell('该客户上次', num1(w.last)));
  return { status: 'ok', spec: w.spec, cells: cells, strip: strip, th: cfg.lowPrice, n: w.n, lastDate: w.lastDate, hasAvg: w.avg !== null, hasLast: w.last !== null };
}

// —— G12 同周同规格业务经理间价差（周报封存事实） ——
function spreadFacts(orders, start, end, cfg) {
  const out = { ver: VER, th: cfg.spread, start: start, end: end, specs: [], dealN: 0, top: null };
  if (cfg.off && cfg.off.spread) return out;
  const by = {};
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true || (o.mode !== 'out' && o.mode !== 'direct') || o.channel === 'internal' || o.stockOwner) return;
    const d = String(o.date || ''); if (d < start || d > end) return;
    const mgr = String(o.salesManager || o.salesOpenid || ''); if (!mgr) return;
    (o.items || []).forEach(function (it) {
      const pr = Number(it.salePrice) || 0, w = Number(it.weight) || 0; if (!(pr > 0) || !(w > 0)) return;
      const k = specKey(it.spec); if (!k) return;
      const s = by[k] || (by[k] = { spec: String(it.spec), m: {}, n: 0 });
      const m = s.m[mgr] || (s.m[mgr] = { name: mgr, s: 0, w: 0 });
      m.s += pr * w; m.w += w; s.n++;
    });
  });
  Object.keys(by).forEach(function (k) {
    const s = by[k], ms = Object.keys(s.m).map(function (x) { return s.m[x]; }).filter(function (m) { return m.w > 0; }).map(function (m) { return { name: m.name, price: m.s / m.w }; });
    if (ms.length < 2) return;
    ms.sort(function (a, b) { return b.price - a.price || (a.name < b.name ? -1 : 1); });
    const hi = ms[0], lo = ms[ms.length - 1], sp = hi.price - lo.price;
    out.dealN += s.n;
    if (!out.top || sp > out.top.spread || (sp === out.top.spread && s.spec < out.top.spec)) out.top = { spec: s.spec, hi: r1(hi.price), hiBy: hi.name, lo: r1(lo.price), loBy: lo.name, spread: r1(sp), n: s.n };   // 没触发也要给三格（预览「没触发」）
    if (sp >= cfg.spread) out.specs.push({ spec: s.spec, hi: r1(hi.price), hiBy: hi.name, lo: r1(lo.price), loBy: lo.name, spread: r1(sp), n: s.n });
  });
  out.specs.sort(function (a, b) { return b.spread - a.spread || (a.spec < b.spec ? -1 : 1); });
  return out;
}
// 周报一节的三格：触发与否都有最高/最低/价差；没有两位以上经理同规格成交就是 null（整块不出，不写 0）
function g12Top(f) { const t = f && f.top; if (!t) return null; return { spec: t.spec, title: t.spec + ' 本周成交价（元/吨）', cells: [cell('最高价', num1(t.hi)), cell('最低价', num1(t.lo)), cell('价差', num1(t.spread))] }; }
function g12(f) {
  if (!f || !f.specs || !f.specs.length) return null;
  const w = f.specs[0];
  return { id: 'g12', kind: 'spread', title: '同周同规格，业务经理之间报价差得多', spec: w.spec,
    cells: [cell('最高 ' + w.hiBy, num1(w.hi)), cell('最低 ' + w.loBy, num1(w.lo), 'warn'), cell('门槛', num1(f.th)), cell('价差（元/吨）', num1(w.spread))], hi: w.hiBy, lo: w.loBy, th: f.th,
    label: '本周成交 ' + w.spec + ' 共 ' + w.n + ' 笔', act: '看测算', impactFen: Math.round(w.spread * 100), mag: Math.round(w.spread * 100) };
}

// —— G13 运费吃利润：我方送货的运费总额占本单账面毛利的比例（毛利为正才算；亏损由 G10／G08 管） ——
function g13(p, pl4, tons, cfg, opt) {
  if (cfg.off && cfg.off.freightShare) return null;
  if (!p || p.delivery !== 'ship' || !pl4 || pl4.status !== 'ok' || !Number.isSafeInteger(pl4.fifoGrossFen) || !(tons > 0)) return null;
  const fr = Math.max(0, Number(p.freight) || 0); if (!(fr > 0)) return null;
  const gross = pl4.fifoGrossFen / 100; if (!(gross > 0)) return null;
  const total = fr * tons, pct = total / gross * 100;
  if (pct < cfg.freightShare) return null;
  const unit = !!(opt && opt.unit);
  const cells = unit ? [cell('门槛', num(cfg.freightShare) + '%')] : [cell('本单毛利', num(gross)), cell('运费', num(total), 'warn'), cell('占比', num(pct) + '%', 'neg'), cell('门槛', num(cfg.freightShare) + '%')];
  return { id: 'g13', kind: 'freight', title: g13Title(cfg.freightShare), cells: cells, label: '运费 ' + num1(fr) + ' 元/吨 × ' + num1(tons) + ' 吨', act: '去原单',
    impactFen: unit ? null : Math.round(total * 100), mag: unit ? 0 : Math.round(total * 100), pct: unit ? null : Math.round(pct), th: cfg.freightShare };
}
// 标题随门槛：门槛不是 50 时不写「一半」
function g13Title(th) { return th === 50 ? '运费吃掉了这单一半以上的毛利' : '运费占这单毛利 ' + num(th) + '% 以上'; }

// —— G14 磅差损耗：结算吨位比出库少且超过门槛 ——
function scaleFacts(outT, setT, price, cfg) {
  if (cfg.off && cfg.off.scaleLoss) return null;
  const o = Number(outT), s = Number(setT);
  if (!(o > 0) || !(s >= 0) || !Number.isFinite(o) || !Number.isFinite(s)) return null;
  const diff = Math.round((o - s) * 1000) / 1000;
  if (!(diff > 0)) return null;
  const pct = diff / o * 100; if (pct < cfg.scaleLoss) return null;
  const pr = Number(price) || 0;
  return { outT: o, setT: s, diffT: diff, pct: Math.round(pct * 100) / 100, shortYuan: pr > 0 ? Math.round(diff * pr) : null, th: cfg.scaleLoss };
}
function g14(f, code) {   // code＝出库单号，写进出处（有就写，没有只写「出库单对照结算单」，不用「·」串字段）
  if (!f) return null;
  const cells = [cell('出库', num(f.outT, 2)), cell('结算', num(f.setT, 2)), cell('少收吨', num(f.diffT, 2), 'neg'), cell('少收额', f.shortYuan === null ? '暂不可用' : num(f.shortYuan), 'neg')];
  return { id: 'g14', kind: 'scale', title: '结算吨位比出库少，超出门槛', cells: cells, label: code ? '出库单 ' + String(code) + ' 对照结算单' : '出库单对照结算单', act: '去原单', impactFen: f.shortYuan === null ? null : f.shortYuan * 100, mag: f.shortYuan === null ? 0 : f.shortYuan * 100, th: f.th };
}

// —— 今天的提醒：按金额影响从大到小，每人每天最多 3 条，22 点到次日 7 点不出 ——
const CAP = 3;
function quiet(hour) { return hour >= 22 || hour < 7; }
function pickToday(items, opt) {
  const o = opt || {}, cap = Math.max(0, Math.min(CAP, o.cap === undefined ? CAP : o.cap) - (Number(o.sentToday) || 0));
  const hr = o.hour === undefined || o.hour === null || o.hour === '' ? NaN : Number(o.hour);
  if (!Number.isFinite(hr) || quiet(hr)) return { quiet: true, items: [], more: 0 };
  const arr = (items || []).filter(function (x) { return x && x.id; }).slice().sort(function (a, b) { return Math.abs(Number.isFinite(b.mag) ? b.mag : b.impactFen || 0) - Math.abs(Number.isFinite(a.mag) ? a.mag : a.impactFen || 0) || (a.key < b.key ? -1 : 1); });
  return { quiet: false, items: arr.slice(0, cap), more: Math.max(0, arr.length - cap) };
}
module.exports = { VER, DEFS, KEYS, STORE, toStore, ROWS, CAP, cfgOf, patchCfg, tonsOf, g10, priceFacts, g11, priceCheck, spreadFacts, g12, g12Top, g13, g13Title, scaleFacts, g14, pickToday, quiet, num, num1 };
