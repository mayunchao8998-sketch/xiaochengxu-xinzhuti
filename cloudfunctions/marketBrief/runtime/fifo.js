// 生成文件，禁止手改：正本 cloudfunctions/ai/fifo.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 f1cc1307c83c7ae363f6821a080b6fd92fec05a38f4d46e0f7016b7c94475cbe
// 生成文件，禁止手改：正本 shared/fifo.js，由 tools/gen_shared.py 生成。正本 sha256 1460a900fd5a30bdda93997e1b90255e4a649eeafbfb369df60f0811a29ddcd7
// 先进先出盈亏引擎（V1-2 正本，2026-10-03；任务书 V1-2 / 原 C3）。**盈亏唯一服务**：出库成本（COGS）、毛利、盈亏资金成本只从这里出。
// 纯函数、无副作用、不依赖平台 API；镜像由 tools/gen_shared.py 生成，禁止手改。
// 2026-10-11 用户终定：在库货值、库存均价也改先进先出——price.stockRemain / kpi.avgAsOf 取本引擎的剩余层（fifoLayerLeft）；额度占用 fundUsed（累计采购额）不动，看板整块冻结之外的口径照此。
//
// 口径（C3 + 09-29 方案第三、十二节 + 手册 04 D05～D11）：
//   · 成本层 = 一张有效入库单的**一行**（行级，同单两行两个价就是两层，D05）；直发不进层、作废不算。
//     层成本 = costOf(行, 单) 给的金额（已结算用实际价，未结算按入库当日指导价暂估，标 est）；取不到价的层 costFen = null。
//   · 追加式订正（单上带 correctsCode）按**原单号 + 规格键**抵回原单：负吨从原单同规格的最后一行往前扣，层成本按层单价同比例减（层单价不变）；
//     正吨（补记）作原单同日、排在原单各行之后的一层，成本按它自己的行取价。找不到原单 → issues 记 CORR_ORPHAN，不入账；负吨扣过头 → CORR_EXCESS。
//     出库订正同理并回原出库行（带了 saleAmount 就加它，没带按原行售价同比例减）。
//   · 出库按（业务日、单号、行号）从早到晚逐行分配；每行先扣**此前已入库**（入库日 < 出库日）的层，按（入库日、单号、行号）从老到新；
//     后来的入库不回填早先的出库（D06）。只剩同一天入库的货能对：当天先后不明，扣住同日那层（held），这部分列待定 SAME_DAY，不算成本也不算毛利；
//     再不够的列 UNMATCHED（此前无货）。扣到取不到价的层 → 那部分列 UNPRICED。没录售价（saleAmount 缺、0、认不出）的整行列 NO_SALE。
//   · 待定的部分「数量 / 收入 / 成本 / 毛利」同组移出（手册 02 §3）：收入按吨同比例拆，用累计分配到分。
//   · 金额一律整数分；一层的成本按**累计分配**（cents.cumCents），这一层扣完时各次之和恰好等于层成本（D08），不逐次各自四舍五入。
//   · 资金成本 = Σ 扣到的吨 × (出库日 − 入库日) 天 × 费率（分/吨/天，调用方从配置传 rateFen）；没给费率 → null，不当 0（D09）。
//   · 直发：不进层，成本 = 它自己的行取价，售价 = 它的 saleAmount；取不到价 → UNPRICED，没售价 → NO_SALE。
// 契约：
//   fifoBuild(orders, costOf, opt) → R。costOf(item, order) 回 lineCost 同形 { amount, priced, settled }；
//     opt：{ asOf:'YYYY-MM-DD'（只认 ≤ asOf 的单据；缺省全收）, rateFen:整数分/吨/天 或 null }。
//     R = { ver, asOf, layers[], outs[], direct[], issues[] }，outs/direct 每行带 src（原单引用，只读）供调用方按单位、经理、期间筛。
//   fifoSum(R, pred) → ProfitResult 同形汇总（pred(line) 为真才算；缺省全算）。
//   fifoLeft(R) → { 规格键: { milli, pricedMilli, costFen, est } }：各层剩余（仅供盈亏试算，不是在库货值）。
//   fifoLayerLeft(R) → [{ key, id, code, line, date, dayNo, milli, left, leftFen, unit, est }]：逐层剩余（2026-10-11 在库货值改先进先出：stockRemain / 周报库龄货值从这里取层）。
//     left 剩余毫吨；leftFen 剩余成本（整数分，取不到价的层为 null）；unit 层进价（元/吨，取不到价为 null）；按层顺序（入库日、单号、行号）。
//   fifoShadow(R, queue, opt) → 影子分配（计划试算，D10 / 第十二节①）：queue 按服务端提交先后排好，逐个从剩余层里扣，**不改 R**。
'use strict';
const { specKey, isCoil, COIL_TOL } = require('./speckey.js');
const { toMilli, toCents, cumCents } = require('./cents.js');
const { bjDayNo, ymdOk } = require('./bjday.js');

const FIFO_VER = 'fifo-c3-1';
// 2026-11-08 问820：算数的分配种类。ok＝正常配上；COIL_EXCESS＝盘螺出多于入、超出在磅差 COIL_TOL 内，按该规格最后一批进价计成本；
//   BORROW＝非盘螺出库超出当时库存、之后同规格有入库，缺的部分由之后最早的一批补还，按那一批进价计成本。三类都计入毛利。
const OK_KIND = { ok: true, COIL_EXCESS: true, BORROW: true };
const okKind = k => OK_KIND[k] === true;
const LINE_GAP = 1000;   // 补记层 / 补记出库行的行号 = 1000 + 订正单里的行号，排在原单各行之后

function isInt(n) { return typeof n === 'number' && Number.isSafeInteger(n); }
// round(a×b/c)，a、b、c 非负整数，远离零取半；同 cents.js 内部算法，避免 a×b 超 2^53
function mulDiv(a, b, c) {
  const q = Math.floor(a / c), r = a % c;
  const p = r * b, f = Math.floor(p / c), rem = p - f * c;
  return q * b + f + (rem * 2 >= c ? 1 : 0);
}
function sgnMulDiv(x, b, c) { return x < 0 ? -mulDiv(-x, b, c) : mulDiv(x, b, c); }
function cmpPos(a, b) {
  return a.dayNo - b.dayNo || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || a.line - b.line;
}
function saleOf(it) {
  const v = it ? it.saleAmount : undefined;
  if (v === undefined || v === null || v === '') return null;
  return toCents(v);
}

