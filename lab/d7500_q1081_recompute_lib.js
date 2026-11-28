'use strict';
// -*- coding: utf-8 -*-
// 问1081 方案 A · 独立重算库（不 require fifo.js / cents.js / speckey.js / bjday.js；只用 BigInt 与本文件自带的取整、规格归一、日期校验）。
// 口径照 fifo.js 的 booking 归属（price.stockLayers 与 kpi.fifoPeriod 实际走的那条）落成判据，实现位置对照：
//   · 单据筛选：作废剔除、业务日 ≤ asOf、mode 只认 in／out／direct、账本＝stockOwner（空串或缺字段＝自营，与 index.js bookLegalDoc 一致）
//   · 事件序：业务日 → 入库先于出库 → （日期、单号、行号）；同日入库层只能让出库记 SAME_DAY（待定，不算成本不算毛利）
//   · 层成本按累计分配 round(总×(前+取)/W) − round(总×前/W)，远离零取半，整数分
//   · 出库扣层：按（日期、单号、行号）从老到新；盘螺不足部分累计超出在入库吨 1‰ 内按最后一批进价（COIL_EXCESS），超了整段待核（UNMATCHED）
//     非盘螺不足部分记 UNMATCHED，之后同规格新入库层到货时由最早一批补还（BORROW，按那一批进价）
//   · 没售价（缺、0）整行待核；待核吨与收入同组移出
//   · 不支持：订正单（correctsCode）——遇到只计数、置 unsupported，由调用方列出，不拿来比
// 只许更严：容差只用 0 分、0.0005 吨（=0.5 毫吨，毫吨整数下即「差 ≥1 毫吨就不过」）。
const TOL_PERMILLE_NUM = 1n, TOL_PERMILLE_DEN = 1000n;   // 盘螺容差 1‰：cum × 1000 ≤ base（整数精确，不经浮点）

function bi(x) { return BigInt(x); }
// round(a×b/c)，a、b ≥ 0，c > 0，远离零取半
function mulDiv(a, b, c) { return (2n * a * b + c) / (2n * c); }
function sgn(x) { return x < 0n ? -1n : 1n; }
function abs(x) { return x < 0n ? -x : x; }
// 累计分配：这次的分 = round(total×(before+take)/W) − round(total×before/W)，total 可负
function cum(total, W, before, take) {
  if (W <= 0n) return null;
  const a = abs(total);
  return sgn(total) * (mulDiv(a, before + take, W) - mulDiv(a, before, W));
}
// 十进制串/数字 → 定点整数（k 位小数，远离零取半，只看第 k+1 位；不经浮点乘法）
function fixed(x, k) {
  let s;
  if (typeof x === 'number') { if (!isFinite(x)) return null; s = String(x); if (/e/i.test(s)) return null; }
  else if (typeof x === 'string') { s = x.trim().replace(/,/g, ''); }
  else return null;
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const neg = s[0] === '-'; if (s[0] === '-' || s[0] === '+') s = s.slice(1);
  const dot = s.indexOf('.'), ip = dot < 0 ? s : s.slice(0, dot), fp = dot < 0 ? '' : s.slice(dot + 1);
  const f = (fp + '0'.repeat(k + 1)).slice(0, k + 1);
  let n = BigInt((ip || '0') + f.slice(0, k)) + (f[k] >= '5' ? 1n : 0n);
  return neg ? -n : n;
}
const milliOf = x => fixed(x, 3), centsOf = x => fixed(x, 2);
function normSpec(s) {
  if (s === null || s === undefined || (typeof s !== 'string' && typeof s !== 'number')) return '';
  return String(s).replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[ФΦφфΦ⌀∅]/g, 'Φ').replace(/[×xXхХ*]/g, '×')
    .replace(/\s/g, '').replace(/mm$/i, '').toUpperCase().replace(/×(\d+)米$/, '×$1000').replace(/×(\d{1,2})M$/, '×$1000');
}
const isCoil = s => String(s === null || s === undefined ? '' : s).indexOf('盘螺') >= 0;
// 日期：只认 YYYY-MM-DD 且真实存在的日子；日序＝自 1970-01-01 起的天数（日期串本身即北京业务日，不经 Date 本地时区）
function dayNo(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const y = +ymd.slice(0, 4), m = +ymd.slice(5, 7), d = +ymd.slice(8, 10);
  const t = Date.UTC(y, m - 1, d), c = new Date(t);
  if (c.getUTCFullYear() !== y || c.getUTCMonth() !== m - 1 || c.getUTCDate() !== d) return null;
  return Math.round(t / 86400000);
}
// 北京日：毫秒时间戳 → 'YYYY-MM-DD'（UTC+8，手算，不用本地时区）
function bjDayOfMs(ms) { return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10); }
const bookOf = o => (o.stockOwner === undefined || o.stockOwner === null) ? '' : String(o.stockOwner);