// 问1081-05：出库是否计入在库与毛利——以闻喜库有没有填数为准（10-25 用户定）：出库单 wxStatus 为 kconfirm（传齐待库管确认）、done（库管已确认）、
//   recheck（复核中，数已填过），或 wbConfirmed 为真，才算有填数；其余（pending／空）未填，不计入。入库、直发、订正单不受此限。判断只此一处，四处读口共用。
function wxCounted(o) {
  if (!o || o.mode !== 'out' || o.correctsCode) return true;
  return o.wbConfirmed === true || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wxStatus === 'recheck';
}
function fifoBuild(orders, costOf, opt) {
  if (opt && opt.attribution === 'booking') return fifoBooking(orders, costOf, opt);
  const o0 = opt || {};
  const asOf = ymdOk(o0.asOf) ? o0.asOf : '';
  const rateFen = isInt(o0.rateFen) && o0.rateFen >= 0 ? o0.rateFen : null;
  const issues = [], layers = [], outs = [], direct = [];
  const lotBy = {}, outBy = {};   // 原单号 → 该单的层 / 出库行
  const corrs = [];
  const docs = (Array.isArray(orders) ? orders : []).filter(o => o && o.voided !== true && (o.mode === 'in' || o.mode === 'out' || o.mode === 'direct') && wxCounted(o));
  docs.forEach(o => {
    const date = String(o.date || '');
    if (!ymdOk(date)) { issues.push({ code: 'BAD_DATE', order: String(o.code || o._id || ''), date: date }); return; }
    if (asOf && date > asOf) return;
    const code = String(o.code || '');
    const corr = String(o.correctsCode || '');
    (Array.isArray(o.items) ? o.items : []).forEach((it, i) => {
      const milli = toMilli(it && it.weight);
      if (milli === null) { issues.push({ code: 'BAD_QTY', order: code, line: i }); return; }
      if (milli === 0) return;
      const key = specKey(it && it.spec);
      if (!key) { issues.push({ code: 'BAD_SPEC', order: code, line: i }); return; }
      const base = { code: code, line: i, date: date, dayNo: bjDayNo(date), key: key, spec: String(it.spec || ''), milli: milli, src: o, item: it };
      if (corr) { corrs.push(Object.assign(base, { mode: o.mode, target: corr })); return; }
      if (milli < 0) { issues.push({ code: 'NEG_QTY', order: code, line: i }); return; }
      if (o.mode === 'in') {
        const lc = costOf(it, o) || {};
        const L = Object.assign(base, { costFen: lc.priced ? toCents(lc.amount) : null, est: lc.settled !== true });
        if (L.costFen !== null && L.costFen < 0) L.costFen = null;
        layers.push(L); (lotBy[code] = lotBy[code] || []).push(L);
      } else if (o.mode === 'out') {
        const X = Object.assign(base, { saleFen: saleOf(it) });
        outs.push(X); (outBy[code] = outBy[code] || []).push(X);
      } else {
        const lc = costOf(it, o) || {};
        direct.push(Object.assign(base, { saleFen: saleOf(it), costFen: lc.priced ? toCents(lc.amount) : null, est: lc.settled !== true }));
      }
    });
  });
  // 订正并回原单（按订正单自己的先后，同一原单多笔订正依次作用）
  corrs.sort(cmpPos).forEach(c => {
    const issue = { order: c.code, line: c.line, target: c.target, milli: c.milli };
    if (c.mode === 'direct') {   // 直发不进层：订正作为同一原单的一行（负吨、负金额）直接参与汇总
      const lc = costOf(c.item, c.src) || {};
      direct.push(Object.assign(c, { code: c.target, line: LINE_GAP + c.line, saleFen: saleOf(c.item), costFen: lc.priced ? toCents(lc.amount) : null, est: lc.settled !== true }));
      return;
    }
    const pool = (c.mode === 'in' ? lotBy : outBy)[c.target];
    const cand = (pool || []).filter(x => x.key === c.key);
    if (!cand.length) { issues.push(Object.assign({ code: 'CORR_ORPHAN' }, issue)); return; }
    const head = cand[0];
    if (c.milli > 0) {   // 补记：原单同日、排在原单各行之后的一行
      const add = { code: c.target, line: LINE_GAP + c.line, date: head.date, dayNo: head.dayNo, key: c.key, spec: c.spec, milli: c.milli, src: c.src, item: c.item, corrOf: c.target };
      if (c.mode === 'in') {
        const lc = costOf(c.item, c.src) || {};
        const L = Object.assign(add, { costFen: lc.priced ? toCents(lc.amount) : null, est: lc.settled !== true });
        if (L.costFen !== null && L.costFen < 0) L.costFen = null;
        layers.push(L); pool.push(L);
      } else {
        const X = Object.assign(add, { saleFen: saleOf(c.item) });
        outs.push(X); pool.push(X);
      }
      return;
    }
    // 冲减：从原单同规格最后一行往前扣
    let need = -c.milli;
    const own = saleOf(c.item);
    for (let i = cand.length - 1; i >= 0 && need > 0; i--) {
      const x = cand[i];
      if (x.milli <= 0) continue;
      const take = Math.min(need, x.milli);
      if (c.mode === 'in') {
        if (x.costFen !== null) x.costFen -= mulDiv(x.costFen, take, x.milli);
      } else if (own === null && x.saleFen !== null) {
        x.saleFen -= sgnMulDiv(x.saleFen, take, x.milli);
      }
      x.milli -= take; need -= take;
    }
    if (c.mode === 'out' && own !== null) {   // 订正单自带售价（负数）：整笔加到被冲的最后一行
      const x = cand[cand.length - 1];
      x.saleFen = x.saleFen === null ? null : x.saleFen + own;
    }
    if (need > 0) issues.push(Object.assign({ code: 'CORR_EXCESS', left: need }, issue));
  });
  // 逐规格重放
  const lotsOf = {};
  layers.sort(cmpPos).forEach(L => { L.used = 0; L.id = L.code + '#' + L.line; (lotsOf[L.key] = lotsOf[L.key] || []).push(L); });
  const excOf = {};
  outs.sort(cmpPos).forEach(X => {
    X.allocs = [];
    let need = X.milli > 0 ? X.milli : 0;
    const lots = lotsOf[X.key] || [];
    const takeFrom = (L, kind) => {
      const take = Math.min(need, L.milli - L.used);
      if (take <= 0) return;
      const fen = L.costFen === null ? null : cumCents(L.costFen, L.milli, L.used, take);
      L.used += take; need -= take;
      X.allocs.push({ lot: L.id, milli: take, fen: fen, est: L.est, days: X.dayNo - L.dayNo, kind: kind === 'ok' && fen === null ? 'UNPRICED' : kind });
    };
    for (let i = 0; i < lots.length && need > 0; i++) if (lots[i].dayNo < X.dayNo) takeFrom(lots[i], 'ok');
    for (let i = 0; i < lots.length && need > 0; i++) if (lots[i].dayNo === X.dayNo) takeFrom(lots[i], 'SAME_DAY');
    if (need > 0 && isCoil(X.spec)) {
      // 盘螺磅差：此前有过入库，累计超出在入库吨 COIL_TOL 内按最后一批进价计成本；（问1166 起不再封顶：出库超出入库的部分一律按最后一批进价计成本）
      const prior = lots.filter(L => L.dayNo <= X.dayNo && L.milli > 0);   // 问834：订正冲减到 0 吨的层不能当「最后一批」（除零）
      if (prior.length) {
        const base = prior.reduce((n, L) => n + L.milli, 0), cum = (excOf[X.key] || 0) + need, L = prior[prior.length - 1];
        // 问1166：出库单填多少就记多少，不再按 COIL_TOL 封顶、不再记 UNMATCHED；超出部分一律按该规格最后一批进价计成本。旧：const within = cum <= base * COIL_TOL + 1e-6;
        const within = true;
        const fen = L.costFen === null ? null : mulDiv(L.costFen, need, L.milli);
        if (within) excOf[X.key] = cum;
        X.allocs.push({ lot: null, ref: within ? L.id : undefined, milli: need, fen: within ? fen : null, est: within ? L.est : false, days: within ? X.dayNo - L.dayNo : null, kind: within ? (fen === null ? 'UNPRICED' : 'COIL_EXCESS') : 'UNMATCHED', coilBase: base, coilCum: cum });
        need = 0;
      }
    } else if (need > 0) {
      // 借货补还：之后同规格有入库，缺的部分由之后最早的一批补还，按那一批的进价
      for (let i = 0; i < lots.length && need > 0; i++) if (lots[i].dayNo > X.dayNo) {
        const L = lots[i], take = Math.min(need, L.milli - L.used);
        if (take <= 0) continue;
        const fen = L.costFen === null ? null : cumCents(L.costFen, L.milli, L.used, take);
        L.used += take; need -= take;
        X.allocs.push({ lot: L.id, milli: take, fen: fen, est: L.est, days: X.dayNo - L.dayNo, kind: fen === null ? 'UNPRICED' : 'BORROW' });
      }
    }
    if (need > 0) X.allocs.push({ lot: null, milli: need, fen: null, est: false, days: null, kind: 'UNMATCHED' });
    settleLine(X, rateFen);
  });
  direct.forEach(D => {
    D.allocs = [{ lot: null, milli: D.milli, fen: D.costFen, est: D.est, days: 0, kind: D.costFen === null ? 'UNPRICED' : 'ok' }];
    settleLine(D, rateFen);
  });
  return { ver: FIFO_VER, asOf: asOf, rateFen: rateFen, layers: layers, outs: outs, direct: direct, issues: issues };
}

// 显式周报归期模式：同一权威服务、同一costOf/累计分摊/settleLine。
// 只在booking开启：按事件日处理，订正不重写原出库。未用成本槽可移除，
// 退货释放原分配槽；触及已扣用量的负入库、订正链和booking影子试算不支持。
function bookingCents(total, quantity, before, take) {
  const n = cumCents(total, quantity, before, take);
  if (!isInt(n)) throw Error('UNSAFE_ALLOCATION');
  return n;
}
function fifoBooking(orders, costOf, opt) {
  const asOf = ymdOk(opt.asOf) ? opt.asOf : '';
  const rateFen = isInt(opt.rateFen) && opt.rateFen >= 0 ? opt.rateFen : null;
  const R = { ver: FIFO_VER + '-booking-1', attribution: 'booking', ready: true, asOf, rateFen, layers: [], outs: [], direct: [], issues: [], _exc: Object.create(null) };
  const issue = (code, x) => { R.issues.push({ code, order: x && x.code || '', target: x && x.target || '' }); };
  const borrowQ = Object.create(null), heads = Object.create(null), events = [], seenIds = new Set(), refs = Object.create(null);
  const docs = Array.isArray(orders) ? orders : [];
  try {
    docs.forEach(o => {
      if (!o || !['in', 'out', 'direct'].includes(o.mode)) return;
      if (!wxCounted(o)) return;   // 问1081-05：出库没有闻喜库填数不计入
      if (!ymdOk(o.date)) { issue('BAD_DATE', o); return; }
      if (asOf && o.date > asOf) return;
      if (typeof o.code !== 'string' || !o.code || !Array.isArray(o.items)) { issue('BAD_EVENT', o); return; }
      if (heads[o.code] || (o._id && seenIds.has(o._id))) { issue('DUPLICATE_EVENT', o); return; }
      heads[o.code] = o; if (o._id) seenIds.add(o._id);
    });
    Object.keys(heads).forEach(code => {
      const o = heads[code];
      if (o.voided === true) return;
      const target = o.correctsCode;
      if (target && heads[target] && heads[target].voided === true) return;
      if (target && (typeof target !== 'string' || !heads[target])) { issue('CORR_ORPHAN', o); return; }
      if (target && heads[target].correctsCode) { issue('CORR_CHAIN', o); return; }
      if (target && heads[target].mode !== o.mode) { issue('CORR_MODE', o); return; }
      if (target && (o.orgUnit || heads[target].orgUnit) && o.orgUnit !== heads[target].orgUnit) { issue('CORR_SCOPE', o); return; }
      o.items.forEach((it, line) => {
        const milli = toMilli(it && it.weight), key = specKey(it && it.spec);
        if (milli === null || !key) { issue(milli === null ? 'BAD_QTY' : 'BAD_SPEC', o); return; }
        if (!milli) return;
        if (milli < 0 && !target) { issue('NEG_QTY', o); return; }
        events.push({ code, line, date: o.date, dayNo: bjDayNo(o.date), key, spec: String(it.spec), milli, src: o, item: it, mode: o.mode, target: target || null });
      });
    });
    // 入库同日先建层，出库仍标SAME_DAY，不从稳定单号猜实际先后。
    events.sort((a, b) => a.dayNo - b.dayNo || (a.mode === 'in' ? 0 : 1) - (b.mode === 'in' ? 0 : 1) || cmpPos(a, b));
    const amountOf = (it, o) => {
      const c = costOf(it, o) || {}, fen = c.priced ? toCents(c.amount) : null;
      if (c.priced && (fen === null || fen < 0)) throw Error('BAD_COST');
      return { costFen: fen, est: c.settled !== true };
    };
    const addFree = (L, start, end, dayNo) => {
      L._free.push({ start, end, availableDay: dayNo });
      L._free.sort((a, b) => a.start - b.start);
    };
    for (const X of events) {
      if (R.issues.length) break;
      const pool = X.target ? (refs[X.target] || []).filter(x => x.key === X.key) : null;
      if (X.target && !pool.length) { issue('CORR_ORDER', X); break; }
      if (X.mode === 'in') {
        if (X.milli > 0) {
          const L = Object.assign({}, X, amountOf(X.item, X.src), { id: X.code + '#' + X.line, used: 0, _free: [{ start: 0, end: X.milli, availableDay: X.dayNo }] });
          // 补入仍关联原单和FIFO顺位，但订正日之前不可用。
          if (pool) { L.corrOf = X.target; L.date = pool[0].date; L.dayNo = pool[0].dayNo; }
          L._basisMilli = L.milli; L._basisFen = L.costFen;
          R.layers.push(L); R.layers.sort(cmpPos);
          (refs[X.target || X.code] || (refs[X.target || X.code] = [])).push(L);
          // 借货补还：此前同规格非盘螺出库缺的部分，由本批（之后最早的一批）补还，按本批进价；本批可用量相应扣掉
          if (!pool && !isCoil(X.spec)) (borrowQ[X.key] || []).forEach(q => {
            const a = q.a;
            if (a.kind !== 'UNMATCHED' || a.returned || !a.milli || q.X.dayNo >= L.dayNo) return;
            let need = a.milli, got = 0;
            for (const pc of L._free) {
              if (!need) break;
              const take = Math.min(need, pc.end - pc.start);
              if (!take) continue;
              const fen = L._basisFen === null ? null : bookingCents(L._basisFen, L._basisMilli, pc.start, take);
              q.X.allocs.splice(q.X.allocs.indexOf(a), 0, { lot: L.id, milli: take, fen, est: L.est, days: q.X.dayNo - L.dayNo, kind: fen === null ? 'UNPRICED' : 'BORROW', start: pc.start, returned: 0 });
              pc.start += take; L.used += take; need -= take; got += take;
            }
            L._free = L._free.filter(pc => pc.end > pc.start);
            if (got) {
              a.milli -= got;
              if (!a.milli) q.X.allocs.splice(q.X.allocs.indexOf(a), 1);
              settleLine(q.X, rateFen);
              q.X.allocs.forEach(b => { b.fundFen = rateFen === null ? null : okKind(b.kind) ? mulDiv(b.milli * Math.max(0, b.days), rateFen, 1000) : 0; });
            }
          });
        } else {
          let need = -X.milli;
          if (need > pool.reduce((n, L) => n + L.milli, 0)) { issue('CORR_EXCESS', X); break; }
          // 与原口径同样从原单最后明细向前冲减；碰已用槽即拒，不能转冲另一行。
          for (let i = pool.length - 1; i >= 0 && need; i--) {
            const L = pool[i], take = Math.min(need, L.milli);
            if (take > L.milli - L.used) { issue('CORR_USED_LAYER', X); break; }
            let left = take;
            for (let j = L._free.length - 1; j >= 0 && left; j--) {
              const p = L._free[j], n = Math.min(left, p.end - p.start);
              if (L.costFen !== null) L.costFen -= bookingCents(L._basisFen, L._basisMilli, p.end - n, n);
              p.end -= n; left -= n;
            }
            L._free = L._free.filter(p => p.end > p.start); L.milli -= take; need -= take;
          }
        }
        continue;
      }
      if (X.milli > 0) {
        X.saleFen = saleOf(X.item); X.allocs = []; X._returned = 0;
        if (X.mode === 'direct') {
          Object.assign(X, amountOf(X.item, X.src));
          X.allocs.push({ lot: null, milli: X.milli, fen: X.costFen, est: X.est, days: 0, kind: X.costFen === null ? 'UNPRICED' : 'ok', start: 0, returned: 0 });
        } else {
          let need = X.milli;
          for (const L of R.layers.filter(l => l.key === X.key)) {
            for (const p of L._free) {
              if (!need || p.availableDay > X.dayNo) continue;
              const take = Math.min(need, p.end - p.start);
              if (!take) continue;
              const fen = L._basisFen === null ? null : bookingCents(L._basisFen, L._basisMilli, p.start, take);
              X.allocs.push({ lot: L.id, milli: take, fen, est: L.est, days: X.dayNo - L.dayNo, kind: p.availableDay === X.dayNo ? 'SAME_DAY' : fen === null ? 'UNPRICED' : 'ok', start: p.start, returned: 0 });
              p.start += take; L.used += take; need -= take;
            }
            L._free = L._free.filter(p => p.end > p.start);
          }
          if (need && isCoil(X.spec)) {
            // 盘螺磅差（同旧路径）：此前有入库，累计超出在入库吨 COIL_TOL 内按最后一批进价计成本，（问1166 起不再封顶，超出部分一律按最后一批进价计成本）
            const prior = R.layers.filter(l => l.key === X.key && l.dayNo <= X.dayNo && !l.corrOf && l._basisMilli > 0);   // 问1075-13：同 fifoBuild 的 milli>0 过滤，基准吨数为 0 的层不当除数／最后一批
            if (prior.length) {
              const base = prior.reduce((n, l) => n + l._basisMilli, 0), cum = (R._exc[X.key] || 0) + need, L = prior[prior.length - 1];
              // 问1166：出库单填多少就记多少，不再按 COIL_TOL 封顶、不再记 UNMATCHED；超出部分一律按该规格最后一批进价计成本。旧：const within = cum <= base * COIL_TOL + 1e-6;
              const within = true;
              const fen = L._basisFen === null ? null : mulDiv(L._basisFen, need, L._basisMilli);
              if (within) R._exc[X.key] = cum;
              X.allocs.push({ lot: null, ref: within ? L.id : undefined, milli: need, fen: within ? fen : null, est: within ? L.est : false, days: within ? X.dayNo - L.dayNo : null, kind: within ? (fen === null ? 'UNPRICED' : 'COIL_EXCESS') : 'UNMATCHED', start: 0, returned: 0, coilBase: base, coilCum: cum });
              need = 0;
            }
          }
          if (need) {
            const a = { lot: null, milli: need, fen: null, est: false, days: null, kind: 'UNMATCHED', start: 0, returned: 0 };
            X.allocs.push(a);
            if (!isCoil(X.spec)) (borrowQ[X.key] = borrowQ[X.key] || []).push({ X, a });   // 之后同规格入库到货时，由最早一批补还
          }
        }
        settleLine(X, rateFen);
        X.allocs.forEach(a => { a.fundFen = rateFen === null ? null : okKind(a.kind) ? mulDiv(a.milli * Math.max(0, a.days), rateFen, 1000) : 0; });
        (X.mode === 'direct' ? R.direct : R.outs).push(X);
        (refs[X.target || X.code] || (refs[X.target || X.code] = [])).push(X);
        continue;
      }
      // 负出库按原行/原分配尾部倒序冲回，金额按原分配槽累计，不按现价重估。
      let need = -X.milli;
      if (need > pool.reduce((n, x) => n + x.milli - x._returned, 0)) { issue('CORR_EXCESS', X); break; }
      const own = saleOf(X.item);
      if (own !== null && own > 0) { issue('CORR_SIGN', X); break; }
      Object.assign(X, { saleFen: own, allocs: [], okMilli: 0, pendMilli: 0, okSaleFen: 0, pendSaleFen: 0, okCogsFen: 0, okFundFen: rateFen === null ? null : 0, reasons: {}, est: false });
      let consumed = 0;
      for (let i = pool.length - 1; i >= 0 && need; i--) {
        const orig = pool[i];
        for (let j = orig.allocs.length - 1; j >= 0 && need; j--) {
          const a = orig.allocs[j], n = Math.min(need, a.milli - a.returned);
          if (!n) continue;
          const start = a.start + a.milli - a.returned - n;
          const L = a.lot ? R.layers.find(l => l.id === a.lot) : null;
          if (L) { addFree(L, start, start + n, X.dayNo); L.used -= n; }
          const known = okKind(a.kind) && orig.saleFen !== null && orig.saleFen !== 0;
          const fen = a.fen === null ? null : L ? bookingCents(L._basisFen, L._basisMilli, start, n) : bookingCents(a.fen, a.milli, a.milli - a.returned - n, n);
          const sale = own !== null ? bookingCents(own, -X.milli, consumed, n) : orig.saleFen === null ? 0 : -bookingCents(orig.saleFen, orig.milli, orig.milli - orig._returned - n, n);
          const fund = a.fundFen === null ? null : -bookingCents(a.fundFen, a.milli, a.milli - a.returned - n, n);
          X.allocs.push({ lot: a.lot, milli: -n, fen: fen === null ? null : -fen, est: a.est, days: a.days, kind: known ? (a.kind === 'ok' ? 'ok' : a.kind) : orig.saleFen === null || orig.saleFen === 0 ? 'NO_SALE' : a.kind, start, fundFen: fund });
          if (known) { X.okMilli -= n; X.okSaleFen += sale; X.okCogsFen -= fen; if (X.okFundFen !== null) X.okFundFen += fund; X.est = X.est || a.est; }
          else { X.pendMilli += n; X.pendSaleFen += sale; const k = X.allocs[X.allocs.length - 1].kind; X.reasons[k] = (X.reasons[k] || 0) + n; }
          a.returned += n; orig._returned += n; need -= n; consumed += n;
        }
      }
      (X.mode === 'direct' ? R.direct : R.outs).push(X);
    }
  } catch (e) { issue(e.message); }
  delete R._exc;
  if (R.issues.length) { R.ready = false; R.layers = []; R.outs = []; R.direct = []; }
  return R;
}