// 单张单据一行的成本（分）：已结算取 costAmount（>0），否则 costPrice×吨；未结算调用方给 priceFn(spec, date)→元/吨（取不到回 null → 无价）
function lineCostFen(it, o, priceFn) {
  const w = milliOf(it && it.weight); if (w === null) return null;
  if (it && it.settled === true) {
    const amt = centsOf(it.costAmount || 0), unit = centsOf(it.costPrice || 0);
    if (amt !== null && amt > 0n && unit !== null && unit > 0n) { const ex = mulDiv(abs(w), unit, 1000n); if (abs(amt - ex) > 1n) { const sq = milliOf(it.settleQty); if (sq !== null && sq > 0n && abs(amt - mulDiv(sq, unit, 1000n)) <= 1n) return amt; return null; } return amt; }   // 问1081-03：金额恰等于结算吨×单价＝不冲突（金额按结算吨）   // 金额与单价×吨差超 1 分＝冲突，成本不明（price.lineCost 的 priceConflict 规则）
    if (amt !== null && amt > 0n) return amt;
    if (unit !== null && unit > 0n) return mulDiv(abs(w), unit, 1000n);
    return null;
  }
  const p = typeof priceFn === 'function' ? priceFn(it && it.spec, o && o.date) : null;
  const pc = p === null || p === undefined ? null : centsOf(p);
  return pc !== null && pc > 0n ? mulDiv(abs(w), pc, 1000n) : null;
}