// 一行出库的结果：ok 部分算数量 / 收入 / 成本 / 毛利 / 资金；其余部分同组移出列 pend（附原因）
function settleLine(X, rateFen) {
  const reasons = {};
  let okMilli = 0, okCogs = 0, okFund = rateFen === null ? null : 0, est = false;
  const noSale = X.saleFen === null || X.saleFen === 0;
  if (noSale && X.milli !== 0) reasons.NO_SALE = X.milli;
  X.allocs.forEach(a => {
    // 2026-10-03 审核返修建议 7：无售价行整行已记 NO_SALE，不再叠记分配原因（原来同一吨数记两次，各原因之和 > 待核吨）
    if (!okKind(a.kind)) { if (!noSale) reasons[a.kind] = (reasons[a.kind] || 0) + a.milli; return; }
    if (noSale) return;
    okMilli += a.milli; okCogs += a.fen; if (a.est) est = true;
    if (okFund !== null) okFund += mulDiv(a.milli * (a.days > 0 ? a.days : 0), rateFen, 1000);
  });
  const all = X.milli;
  X.okMilli = okMilli;
  X.pendMilli = all - okMilli;
  X.okSaleFen = noSale ? 0 : (okMilli === all ? X.saleFen : (all > 0 ? cumCents(X.saleFen, all, 0, okMilli) : 0));
  X.pendSaleFen = noSale ? (X.saleFen || 0) : X.saleFen - X.okSaleFen;
  X.okCogsFen = okCogs;
  X.okFundFen = okFund;
  X.est = est;
  X.reasons = reasons;
}

function fifoSum(R, pred) {
  if (R && R.attribution === 'booking' && R.ready === false) return { ready: false, method: 'FIFO', calculationVersion: R.ver, quantityMilli: null, pendingMilli: null, saleFen: null, cogsFen: null, grossFen: null, fundingFen: null, missing: R.issues };
  const f = typeof pred === 'function' ? pred : null;
  const s = { ready: true, method: 'FIFO', calculationVersion: (R && R.ver) || FIFO_VER, quantityMilli: 0, pendingMilli: 0, saleFen: 0, cogsFen: 0, grossFen: 0,
    fundingFen: R && R.rateFen !== null && R.rateFen !== undefined ? 0 : null, pendSaleFen: 0, costStatus: 'settled', reasons: {},
    out: { quantityMilli: 0, saleFen: 0, cogsFen: 0 }, direct: { quantityMilli: 0, saleFen: 0, cogsFen: 0 } };
  let est = false;
  const add = (X, part) => {
    if (f && !f(X)) return;
    s.quantityMilli += X.okMilli; s.pendingMilli += X.pendMilli;
    s.saleFen += X.okSaleFen; s.cogsFen += X.okCogsFen; s.pendSaleFen += X.pendSaleFen;
    part.quantityMilli += X.okMilli; part.saleFen += X.okSaleFen; part.cogsFen += X.okCogsFen;
    if (s.fundingFen !== null) s.fundingFen = X.okFundFen === null ? null : s.fundingFen + X.okFundFen;
    if (X.est) est = true;
    Object.keys(X.reasons).forEach(k => { s.reasons[k] = (s.reasons[k] || 0) + X.reasons[k]; });
  };
  ((R && R.outs) || []).forEach(X => add(X, s.out));
  ((R && R.direct) || []).forEach(X => add(X, s.direct));
  s.grossFen = s.saleFen - s.cogsFen;
  s.costStatus = s.pendingMilli !== 0 ? 'pending' : (est ? 'estimated' : 'settled');
  return s;
}