// 主函数：orders 为一本账内的单据；opt = { book, asOf, priceFn }
function recompute(orders, opt) {
  const o0 = opt || {}, asOf = o0.asOf ? dayNo(o0.asOf) : null;
  const res = { book: o0.book === undefined ? '' : o0.book, unsupported: [], badRows: [], layers: [], outs: [], direct: [], specs: {}, excludedOtherBook: 0 };
  const seen = new Set(), events = [];
  (orders || []).forEach(o => {
    if (!o || o.voided === true) return;
    if (['in', 'out', 'direct'].indexOf(o.mode) < 0) return;
    if (o0.book !== undefined && bookOf(o) !== o0.book) { res.excludedOtherBook++; return; }
    const dn = dayNo(o.date);
    if (dn === null) { res.badRows.push({ code: o.code, why: 'BAD_DATE' }); return; }
    if (asOf !== null && dn > asOf) return;
    if (!o.code || seen.has(o.code)) { res.badRows.push({ code: o.code, why: 'DUP_OR_NOCODE' }); return; }
    seen.add(o.code);
    if (o.correctsCode) { res.unsupported.push(o.code); return; }
    (o.items || []).forEach((it, line) => {
      const m = milliOf(it && it.weight), key = normSpec(it && it.spec);
      if (m === null || !key) { res.badRows.push({ code: o.code, line, why: m === null ? 'BAD_QTY' : 'BAD_SPEC' }); return; }
      if (m === 0n) return;
      if (m < 0n) { res.badRows.push({ code: o.code, line, why: 'NEG_QTY' }); return; }
      events.push({ code: String(o.code), line, date: o.date, dn, key, spec: String(it.spec), m, mode: o.mode, it, o });
    });
  });
  const lc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  events.sort((a, b) => a.dn - b.dn || (a.mode === 'in' ? 0 : 1) - (b.mode === 'in' ? 0 : 1) || lc(a.code, b.code) || a.line - b.line);
  const layersOf = {}, excOf = {}, borrowQ = {};
  const spec = k => res.specs[k] || (res.specs[k] = { key: k, spec: '', inM: 0n, outM: 0n, okM: 0n, pendM: 0n, directM: 0n, saleFen: 0n, cogsFen: 0n, pendSaleFen: 0n, excessM: 0n, unmatchedM: 0n, sameDayM: 0n, borrowM: 0n, coilExcessM: 0n });
  const settle = X => {
    let okM = 0n, cogs = 0n, any = false;
    const noSale = X.saleFen === null || X.saleFen === 0n;
    X.allocs.forEach(a => { if (!a.ok) return; if (noSale) return; okM += a.m; cogs += a.fen; any = true; });
    X.okM = okM; X.pendM = X.m - okM; X.cogsFen = cogs;
    X.okSaleFen = noSale ? 0n : (okM === X.m ? X.saleFen : cum(X.saleFen, X.m, 0n, okM));
    X.pendSaleFen = noSale ? (X.saleFen || 0n) : X.saleFen - X.okSaleFen;
  };
  events.forEach(E => {
    const S = spec(E.key); S.spec = E.spec;
    if (E.mode === 'in') {
      S.inM += E.m;
      const L = { id: E.code + '#' + E.line, code: E.code, line: E.line, date: E.date, dn: E.dn, key: E.key, m: E.m, fen: lineCostFen(E.it, E.o, o0.priceFn), used: 0n };
      (layersOf[E.key] = layersOf[E.key] || []).push(L); res.layers.push(L);
      layersOf[E.key].sort((a, b) => a.dn - b.dn || lc(a.code, b.code) || a.line - b.line);
      if (!isCoil(E.spec)) (borrowQ[E.key] || []).forEach(q => {
        const a = q.a; if (a.done || q.X.dn >= L.dn) return;
        const take = (L.m - L.used) < a.m ? (L.m - L.used) : a.m; if (take <= 0n) return;
        const fen = L.fen === null ? null : cum(L.fen, L.m, L.used, take);
        L.used += take; a.m -= take;
        q.X.allocs.push({ kind: fen === null ? 'UNPRICED' : 'BORROW', m: take, fen: fen === null ? 0n : fen, ok: fen !== null, lot: L.id });
        if (a.m === 0n) a.done = true;
        settle(q.X);
      });
      return;
    }
    const X = { code: E.code, line: E.line, date: E.date, dn: E.dn, key: E.key, spec: E.spec, m: E.m, mode: E.mode, saleFen: (E.it.saleAmount === undefined || E.it.saleAmount === null || E.it.saleAmount === '') ? null : centsOf(E.it.saleAmount), allocs: [] };
    S.outM += E.m;
    if (E.mode === 'direct') {
      const f = lineCostFen(E.it, E.o, o0.priceFn);
      X.allocs.push({ kind: f === null ? 'UNPRICED' : 'ok', m: E.m, fen: f === null ? 0n : f, ok: f !== null });
      settle(X); res.direct.push(X); S.directM += E.m; return;
    }
    let need = E.m;
    (layersOf[E.key] || []).forEach(L => {
      if (need <= 0n || L.dn > E.dn) return;
      const take = (L.m - L.used) < need ? (L.m - L.used) : need; if (take <= 0n) return;
      const fen = L.fen === null ? null : cum(L.fen, L.m, L.used, take);
      L.used += take; need -= take;
      const same = L.dn === E.dn;
      X.allocs.push({ kind: same ? 'SAME_DAY' : fen === null ? 'UNPRICED' : 'ok', m: take, fen: fen === null ? 0n : fen, ok: !same && fen !== null, lot: L.id });
    });
    if (need > 0n && isCoil(E.spec)) {
      const prior = (layersOf[E.key] || []).filter(L => L.dn <= E.dn && L.m > 0n);
      if (prior.length) {
        const base = prior.reduce((n, L) => n + L.m, 0n), c2 = (excOf[E.key] || 0n) + need, L = prior[prior.length - 1];
        const within = c2 * TOL_PERMILLE_DEN <= base * TOL_PERMILLE_NUM * 1n && true;   // cum ≤ base × 1‰，整数精确
        const fen = L.fen === null ? null : mulDiv(L.fen, need, L.m);
        if (within) excOf[E.key] = c2;
        X.allocs.push({ kind: within ? (fen === null ? 'UNPRICED' : 'COIL_EXCESS') : 'UNMATCHED', m: need, fen: within && fen !== null ? fen : 0n, ok: within && fen !== null, coilBase: base, coilCum: c2 });
        S.excessM += need; if (within) S.coilExcessM += need; else S.unmatchedM += need;
        need = 0n;
      }
    }
    if (need > 0n) {
      const a = { kind: 'UNMATCHED', m: need, fen: 0n, ok: false };
      X.allocs.push(a);
      if (!isCoil(E.spec)) (borrowQ[E.key] = borrowQ[E.key] || []).push({ X, a });
    }
    settle(X); res.outs.push(X);
  });
  // 汇总：规格级（出库行的最终分配以补还后为准）
  Object.keys(res.specs).forEach(k => { const S = res.specs[k]; S.okM = 0n; S.pendM = 0n; S.saleFen = 0n; S.cogsFen = 0n; S.pendSaleFen = 0n; S.unmatchedM = 0n; S.sameDayM = 0n; S.borrowM = 0n; });
  res.outs.concat(res.direct).forEach(X => {
    const S = res.specs[X.key]; S.okM += X.okM; S.pendM += X.pendM; S.saleFen += X.okSaleFen; S.cogsFen += X.cogsFen; S.pendSaleFen += X.pendSaleFen;
    X.allocs.forEach(a => { if (a.kind === 'UNMATCHED') S.unmatchedM += a.m; if (a.kind === 'SAME_DAY') S.sameDayM += a.m; if (a.kind === 'BORROW') S.borrowM += a.m; });
  });
  // 层剩余与货值（原始层，不含盘螺清尾）
  Object.keys(res.specs).forEach(k => {
    const S = res.specs[k]; let leftM = 0n, leftFen = 0n, unpricedLeft = 0n;
    (layersOf[k] || []).forEach(L => {
      const left = L.m - L.used; leftM += left;
      if (L.fen !== null) leftFen += L.used > 0n ? L.fen - cum(L.fen, L.m, 0n, L.used) : L.fen; else unpricedLeft += left;
    });
    S.rawLeftM = leftM; S.rawLeftFen = leftFen; S.unpricedLeftM = unpricedLeft;
    S.grossFen = S.saleFen - S.cogsFen;
    S.permille = S.inM > 0n ? Number(S.excessM) * 1000 / Number(S.inM) : null;   // 展示用；判定用整数
  });
  res.layersOf = layersOf;
  return res;
}