function fifoLeft(R) {
  if (R && R.attribution === 'booking') {
    const res = {};
    (R.layers || []).forEach(L => {
      L._free.forEach(p => {
        const n = p.end - p.start;
        if (!n) return;
        const g = res[L.key] || (res[L.key] = { milli: 0, pricedMilli: 0, costFen: 0, est: false });
        g.milli += n;
        if (L._basisFen !== null) { g.pricedMilli += n; g.costFen += bookingCents(L._basisFen, L._basisMilli, p.start, n); if (L.est) g.est = true; }
      });
    });
    return res;
  }
  const res = {};
  ((R && R.layers) || []).forEach(L => {
    const left = L.milli - L.used;
    if (left <= 0) return;
    const g = res[L.key] || (res[L.key] = { milli: 0, pricedMilli: 0, costFen: 0, est: false });
    g.milli += left;
    if (L.costFen !== null) { g.pricedMilli += left; const cc = left > 0 && L.used > 0 ? cumCents(L.costFen, L.milli, 0, L.used) : 0; g.costFen += cc === null ? Math.round(L.costFen * left / L.milli) : L.costFen - cc; if (L.est) g.est = true; }   // 问894-11：cumCents 回 null（单层超约 9.4 万吨）照 fifoLayerLeft 退按比例，不把 null 当 0 减
  });
  return res;
}

function fifoLayerLeft(R) {
  const out = [];
  const booking = !!(R && R.attribution === 'booking');
  ((R && R.layers) || []).forEach(L => {
    let left = 0, leftFen = null, unit = null, milli = L.milli;
    if (booking) {
      let f = 0;
      L._free.forEach(p => {
        const n = p.end - p.start;
        if (!n) return;
        left += n;
        if (L._basisFen !== null) f += bookingCents(L._basisFen, L._basisMilli, p.start, n);
      });
      milli = L._basisMilli;
      if (L._basisFen !== null) { leftFen = f; if (L._basisMilli > 0) unit = L._basisFen * 10 / L._basisMilli; }
    } else {
      left = L.milli - L.used;
      if (L.costFen !== null) {
        const cc = left > 0 && L.used > 0 ? cumCents(L.costFen, L.milli, 0, L.used) : 0;   // 单层超约 9.4 万吨时 cumCents 回 null：退按比例四舍五入，不把已卖出的吨又算回货值
        leftFen = left > 0 ? (cc === null ? Math.round(L.costFen * left / L.milli) : L.costFen - cc) : 0;
        if (L.milli > 0) unit = L.costFen * 10 / L.milli;
      }
    }
    out.push({ key: L.key, id: L.id, code: L.code, line: L.line, date: L.date, dayNo: L.dayNo, milli: milli, left: left, leftFen: leftFen, unit: unit, est: !!L.est });
  });
  return out;
}

// 影子分配：queue = [{ id, dayNo?（预计出库日序，算资金天数；缺省按最新一层的日序）, rows:[{ spec, weight, saleAmount }] }]，按给的先后逐个扣。
// 只从 R 的剩余层扣（同一时刻的计划都在已有入库之后，没有同日待定一说）；不改 R。
function fifoShadow(R, queue, opt) {
  if (R && R.attribution === 'booking') throw Error('BOOKING_SHADOW_UNSUPPORTED');
  const rateFen = (opt && isInt(opt.rateFen) && opt.rateFen >= 0) ? opt.rateFen : (R && R.rateFen !== undefined ? R.rateFen : null);
  const used = {};
  const lotsOf = {};
  ((R && R.layers) || []).forEach(L => { used[L.id] = L.used; (lotsOf[L.key] = lotsOf[L.key] || []).push(L); });
  return (Array.isArray(queue) ? queue : []).map(q => {
    const rows = (q && Array.isArray(q.rows) ? q.rows : []).map((it, i) => {
      const milli = toMilli(it && it.weight);
      const key = specKey(it && it.spec);
      const X = { line: i, key: key, spec: String((it && it.spec) || ''), milli: milli === null ? 0 : milli, saleFen: saleOf(it), allocs: [] };
      if (milli === null || milli < 0 || !key) { X.allocs.push({ lot: null, milli: X.milli, fen: null, est: false, days: null, kind: 'BAD_ROW' }); settleLine(X, rateFen); return X; }
      let need = milli;
      (lotsOf[key] || []).forEach(L => {
        if (need <= 0) return;
        const take = Math.min(need, L.milli - used[L.id]);
        if (take <= 0) return;
        const fen = L.costFen === null ? null : cumCents(L.costFen, L.milli, used[L.id], take);
        used[L.id] += take; need -= take;
        const day = q && isInt(q.dayNo) ? q.dayNo : L.dayNo;
        X.allocs.push({ lot: L.id, milli: take, fen: fen, est: L.est, days: day - L.dayNo, kind: fen === null ? 'UNPRICED' : 'ok' });
      });
      if (need > 0) X.allocs.push({ lot: null, milli: need, fen: null, est: false, days: null, kind: 'UNMATCHED' });
      settleLine(X, rateFen);
      return X;
    });
    const s = fifoSum({ ver: R && R.ver, rateFen: rateFen, outs: rows, direct: [] });
    return Object.assign(s, { id: q && q.id, rows: rows });
  });
}