// 页面在库（对照 price.stockLayers 的清尾规则）：盘螺单批剩 ≤ 批入×1‰ 当出完；规格净剩（层剩 − 未配上的出库）绝对值 ≤ 入库总×1‰ 当出完；
//   其余：未配上的出库（UNMATCHED，非盘螺且之后无入库补还）从最早层削去；结果不记负。
function pageLeft(res, key) {
  const S = res.specs[key]; if (!S) return { leftM: 0n, fen: 0n, overM: 0n };
  const ls = (res.layersOf[key] || []).map(L => ({ left: L.m - L.used, m: L.m, fen: L.fen === null ? null : (L.used > 0n ? L.fen - cum(L.fen, L.m, 0n, L.used) : L.fen), orig: L.fen }));
  const coil = isCoil(S.spec);
  if (coil) ls.forEach(L => { if (L.left > 0n && L.left * 1000n <= L.m) { L.left = 0n; if (L.fen !== null) L.fen = 0n; } });
  let pend = S.unmatchedM, total = ls.reduce((n, L) => n + (L.left > 0n ? L.left : 0n), 0n);
  if (coil && abs(total - pend) * 1000n <= S.inM) { ls.forEach(L => { L.left = 0n; if (L.fen !== null) L.fen = 0n; }); total = 0n; pend = 0n; }
  let shave = pend < total ? pend : total; const over = pend - shave;
  ls.forEach(L => {
    if (L.left < 0n) L.left = 0n;
    const t = shave < L.left ? shave : L.left;
    if (t > 0n) { if (L.fen !== null && L.left > 0n) L.fen -= mulDiv(L.fen, t, L.left); L.left -= t; shave -= t; }
    if (L.left === 0n && L.fen !== null) L.fen = 0n;
  });
  let m = 0n, fen = 0n;
  ls.forEach(L => { m += L.left; if (L.fen !== null) fen += L.fen; });
  return { leftM: m, fen, overM: over };
}
const t3 = m => Number(m) / 1000;            // 毫吨 → 吨（仅供与程序数比对）
const yuan = f => Number(f) / 100;           // 分 → 元
module.exports = { recompute, pageLeft, milliOf, centsOf, normSpec, isCoil, dayNo, bjDayOfMs, cum, mulDiv, lineCostFen, t3, yuan, bookOf };