// 2026-10-15 G00 计划影子队列（Codex 盈利决策复核 §二-4）：多张待审计划**一次**按服务端提交顺序逐张扣同一份剩余层，同一成本层不会被两张计划各自从头重复占用。
//   plans = [{ id, seq?（提交序，数值；每张都给就按 seq 升序稳定排，否则保持数组顺序）, dayNo?（预计出库日序，算资金天数）, rows:[{ spec, weight, saleAmount }] }]
//   返回 { status:'ok'|'unavailable', reason, order:[id…], byId:{ id → { id, status, reasons[], quantityMilli, saleFen, cogsFen, grossFen, fundingFen, afterFundFen } } }
//   不给半截数：全局不可算（R 没有/未就绪/有来源问题/booking 归期模式/没给费率/重复 id）→ status:'unavailable'，byId 为空；
//   单张不可算（行坏、超卖无货、层无价、没填售价）→ 该张 status:'unavailable'、金额全 null，但它已扣到的层照扣（后面的计划看到的是扣过之后的层）。
//   booking 模式（R.attribution==='booking'）：起点取 fifoLayerLeft 的剩余层再逐单扣；超卖规格/无价层使碰到的计划不可算。fifoShadow 本身语义不变（booking 仍抛）。
//   毛利字义：grossFen ＝ 收入 − 先进先出成本，**不含**资金成本；fundingFen 单列；afterFundFen ＝ grossFen − fundingFen。
function fifoShadowQueue(R, plans, opt) {
  const fail = reason => ({ status: 'unavailable', reason: reason, order: [], byId: {} });
  if (!R || typeof R !== 'object' || !Array.isArray(R.layers)) return fail('NO_FIFO');
  if (R.ready === false) return fail('FIFO_NOT_READY');
  if (Array.isArray(R.issues) && R.issues.length) return fail('FIFO_SOURCE_ISSUES');
  if (R.attribution === 'booking') {
    // 2026-10-15 G00 审核裁定：booking 模式起点＝fifoLayerLeft 的剩余层（已出库按账本扣完之后剩下的），再按队列逐单扣层。
    // 已超卖的规格、剩余层无价的层 → 成本置空，碰到它的那张计划 status:'unavailable'（不给半截数）。
    const over = {};
    (R.outs || []).forEach(X => { if ((X.allocs || []).some(a => a.kind === 'UNMATCHED')) over[X.key] = true; });
    const layers = fifoLayerLeft(R).filter(L => L.left > 0).map(L => ({ id: L.id, key: L.key, milli: L.left, used: 0, costFen: over[L.key] ? null : L.leftFen, dayNo: L.dayNo, est: L.est }));
    const R2 = { ver: R.ver, ready: true, issues: [], rateFen: R.rateFen, layers: layers };
    return fifoShadowQueue(R2, plans, opt);
  }
  const rateFen = (opt && isInt(opt.rateFen) && opt.rateFen >= 0) ? opt.rateFen : (isInt(R.rateFen) && R.rateFen >= 0 ? R.rateFen : null);
  if (rateFen === null) return fail('NO_RATE');
  const list = (Array.isArray(plans) ? plans : []).filter(q => q && typeof q === 'object');
  const ids = {};
  for (let i = 0; i < list.length; i++) { const id = String(list[i].id); if (ids[id]) return fail('DUP_PLAN_ID'); ids[id] = true; }
  const allSeq = list.length > 0 && list.every(q => typeof q.seq === 'number' && isFinite(q.seq));
  const q2 = list.map((q, i) => ({ q: q, i: i })).sort((a, b) => allSeq ? (a.q.seq - b.q.seq || a.i - b.i) : a.i - b.i).map(x => x.q);
  const dflt = opt && isInt(opt.dayNo) ? opt.dayNo : null;   // 预计出库日序缺省（调用方给今天）；不给才按层日序＝0 天，资金成本会少算
  const q3 = dflt === null ? q2 : q2.map(q => isInt(q.dayNo) ? q : Object.assign({}, q, { dayNo: dflt }));
  const res = fifoShadow(R, q3, { rateFen: rateFen });
  const byId = {}, order = [];
  res.forEach(s => {
    const reasons = [];
    (s.rows || []).forEach(X => {
      (X.allocs || []).forEach(a => { if (a.kind !== 'ok' && reasons.indexOf(a.kind) < 0) reasons.push(a.kind); });
      if (!(X.milli > 0) && reasons.indexOf('BAD_ROW') < 0) reasons.push('BAD_ROW');
      if (X.saleFen === null || X.saleFen === 0) { if (reasons.indexOf('NO_SALE') < 0) reasons.push('NO_SALE'); }
    });
    if (!(s.rows || []).length) reasons.push('EMPTY');
    const id = String(s.id);
    order.push(id);
    if (reasons.length || s.pendingMilli !== 0 || s.fundingFen === null) {
      byId[id] = { id: id, status: 'unavailable', reasons: reasons.length ? reasons : ['PENDING'], quantityMilli: null, saleFen: null, cogsFen: null, grossFen: null, fundingFen: null, afterFundFen: null };
      return;
    }
    byId[id] = { id: id, status: 'ok', reasons: [], quantityMilli: s.quantityMilli, saleFen: s.saleFen, cogsFen: s.cogsFen, grossFen: s.saleFen - s.cogsFen,
      fundingFen: s.fundingFen, afterFundFen: s.saleFen - s.cogsFen - s.fundingFen, est: s.costStatus === 'estimated' };
  });
  return { status: 'ok', reason: '', order: order, byId: byId };
}

// 2026-11-08 问774a：剩余层清单（纯函数，不改 R）。盈利／保本两案挑批用：起点＝fifoLayerLeft 的剩余层，
//   再按 queue（排在前面的锁定计划／未来出库单，形状同 fifoShadowQueue 的 plans：[{ id, rows:[{ spec, weight }] }]）按先进先出逐单扣掉，
//   返回 { key（规格键）→ [{ id, code, date, dayNo, leftMilli, leftFen, est, priced }] }，只留还有剩余的层。
//   某层被扣后成本按比例：扣光 leftFen 全转出，否则 round(leftFen×take/leftMilli)，与两案每批成本同公式；无价层（leftFen 为 null）照扣吨、成本保持 null。
//   FIFO 原路径（fifoBuild／fifoShadow／fifoShadowQueue）一字不改；本函数只读，不进任何账。
function fifoRemainLayers(R, queue) {
  const byKey = {}, order = [];
  fifoLayerLeft(R).forEach(L => {
    if (!(L.left > 0)) return;
    const X = { id: L.id, code: L.code, date: L.date, dayNo: L.dayNo, leftMilli: L.left, leftFen: isInt(L.leftFen) ? L.leftFen : null, est: !!L.est, priced: isInt(L.leftFen) };
    (byKey[L.key] = byKey[L.key] || []).push(X); order.push(X);
  });
  (Array.isArray(queue) ? queue : []).forEach(q => {
    ((q && Array.isArray(q.rows)) ? q.rows : []).forEach(it => {
      let need = toMilli(it && it.weight);
      const key = specKey(it && it.spec);
      if (need === null || !(need > 0) || !key) return;
      (byKey[key] || []).forEach(X => {
        if (need <= 0 || X.leftMilli <= 0) return;
        const take = Math.min(need, X.leftMilli);
        if (X.leftFen !== null) X.leftFen = take === X.leftMilli ? 0 : X.leftFen - Math.round(X.leftFen * take / X.leftMilli);
        X.leftMilli -= take; need -= take;
      });
    });
  });
  const out = {};
  Object.keys(byKey).forEach(k => { const ls = byKey[k].filter(X => X.leftMilli > 0); if (ls.length) out[k] = ls; });
  return out;
}

// 问936／问941：盘螺余量清零单源（层剩≤层入×COIL_TOL，或规格净剩≤总入×COIL_TOL）；b 截止日，pred 筛来源单。
function coilClear(R, b, pred) {
  const lyr = fifoLayerLeft(R), pdb = {}, lus = {}, lf0 = {}, bsb = {}, out = [];
  ((R && R.outs) || []).forEach(X => (X.allocs || []).forEach(al => {
    if (al.kind === 'UNMATCHED') pdb[X.key] = (pdb[X.key] || 0) + al.milli;
    if (al.lot && !(X.date <= lus[al.lot])) lus[al.lot] = X.date;
  }));
  lyr.forEach((L, i) => {
    const lr = ((R && R.layers) || [])[i];
    if (!lr || !isCoil(lr.spec) || (b && L.date > b) || (pred && !pred(lr.src))) return;
    bsb[L.key] = (bsb[L.key] || 0) + Math.max(0, L.milli);
    if (L.left > 0) (lf0[L.key] = lf0[L.key] || []).push({ L, spec: lr.spec, u: lus[L.id] });
  });
  const add = (k, x, base, kind) => out.push({ id: x.L.id, key: k, spec: x.spec, code: x.L.code, milli: x.L.left, base, bs: bsb[k], kind, u: x.u });
  Object.keys(lf0).forEach(k => {
    const rest = [];
    lf0[k].forEach(x => { if (x.L.milli > 0 && x.L.left <= x.L.milli * COIL_TOL + 1e-9) add(k, x, x.L.milli, 'layer'); else rest.push(x); });
    const net = rest.reduce((n, x) => n + x.L.left, 0) - (pdb[k] || 0);
    if (rest.length && net > 0 && net <= bsb[k] * COIL_TOL + 1e-9) rest.forEach(x => add(k, x, bsb[k], 'total'));
  });
  return out;
}
// 2026-11-08 问820：盘螺磅差（出多于入）逐规格汇总。窗口 [a, b]（缺省全部）、pred(单据) 筛选；
//   excessMilli＝磅差吨（正常的 COIL_EXCESS ＋ 超 COIL_TOL 记待核的 UNMATCHED），baseMilli＝该规格累计入库吨，permille＝excess ÷ base × 1000（原始数，展示时再取 2 位）。
//   pendMilli＞0 ＝ 超 COIL_TOL，超出部分记待核；＝0 ＝ 在磅差内算正常、按最后一批进价计入毛利。
function coilDiffs(R, a, b, pred) {
  const m = Object.create(null);
  ((R && R.outs) || []).forEach(X => {
    if ((a && X.date < a) || (b && X.date > b) || (pred && !pred(X.src))) return;
    (X.allocs || []).forEach(al => {
      if (al.coilBase === undefined) return;
      const d = m[X.key] || (m[X.key] = { key: X.key, spec: X.spec, baseMilli: 0, okMilli: 0, pendMilli: 0, balanced: [] });
      d.baseMilli = Math.max(d.baseMilli, al.coilBase);
      if (al.kind === 'UNMATCHED') d.pendMilli += al.milli;
      else {
        d.okMilli += al.milli;
        // 问936 留痕（事后只能记）：容差内平掉的吨记在哪张单、哪个规格、多少吨（沿用 coilDiffs 这条记账通道，不另开集合）
        const code = (X.src && (X.src.code || X.src._id)) || X.code || '';
        const hit = d.balanced.filter(e => e.code === code)[0];
        if (hit) hit.milli += al.milli; else d.balanced.push({ code: code, spec: X.spec, milli: al.milli });
      }
    });
  });
  // 问936：余量清零留痕。清零判定单源 coilClear（收发存 sfcRows 同引它，问941）；本窗口内最后出库的才记进 d.cleared：{code,spec,milli,permille}；无磅差也出一条。
  coilClear(R, b, pred).forEach(x => {
    if (x.u === undefined || (a && x.u < a) || (b && x.u > b)) return;
    const k = x.key, d = m[k] || (m[k] = { key: k, spec: x.spec, baseMilli: x.bs, okMilli: 0, pendMilli: 0, balanced: [] });
    if (!d.cleared) d.cleared = [];
    d.baseMilli = Math.max(d.baseMilli, x.bs);
    d.cleared.push({ code: x.code, spec: x.spec, milli: x.milli, permille: x.base > 0 ? x.milli * 1000 / x.base : null, kind: x.kind });
  });
  return Object.keys(m).sort().map(k => {
    const d = m[k]; d.excessMilli = d.okMilli + d.pendMilli; d.permille = d.baseMilli > 0 ? d.excessMilli * 1000 / d.baseMilli : null;
    d.clearedMilli = (d.cleared || []).reduce((n, e) => n + e.milli, 0);
    return d;
  });
}
// 问936：余量清零留痕说明，无清零返回空串
// 问1166：不再对外显示磅差、‰（用户令：磅差不准体现，出库多少就写多少）；下面四个说明函数一律返回空串，内部计算（coilDiffs 等）不动
// 旧：const TOLN = '，依据问936 盘螺容差 ' + (COIL_TOL * 1000) + '‰';
function coilClearedNote(d) { return ''; }   // 问1166：旧文案「余量清零 … ‰」不再显示
function coilBalancedNote(d) { return ''; }   // 问1166：旧文案「平账 … 依据问936 盘螺容差」不再显示
function coilNote(d) { return ''; }   // 问1166：旧文案「盘螺磅差 X 吨（Y‰）」不再显示
function coilAllocNote(al) { return ''; }   // 问1166：旧文案同上
module.exports = { wxCounted, coilAllocNote, coilClear, coilDiffs, coilNote, coilBalancedNote, coilClearedNote, COIL_TOL, okKind, FIFO_VER, fifoBuild, fifoSum, fifoLeft, fifoLayerLeft, fifoShadow, fifoShadowQueue, fifoRemainLayers };
