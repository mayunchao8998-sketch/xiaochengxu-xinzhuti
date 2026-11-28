// 经营周报独立服务端投影。不调用/改写看板；不暴露原订单或用户身份。
'use strict';
const crypto = require('crypto');
const FIFO = require('./fifo');
const KPI = require('./kpi');   // 问894 M13：周转天数一律取 kpi 同一函数，不在周报里另算
const PRICE = require('./price');
const FBATCH = require('./fundbatch');   // 2026-10-04 R6 F1/F2：额度总数同 getConfig、额度页
const OU = require('./orgunits');
const CN = require('./custname');
const RMD = require('./remind_order');   // 2026-10-16 G12 业务经理价差封存（门槛取默认值，页面读时不重算）
const PB = require('./priceband');   // 2026-10-16 G05：挂牌价统计，与 ai/core.js 同一份逐字镜像（G03 的区间）
const RT = require('./remind_trend');   // 2026-10-16 G22～G29：客户与趋势类提醒的封存事实（与 ai/remind_trend.js 逐字镜像）
const PLPL = require('./planpl');   // 2026-10-16 G05/G06：两账打架的整规格口径同审批详情（PLPL.calcPL4 / calcG06）
const { toCents, toMilli, cumCents } = require('./cents');
const { bjDayNo, bjDay, dayOfNo, addDays, ymdOk } = require('./bjday');
const PE = require('./periodempty');   // 问841：本期尚无业务判据与说法（全站一份）
const VERSION = 'weekly-fifo-v1';
// 2026-10-09 周报 6：在库货值的算法版本独立于 FIFO 盈亏版本（盈亏 weekly-fifo-v1 不动）。
//   10-09 起走 price.movingPool（移动加权，inv-moving-v1）；2026-10-11 用户令改先进先出（inv-fifo-v1）；movingPool 已移到 lab/legacy_moving_pool.js，只作对照；以后算法变了只改这一个值，旧封存里的值原样保留。
const INV_VERSION = 'inv-fifo-v1';
// 2026-10-09 周报 E：「卡在哪」可点——服务端带回有权看的单据编号（上限 REF_MAX 个，超出标 capped），客户端不自己拼链接
const REF_MAX = 300;
function refOf(ids) {
  const u = [...new Set((ids || []).filter(x => typeof x === 'string' && x))];
  return { ids: u.slice(0, REF_MAX), total: u.length, capped: u.length > REF_MAX };
}
// 2026-10-05 wfc：「卡在哪」等审批超 N 小时的 N（规格 18 §5、待定 2：预览画 24，正本定）——服务端一份，封存与实时两条路都由 api 传进来，前端标签读 bottleneck.hours
const APPROVAL_HOURS = 24;
// 2026-10-16 N16：数字点开半屏的明细行。只取已有单据上有的字段，缺的字段不出（客户端对应格不显示），最多 ROWS_MAX 行
const ROWS_MAX = 60;
function estRowsOf(layers) {
  const out = [];
  (layers || []).forEach(l => {
    if (out.length >= ROWS_MAX || !l || !l.src || !l.milli) return;
    const r = { id: String(l.src._id || ''), code: String(l.code || ''), date: String(l.date || ''), spec: String(l.spec || ''), quantityMilli: l.milli };
    if (Number.isFinite(l.costFen) && l.costFen > 0) r.priceFenPerTon = Math.round(l.costFen * 1000 / l.milli);
    out.push(r);
  });
  return out;
}
// 批次＝这张出库单按先进先出吃掉的入库层（层上的入库单号）；直发、没吃到层的不给 batches，客户端该格显示「—」，不编
function batchesOfOrder(R, o) {
  const byId = {}; ((R && R.layers) || []).forEach(l => { if (l && l.id !== undefined) byId[l.id] = l; });
  const seen = []; ((R && R.outs) || []).filter(x => x && x.src && String(x.src._id) === String(o._id)).forEach(x => (x.allocs || []).forEach(a => {
    const L = a && a.lot !== null && a.lot !== undefined ? byId[a.lot] : null;
    const c = L && String(L.code || '');
    if (c && seen.indexOf(c) < 0) seen.push(c);
  }));
  return seen.slice(0, 3);
}
function unsettledRowsOf(orders, R) {
  const out = [];
  (orders || []).forEach(o => {
    if (out.length >= ROWS_MAX || !o) return;
    const items = Array.isArray(o.items) ? o.items : [];
    const specs = [...new Set(items.map(i => String(i && i.spec || '')).filter(Boolean))];
    let milli = 0, fen = 0, fenOk = items.length > 0;
    items.forEach(i => { const m = Math.round((Number(i && i.weight) || 0) * 1000); milli += m; const f = toCents(i && i.saleAmount); if (f === null) fenOk = false; else fen += f; });
    const r = { id: String(o._id), code: String(o.code || ''), date: String(o.date || ''), spec: specs.join('、'), quantityMilli: milli };
    if (fenOk && fen > 0) r.saleFen = fen;
    const bs = batchesOfOrder(R, o); if (bs.length) r.batches = bs;   // 云库不收 undefined：没有就不带这个字段
    out.push(r);
  });
  return out;
}
const COLL = 'weekly_report_snap';
const NAMES = ['本期结论', '毛利从哪来', '谁卖的', '货和钱压在哪', '卡在哪'];
function fail(code, missing) { return { ready: false, complete: false, code, missing: missing || [], summary: null, comparison: null, factors: null, blocks: [] }; }
function sum(a, b) { const n = a + b; if (!Number.isSafeInteger(n)) throw Error('UNSAFE_INTEGER'); return n; }
function bjMinute(ms) {
  if (!Number.isFinite(ms)) throw Error('BAD_ASOF');
  return new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
}
function periods(p, today) {
  if (!ymdOk(today)) throw Error('BAD_INPUT');
  p = p || { kind: 'week' };
  let start, end;
  const n = bjDayNo(today), monday = dayOfNo(n - ((n + 3) % 7 + 7) % 7);
  if (p.kind === 'week') { start = monday; end = today; }
  else if (p.kind === 'lastWeek') { start = addDays(monday, -7); end = addDays(monday, -1); }
  else if (p.kind === 'month') { start = today.slice(0, 7) + '-01'; end = today; }
  else if (p.kind === 'lastMonth') { end = addDays(today.slice(0, 7) + '-01', -1); start = end.slice(0, 7) + '-01'; }   // 问205-01：运营报告「上月」（上一个完整自然月）
  else if (p.kind === 'custom') { start = p.start; end = p.end; }
  else throw Error('BAD_INPUT');
  if (!ymdOk(start) || !ymdOk(end) || start > end || end > today) throw Error('BAD_INPUT');
  const days = bjDayNo(end) - bjDayNo(start) + 1;
  let c0, c1;
  if (p.kind === 'week' || p.kind === 'lastWeek') { c0 = addDays(start, -7); c1 = addDays(end, -7); }
  else if (p.kind === 'lastMonth') { c1 = addDays(start, -1); c0 = c1.slice(0, 7) + '-01'; }   // 上月比再上月整月
  else if (p.kind === 'month') {
    c1 = addDays(start, -1); c0 = c1.slice(0, 7) + '-01';
    c1 = dayOfNo(Math.min(bjDayNo(c1), bjDayNo(c0) + Number(end.slice(8)) - 1));
  } else { c1 = addDays(start, -1); c0 = addDays(start, -days); }
  // 问841②（审核裁）：「比上期同期」两边只比已过完的整天，不含今天。本期止日是今天（本周、本月至今、止于今天的自选）时，
  //   比较用的本期缩到 [起日, 昨天]，比较期缩到同天数；本期没有一个过完的整天（周一、月初 1 号）→ cmpCur／cmpPrev 为 null，整块比较不出。
  //   本期合计（summary）含义不动；已过完的期（上周、上月、止日早于今天的自选）两边都不缩，cmpCur／cmpPrev 与 current／compare 相同。
  const yest = addDays(today, -1);
  let cmpCur = [start, end], cmpPrev = [c0, c1];
  if (end > yest) {
    if (start > yest) { cmpCur = null; cmpPrev = null; }
    else {
      const len = bjDayNo(yest) - bjDayNo(start) + 1;
      cmpCur = [start, yest]; cmpPrev = [c0, dayOfNo(Math.min(bjDayNo(c1), bjDayNo(c0) + len - 1))];
    }
  }
  return { kind: p.kind, current: [start, end], compare: [c0, c1], cmpCur, cmpPrev };
}
function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { const t = a % b; a = b; b = t; } return a || 1n; }
function rat(n, d) { n = BigInt(n); d = BigInt(d === undefined ? 1 : d); if (!d) throw Error('ZERO_DENOMINATOR'); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; }
function plus(a, b) { return rat(a.n * b.d + b.n * a.d, a.d * b.d); }
function serial(a) { return { numerator: String(a.n), denominator: String(a.d) }; }
function roundFen(a) { const n = a.n < 0n ? -a.n : a.n; const v = (2n * n + a.d) / (2n * a.d); const r = Number(a.n < 0n ? -v : v); if (!Number.isSafeInteger(r)) throw Error('UNSAFE_INTEGER'); return r; }
function roundYuan(a) { const d = a.d * 100n, n = a.n < 0n ? -a.n : a.n; const v = (n + d / 2n) / d; const r = Number(a.n < 0n ? -v : v); if (!Number.isSafeInteger(r)) throw Error('UNSAFE_INTEGER'); return r; }
function decompose(current, previous) {
  const names = ['volume', 'price', 'cost'], rows = [], totals = names.map(() => rat(0));
  const keys = [...new Set(Object.keys(current).concat(Object.keys(previous)))].sort();
  keys.forEach(key => {
    const a = current[key] || metric(), b = previous[key] || metric();
    let parts;
    if (a.quantityMilli <= 0 || b.quantityMilli <= 0) parts = [rat(a.grossFen - b.grossFen), rat(0), rat(0)];
    else parts = [rat(BigInt(a.quantityMilli - b.quantityMilli) * BigInt(b.grossFen), b.quantityMilli),
      rat(BigInt(a.saleFen) * BigInt(b.quantityMilli) - BigInt(a.quantityMilli) * BigInt(b.saleFen), b.quantityMilli),
      rat(BigInt(a.quantityMilli) * BigInt(b.cogsFen) - BigInt(a.cogsFen) * BigInt(b.quantityMilli), b.quantityMilli)];
    const total = parts.reduce(plus, rat(0));
    if (total.n !== BigInt(a.grossFen - b.grossFen) * total.d) throw Error('REAL_RECONCILIATION_DIFFERENCE');
    parts.forEach((x, i) => { totals[i] = plus(totals[i], x); });
    rows.push(Object.assign({ specKey: key }, factorShape(parts)));
  });
  const out = Object.assign({ rows }, factorShape(totals));
  // 2026-10-16 W5：各规格行四舍五入后的元数相加与合计差几元时，余数落最后一行规格，页面上各行相加＝合计（exact 不动）
  if (rows.length) {
    const last = rows[rows.length - 1];
    names.forEach(k => {
      const gap = out.displayYuan[k] - rows.reduce((a, r) => a + r.displayYuan[k], 0);
      if (gap) last.displayYuan[k] += gap;
    });
  }
  return out;
}
function factorShape(parts) {
  const names = ['volume', 'price', 'cost'], display = parts.map(roundYuan), total = parts.reduce(plus, rat(0));
  const residue = roundYuan(total) - display.reduce((a, b) => a + b, 0);
  let biggest = 0;
  parts.forEach((x, i) => { const y = parts[biggest]; if ((x.n < 0n ? -x.n : x.n) * y.d > (y.n < 0n ? -y.n : y.n) * x.d) biggest = i; });
  display[biggest] += residue;
  // 问094-8-07：精确到分的展示（单位领导按 Fable 裁定 A 看分，不再千元取整）；余数同样落最大一项，三项相加＝合计
  const fen = parts.map(roundFen); fen[biggest] += roundFen(total) - fen.reduce((a, b) => a + b, 0);
  return { exact: Object.assign({ total: serial(total) }, ...names.map((k, i) => ({ [k]: serial(parts[i]) }))),
    displayYuan: Object.assign({}, ...names.map((k, i) => ({ [k]: display[i] }))),
    displayFen: Object.assign({ total: roundFen(total) }, ...names.map((k, i) => ({ [k]: fen[i] }))) };
}
function metric() { return { quantityMilli: 0, outQuantityMilli: 0, directQuantityMilli: 0, pendingMilli: 0, saleFen: 0, cogsFen: 0, grossFen: 0, fundingFen: 0, estimated: false }; }
function append(m, x) {
  [['quantityMilli', 'okMilli'], ['pendingMilli', 'pendMilli'], ['saleFen', 'okSaleFen'], ['cogsFen', 'okCogsFen'], ['fundingFen', 'okFundFen']].forEach(([a, b]) => { if (!Number.isSafeInteger(x[b])) throw Error('FIFO_NOT_READY'); m[a] = sum(m[a], x[b]); });
  m.grossFen = sum(m.saleFen, -m.cogsFen); m.estimated = m.estimated || x.est;
  const bucket = x.src.mode === 'direct' ? 'directQuantityMilli' : 'outQuantityMilli'; m[bucket] = sum(m[bucket], x.okMilli);
}
function decorate(m) {
  m.afterFundingFen = sum(m.grossFen, -m.fundingFen);
  m.grossRatePct = m.quantityMilli > 0 && m.saleFen > 0 ? m.grossFen / m.saleFen * 100 : null;
  m.salePriceFenPerTon = m.quantityMilli > 0 ? m.saleFen * 1000 / m.quantityMilli : null;
  m.costFenPerTon = m.quantityMilli > 0 ? m.cogsFen * 1000 / m.quantityMilli : null;
  m.grossFenPerTon = m.quantityMilli > 0 ? m.grossFen * 1000 / m.quantityMilli : null;
  m.pendingAlert = m.quantityMilli > 0 && m.pendingMilli / m.quantityMilli > .05;
  return m;
}
function windowOf(R, range, inScope, users, prices) {
  const total = metric(), specs = Object.create(null), managers = Object.create(null);
  R.outs.concat(R.direct).filter(x => x.date >= range[0] && x.date <= range[1] && (!inScope || inScope(x.src))).forEach(x => {
    // 2026-11-08 问820 审核裁定：待核只算缺的那部分，不整行移出（取代周报定稿的整行口径）；已计＋待核＝整行。冲回行的待核吨按行带负号。
    const event = x.pendMilli > 0 && x.milli < 0 ? Object.assign({}, x, { pendMilli: -x.pendMilli }) : x;
    append(total, event);
    const s = specs[x.key] || (specs[x.key] = Object.assign(metric(), { specKey: x.key, details: [] })); append(s, event);
    const uu = users.filter(u => u && u.role === 'sales' && u.status === 'active' && u._openid === x.src.salesOpenid);
    const id = uu.length === 1 ? uu[0]._id : 'unassigned';
    // 10-04 18 号页接线：谁卖的一块要显示业务经理姓名（只给名字，不给 openid）
    const m = managers[id] || (managers[id] = Object.assign(metric(), { managerRef: id, managerName: uu.length === 1 && typeof uu[0].name === 'string' ? uu[0].name : '', customers: Object.create(null) })); append(m, event);
    // 10-04 18 号第 3 块「›点开看客户」：同一经理下按购货单位（公司名，custOf）再分一层，与经理行同一事件同一口径，合计＝经理行
    const cn = CN.custOf(x.src), cm = m.customers[cn] || (m.customers[cn] = Object.assign(metric(), { customerName: cn })); append(cm, event);
    let assigned = 0;
    if (event.okMilli !== 0) x.allocs.filter(a => FIFO.okKind(a.kind)).forEach(a => {
      const L = R.layers.find(l => l.id === (a.lot || a.ref));
      if (!L && x.src.mode !== 'direct') throw Error('FIFO_NOT_READY');
      const sale = cumCents(x.okSaleFen, Math.abs(event.okMilli), assigned, Math.abs(a.milli));
      if (!Number.isSafeInteger(sale)) throw Error('FIFO_NOT_READY'); assigned += Math.abs(a.milli);
      const inDate = L ? L.date : x.date, beforeGuide = toCents(PRICE.priceOf(prices, x.spec, inDate)), afterGuide = toCents(PRICE.priceOf(prices, x.spec, x.date));
      s.details.push({ inRef: L ? L.code : x.code, inLine: L ? L.line : x.line, outRef: x.code, outLine: x.line, outId: typeof x.src._id === 'string' ? x.src._id : undefined, inId: L && L.src && typeof L.src._id === 'string' ? L.src._id : undefined, inDate, outDate: x.date, quantityMilli: a.milli,
        sourceType: x.src.mode, saleFen: sale, cogsFen: a.fen, grossFen: sum(sale, -a.fen), ageDays: a.days, estimated: a.est,
        guideInFenPerTon: beforeGuide > 0 ? beforeGuide : null, guideOutFenPerTon: afterGuide > 0 ? afterGuide : null,
        guideChangeFenPerTon: beforeGuide > 0 && afterGuide > 0 ? afterGuide - beforeGuide : null,
        label: a.kind === 'COIL_EXCESS' ? FIFO.coilAllocNote(a) + '，按最后一批进价计入毛利，另行计价' : a.kind === 'BORROW' ? '借货 ' + (Math.abs(a.milli) / 1000).toFixed(3) + ' 吨，由 ' + (L ? L.code : '后到入库') + ' 补还，按补还批进价计入毛利' : L ? '账面成本层，不等于实物批次' : '直发本单成本，不进入在库成本层' });   // 问820：磅差、借货注明在明细说明里
    });
  });
  Object.keys(specs).forEach(k => decorate(specs[k]));
  Object.keys(managers).forEach(k => { const m = decorate(managers[k]); m.customers = Object.values(m.customers).map(decorate).sort((a, b) => b.grossFen - a.grossFen || a.customerName.localeCompare(b.customerName)); });
  return { summary: decorate(total), specs, managers };
}
// N21（10-16）：所选期间逐单亏损清单——按单合计先进先出毛利（收入 − 成本）< 0，亏得多的排前；待核交易整行移出（同周报四数）。
//   只给公司领导／贸易分公司领导（serve 裁）；不进封存快照（seal 前删）；客户名是购货单位公司名（custOf）。
const LOSS_ROWS_MAX = 50;
function lossOrdersOf(R, range, inScope) {
  const by = Object.create(null);
  R.outs.concat(R.direct || []).filter(x => x.date >= range[0] && x.date <= range[1] && x.okMilli !== 0 && (!inScope || inScope(x.src))).forEach(x => {
    const c = String(x.code || ''); if (!c) return;
    const e = by[c] || (by[c] = { code: c, cust: CN.custOf(x.src), tonsMilli: 0, grossFen: 0 });
    e.tonsMilli = sum(e.tonsMilli, Math.abs(Number(x.okMilli) || 0));
    e.grossFen = sum(e.grossFen, sum(Number(x.okSaleFen) || 0, -(Number(x.okCogsFen) || 0)));
  });
  const all = Object.values(by).filter(e => e.grossFen < 0).sort((a, b) => a.grossFen - b.grossFen || (a.code < b.code ? -1 : 1));
  let totalFen = 0, tonsMilli = 0;
  all.forEach(e => { totalFen = sum(totalFen, e.grossFen); tonsMilli = sum(tonsMilli, e.tonsMilli); });
  return { range: [range[0], range[1]], count: all.length, totalFen, tonsMilli,
    rows: all.slice(0, LOSS_ROWS_MAX).map(e => ({ code: e.code, cust: e.cust, tonsMilli: e.tonsMilli, grossFen: e.grossFen,
      perTonFen: e.tonsMilli > 0 ? Math.round(e.grossFen * 1000 / e.tonsMilli) : null })) };
}
// 2026-10-11 用户令（依据 09-29「在库成本改先进先出」）：库龄 30 天以上的货值改先进先出剩余层——
//   取 PRICE.stockLayers 的未卖完入库层（与在库吨、在库货值、批次剩余同一份层），入库日到截止日 > 30 天的层：剩余吨 × 该层进价（整数分，层上已按分记）；
//   有价吨与未计价吨分开列（层没有价的吨记未计价，不估、不吞）；日期缺失的合成层不算库龄。
const AGE_DAYS = 30;
function agedOf(pool, end) {
  const endNo = bjDayNo(end), rows = [];
  let agedMilli = 0, pricedMilli = 0, unpricedMilli = 0, valueFen = 0, batches = 0;
  Object.keys(pool.specs).forEach(k => {
    let aged = 0, priced = 0, fen = 0, nb = 0;
    pool.specs[k].layers.forEach(l => {
      if (!l.date || !(endNo - l.dayNo > AGE_DAYS)) return;
      if (!Number.isSafeInteger(l.leftMilli)) throw Error('INVENTORY_NOT_READY');
      if (l.leftMilli > 0) nb += 1;   // 问029-1「关注 N 批」：FIFO 在库批次里入库已超 30 天、仍有剩余的层数（与货值同一份层）
      aged = sum(aged, l.leftMilli);
      if (l.leftFen !== null && Number.isSafeInteger(l.leftFen)) { priced = sum(priced, l.leftMilli); fen = sum(fen, l.leftFen); }
    });
    if (aged <= 0) return;
    batches += nb; agedMilli = sum(agedMilli, aged); pricedMilli = sum(pricedMilli, priced); unpricedMilli = sum(unpricedMilli, aged - priced); valueFen = sum(valueFen, fen);
    rows.push({ specKey: k, agedMilli: aged, pricedMilli: priced, unpricedMilli: aged - priced, valueFen: fen, batches: nb });
  });
  rows.sort((a, b) => b.valueFen - a.valueFen || a.specKey.localeCompare(b.specKey));
  return { agedMilli, pricedMilli, unpricedMilli, valueFen, batches, rows };
}
// 问029-1「近 14 天出库」：截止日（不晚于今天北京日）往前 14 天，已入账出库单（orders 只含已审批入账的单，计划另表）逐规格吨数；
//   待核交易整行不算（同周报四数）、未来单不算；吨取 okMilli（毫吨整数），最大规格＝吨数最大（并列取规格名小者）
const OUT14_DAYS = 14;
function out14Of(R, end, today, inScope) {
  const cut = (ymdOk(end) && end < today) ? end : today, from = addDays(cut, -(OUT14_DAYS - 1)), by = out14By(R, end, today, inScope);
  const rows = Object.keys(by).filter(k => by[k] > 0).map(k => ({ specKey: k, quantityMilli: by[k] })).sort((a, b) => b.quantityMilli - a.quantityMilli || a.specKey.localeCompare(b.specKey));
  return { days: OUT14_DAYS, range: [from, cut], quantityMilli: rows.reduce((n, r) => sum(n, r.quantityMilli), 0), specs: rows.length, top: rows[0] || null };
}
function out14By(R, end, today, inScope) {
  const cut = (ymdOk(end) && end < today) ? end : today, from = addDays(cut, -(OUT14_DAYS - 1)), by = Object.create(null);
  R.outs.concat(R.direct || []).filter(x => x.date >= from && x.date <= cut && x.okMilli !== 0 && (!inScope || inScope(x.src))).forEach(x => {
    by[x.key] = sum(by[x.key] || 0, Math.abs(Number(x.okMilli) || 0));
  });
  return by;
}
// 问029-5「压库关注」：入库层库龄 ≥21 天且 ≤30 天（超 30 天的另归已超 30 天），按近 14 天出货速度（吨/周＝14 天出库÷2）推算够卖 ≥4 周的层。
//   够卖周数＝该规格在库吨÷周速度；近 14 天没出货的规格不算够卖（速度 0 不除），归已超 30 天或不关注。回测：命中 7、晚 2、漏 1、误报 0（问034）。
const WATCH_MIN_DAYS = 21, WATCH_MIN_WEEKS = 4;
function watchOf(pool, end, outBy) {
  const endNo = bjDayNo(end), rows = [];
  let tonMilli = 0;
  Object.keys(pool.specs).forEach(k => {
    const sp = pool.specs[k], out = (outBy && outBy[k]) || 0, perWeek = out / 2;
    let stock = 0;
    sp.layers.forEach(l => { if (Number.isSafeInteger(l.leftMilli) && l.leftMilli > 0) stock = sum(stock, l.leftMilli); });
    if (!(perWeek > 0)) return;
    const weeks = stock / perWeek;
    if (!(weeks >= WATCH_MIN_WEEKS)) return;
    sp.layers.forEach(l => {
      if (!l.date || !(l.leftMilli > 0)) return;
      const age = endNo - l.dayNo;
      if (!(age >= WATCH_MIN_DAYS && age <= AGE_DAYS)) return;
      tonMilli = sum(tonMilli, l.leftMilli);
      rows.push({ specKey: k, batch: String(l.id || '').split('#')[0], ageDays: age, weeks: Math.round(weeks * 10) / 10, quantityMilli: l.leftMilli });
    });
  });
  rows.sort((x, y) => y.ageDays - x.ageDays || y.quantityMilli - x.quantityMilli || (x.batch < y.batch ? -1 : 1));
  return { minDays: WATCH_MIN_DAYS, minWeeks: WATCH_MIN_WEEKS, batches: rows.length, quantityMilli: tonMilli, rows: rows.slice(0, 20) };
}
// 问088 L435（预览 L435-FIFO怎么算的.png）：在库货值「怎么算的」——全库 FIFO 剩余入库层，按入库日由早到晚；最近 LAYER_CAP 层逐层给，更早的合成一层。
//   只读同一个 pool（与 bookValueFen 同源），不另算；层上的批次号是入库单据层面，分公司／科室领导（inScope）不给。
const LAYER_CAP = 40;
function layersOf(pool) {
  const all = [];
  Object.keys(pool.specs).forEach(k => (pool.specs[k].layers || []).forEach(l => {
    if (!(Number.isSafeInteger(l.leftMilli) && l.leftMilli > 0)) return;
    all.push({ specKey: k, batch: String(l.id || '').split('#')[0], date: String(l.date || ''), leftMilli: l.leftMilli, leftFen: Number.isSafeInteger(l.leftFen) ? l.leftFen : null, est: !!l.est });
  }));
  all.sort((x, y) => (x.date < y.date ? -1 : (x.date > y.date ? 1 : (x.batch < y.batch ? -1 : (x.batch > y.batch ? 1 : 0)))));
  const cut = Math.max(0, all.length - LAYER_CAP), old = all.slice(0, cut);
  let rm = 0, rf = 0, ru = 0;
  old.forEach(l => { rm = sum(rm, l.leftMilli); if (l.leftFen === null) ru = sum(ru, l.leftMilli); else rf = sum(rf, l.leftFen); });
  return { n: all.length, rows: all.slice(cut), rest: cut ? { n: cut, leftMilli: rm, leftFen: rf, unpricedMilli: ru } : null };
}
// 问1203：周报的账本显式——sources.book（自营＝''、集采／本部＝本单位名）；单据一律按 stockOwner === book 取，不再改写货主标记
function bkOf(src) { return String((src && src.book) || ''); }
function inBk(o, bk) { return !!o && String(o.stockOwner || '') === String(bk || ''); }
function inventory(orders, prices, configs, end, inScope, start, outBy, book, bk) {
  // 2026-10-10 K 路 K-2（Codex 0003 §一 K-2）：公共入库是全库实物／成本的权威源——在库吨、货值、库龄一律按全库单据算；
  //   单位筛选（inScope）只作用于销售、毛利、人员、未结清金额、额度已用，另给「本单位出库吨」（本期本单位出库单吨数合计）。
  //   不再先按单位过滤再算在库：公共入库不归单位，过滤后把本单位出库的负流量算成「本单位在库 −X、超卖 X」是假超卖。本版不造货权台账。
  const scoped = inScope ? orders.filter(inScope) : orders;
  if (inScope) configs = [];
  // 2026-10-10 用户令「未来单不算在库」：在库只计业务日 ≤ min(报告截止日, 今天北京日) 的单
  const nowDay = PRICE.stockCutDay(), cutDay = (ymdOk(end) && end < nowDay) ? end : nowDay;
  const pool = PRICE.stockLayers(orders, prices, cutDay, bk), values = PRICE.stockShape(pool);
  // 2026-10-09 K 路 2（Codex 10-10 §一 在库吨）：在库吨＝账面净结存（weight − over，超卖为负），不再只累加被夹零的 weight；
  //   另列正库存吨（positiveMilli）、超卖吨（overMilli）；未计价吨、冲销待核吨、同日顺序假设吨照正本透传。货值仍按正本（超卖不生成负资产）
  let quantityMilli = 0, positiveMilli = 0, overMilli = 0, bookValueFen = 0, unpricedMilli = 0, corrPendMilli = 0, dayAssumedMilli = 0;
  Object.values(values).forEach(v => {
    const q = toMilli(v.weight), f = toCents(v.cost), pw = toMilli(v.pricedW), ov = toMilli(v.over || 0);
    if (q === null || f === null || pw === null || ov === null) throw Error('INVENTORY_NOT_READY');
    quantityMilli = sum(quantityMilli, sum(q, -ov)); positiveMilli = sum(positiveMilli, q); overMilli = sum(overMilli, ov); bookValueFen = sum(bookValueFen, f);
    unpricedMilli = sum(unpricedMilli, v.unpricedW !== undefined ? (toMilli(v.unpricedW) || 0) : Math.max(0, q - pw));
    corrPendMilli = sum(corrPendMilli, toMilli(v.corrPendW || 0) || 0); dayAssumedMilli = sum(dayAssumedMilli, toMilli(v.dayAssumedW || 0) || 0);
  });
  const cfg = configs.filter(x => x && x._id === (bk ? 'CONFIG#' + bk : 'CONFIG'));   // 问1298-04：额度按本账（自营 CONFIG，集采／本部 CONFIG#单位名），不再一律用自营那份
  let fundLimitFen = null, fundRaw = null;
  if (cfg.length === 1) {
    const raw0 = cfg[0].fundBatches;
    // 问894-16：历史期只认日期不晚于报告截止日的打款／退款（同额度页封存周），不让期末之后的新打款压低历史占用率
    const raw = Array.isArray(raw0) && ymdOk(end) ? raw0.filter(b => !b || !ymdOk(String(b.date || '').slice(0, 10)) || String(b.date).slice(0, 10) <= end) : raw0;
    if (Array.isArray(raw) && raw.length) {
      const bad = raw.some(b => !b || !ymdOk(String(b.date || '').slice(0, 10)) || toCents(b.amount) === null || Number(b.amount) === 0);
      // 同额度页：不认识的正额不能被分类器吞成 0；未分类负数仍沿用待核、不扣总额。
      if (!bad && !FBATCH.classifyFund(raw).pending.some(b => b.amount > 0)) { fundLimitFen = toCents(FBATCH.fundTotal(raw)); fundRaw = raw; }
    } else if ((raw === undefined || (Array.isArray(raw) && !raw.length)) && cfg[0].fundLimit !== undefined) fundLimitFen = toCents(cfg[0].fundLimit);
  }
  // 2026-10-16 N16：在库货值半屏按规格数格（在库吨＝净结存同上口径，货值同 values.cost）
  const specsRows = Object.keys(values).map(k => { const v = values[k], q = toMilli(v.weight), ov = toMilli(v.over || 0), f = toCents(v.cost); return (q === null || ov === null || f === null) ? null : { specKey: k, quantityMilli: sum(q, -ov), valueFen: f }; }).filter(x => x && (x.quantityMilli || x.valueFen));
  const aged = agedOf(pool, end), watch = watchOf(pool, end, outBy);
  // 问894-15：有批次时已用／超额取额度页同一份 allocFundEvents（已用封顶在额度、超出单列 over，used＋over＝累计采购额）；无批次沿用累计采购额
  const fa = fundRaw && fundRaw.length ? FBATCH.allocFundEvents(fundRaw, scoped, prices, bk) : null;
  const used = fa ? toCents(fa.used) : toCents(PRICE.fundUsed(scoped, prices, bk)), overF = fa ? toCents(fa.over) : 0;
  let unitOut = 0;
  if (inScope) scoped.filter(o => !o.voided && o.mode === 'out' && (!start || String(o.date) >= start) && String(o.date) <= end).forEach(o => {
    (o.items || []).forEach(i => { const w = toMilli(i.weight); if (w === null) throw Error('INVENTORY_NOT_READY'); unitOut = sum(unitOut, w); });
  });
  // 2026-10-09 K 路 6／10-10 K-2：scope 仍是报告范围（unit／all）；在库吨、货值、库龄的范围另写 stockScope:'all'（全库实物，与库存入口同一个数）
  return { quantityMilli, positiveMilli, overMilli, corrPendMilli, dayAssumedMilli, scope: inScope ? 'unit' : 'all', stockScope: book ? 'book' : 'all', unitOutMilli: inScope ? unitOut : undefined, bookValueFen, valueLabel: '在库货值', valueBasis: '先进先出', cutoff: end, specs: specsRows, unpricedMilli, fundUsedFen: used, fundOverFen: overF, fundLimitFen,
    // 额度真为 0：已用 >0 记 100%、没用记 0（与 AI fundForecast、日报简报同一判据，d341 76c-2／76e-3）；额度读不到（null）不给数
    fundOccupancyPct: fundLimitFen === null || used === null ? null : (fundLimitFen > 0 ? used / fundLimitFen * 100 : (used > 0 ? 100 : 0)),
    aged30Milli: aged.agedMilli, aged30PricedMilli: aged.pricedMilli, aged30UnpricedMilli: aged.unpricedMilli, aged30ValueFen: aged.valueFen, aged30Batches: aged.batches, aged30Specs: aged.rows, fifoLayers: inScope ? undefined : layersOf(pool), watch, watchBatches: watch.batches, watchMilli: watch.quantityMilli,
    ageBasis: '先进先出剩余入库层', aged30TonBasis: '先进先出扣减后剩余入库层的入库日（账面层，不等于实物批次）', aged30ValueBasis: '剩余吨 × 该入库层进价（先进先出）' };
}
// ---------- 2026-10-16 G05／G06／G09 封存的风险事实（只给公司级范围；单位快照不带）----------
// 只封「事实」：封存日在库剩余层、封存日指导价（mark，估算用，不是成交报价）、本周亏损单、待审/锁定计划的两账对照。
// 排行、卖还是压测算、利息、处理办法都在 AI 云函数（core.sellOrHold 同一份纯算层）按这份快照算，读不到封存快照就不算，不回落实时数。
// 封存失败不拖垮周报：整块 status:'unavailable' 带原因。
const RISK_VER = 'g05-1';
function riskFacts(orders, prices, plans, end, start, bk) {
  const out = { ver: RISK_VER, status: 'unavailable', reasons: [], cutoff: end, markBasis: '封存日指导价估算，不是成交报价', specs: [], lossOrders: [], conflicts: [], conflictsStatus: 'unavailable', unbilled: null };
  try {
    const nowDay = PRICE.stockCutDay(), cutDay = (ymdOk(end) && end < nowDay) ? end : nowDay;
    const pool = PRICE.stockLayers(orders, prices, cutDay, bk), R = pool && pool.R;
    if (!R || R.ready === false || (Array.isArray(R.issues) && R.issues.length)) { out.reasons = ['FIFO_NOT_READY']; return out; }
    Object.keys(pool.specs || {}).forEach(k => {
      const sp = pool.specs[k], ls = (sp.layers || []).filter(l => Number(l.leftMilli) > 0);
      if (!ls.length) return;
      const m = toCents(PRICE.priceOf(prices, k, end));
      let band = null;   // 挂牌价统计区间（G03 同一套 priceBand，封存日为止的已发布挂牌价）；样本不足不封
      try { const b = PB.priceBand(prices, k, cutDay, 5); if (b && b.enough && b.low > 0 && b.high > 0) band = { low: b.low, high: b.high, n: b.n, lastDate: b.lastDate }; } catch (e) { band = null; }
      out.specs.push({ specKey: k, band: band, markFen: Number.isSafeInteger(m) && m > 0 ? m : null, pendingMilli: (sp.corrPendM || 0) + (sp.pendOutM || 0) + (sp.overM || 0),
        layers: ls.map(l => ({ date: l.date || null, dayNo: Number.isFinite(l.dayNo) ? l.dayNo : null, leftMilli: l.leftMilli, leftFen: Number.isSafeInteger(l.leftFen) ? l.leftFen : null, est: !!l.est })) });
    });
    // 本周亏损单：本周出库／直发，按单合计 先进先出毛利（收入 − 成本）< 0；待核交易整行移出（同周报四数）
    const byCode = Object.create(null);
    R.outs.concat(R.direct || []).filter(x => x.date >= start && x.date <= end && x.okMilli !== 0).forEach(x => {
      const c = String(x.code || ''); if (!c) return;
      const g = sum(Number(x.okSaleFen) || 0, -(Number(x.okCogsFen) || 0));
      byCode[c] = byCode[c] === undefined ? g : sum(byCode[c], g);
    });
    Object.keys(byCode).forEach(c => { if (byCode[c] < 0) out.lossOrders.push({ code: c, grossFen: byCode[c] }); });
    out.lossOrders.sort((a, b) => a.grossFen - b.grossFen || (a.code < b.code ? -1 : 1));
    out.status = 'ok';
    // 2026-10-16 G12：本周同规格业务经理成交均价差（只事实：最高/最低/名/笔数；公司级快照专属）
    try { out.spread = RMD.spreadFacts(orders, start, end, RMD.cfgOf(null)); } catch (e) { out.spread = null; }
    // 2026-10-16 G07：封存时已出库／直发、自营（不含寄存货）、未作废、销项未开票的单数与吨数（先款后货，不做已开票未回款）
    try {
      let cnt = 0, mil = 0, amt = 0, amtOk = true, oldest = null, oldCode = null;
      (orders || []).forEach(o => {
        if (!o || o.voided === true || !inBk(o, bk) || (o.mode !== 'out' && o.mode !== 'direct') || o.saleInvoiceStatus === 'invoiced') return;
        if (!ymdOk(o.date) || o.date > end) return;
        let w = 0; (o.items || []).forEach(i => { const m = toMilli(i.weight); if (m === null) throw Error('UNBILLED_BAD_WEIGHT'); w = sum(w, m); });
        cnt++; mil = sum(mil, w);
        // 2026-10-16 G26：未开票金额＝出库吨数×本单售价（取单上售价金额 saleAmount，不重估、不动先进先出）；任一行取不到就整项不给
        (o.items || []).forEach(i => { const f = i.saleAmount === undefined || i.saleAmount === null || i.saleAmount === '' ? null : toCents(i.saleAmount); if (f === null || f < 0) amtOk = false; else amt = sum(amt, f); });
        const cd = String(o.code || o._id || '');
        if (oldest === null || o.date < oldest || (o.date === oldest && cd < oldCode)) { oldest = o.date; oldCode = cd; }
      });
      out.unbilled = { count: cnt, milli: mil, amountFen: amtOk ? amt : null, oldestDate: oldest, firstCode: oldCode };
    } catch (e) { out.unbilled = null; }
    // 两账打架：封存时仍待审／锁定的计划，账面（先进先出影子队列）与整规格（加权平均进价）方向严格相反
    try {
      const todayNo = bjDayNo(cutDay), ct = x => { const t = x.createTime; const n = t instanceof Date ? t.getTime() : (t && typeof t === 'object' && t.getTime ? t.getTime() : (typeof t === 'string' ? Date.parse(t) : Number(t))); return isFinite(n) && n > 0 ? n : null; };
      const pend = (plans || []).filter(p => p && !p.voided && inBk(p, bk) && p.mode !== 'direct' && (p.status === 'pending' || p.status === 'locked'));
      if (pend.every(p => ct(p) !== null)) {
        pend.sort((a, b) => ((a.status === 'locked' ? 0 : 1) - (b.status === 'locked' ? 0 : 1)) || (ct(a) - ct(b)) || (String(a._id) < String(b._id) ? -1 : 1));
        const evenMap = {};
        Object.keys(pool.specs || {}).forEach(k => { const sp = pool.specs[k]; evenMap[k] = PLPL.layerBreakeven(sp.layers, todayNo, { pendingMilli: (sp.corrPendM || 0) + (sp.pendOutM || 0) + (sp.overM || 0) }); });
        const queue = pend.map(x => ({ id: String(x._id), rows: (Array.isArray(x.rows) ? x.rows : []).filter(r => (Number(r.weight) || 0) > 0).map(r => ({ spec: r.spec, weight: r.weight, saleAmount: (PLPL.quoteLineCents(r) || 0) / 100 })) }));
        const sh = FIFO.fifoShadowQueue(R, queue, { rateFen: toCents(PRICE.HOLD_RATE), dayNo: todayNo });
        if (sh.status === 'ok') {
          pend.forEach(x => {
            const pl4 = PLPL.calcPL4(x, sh.byId[String(x._id)], evenMap, {}), g = PLPL.calcG06(pl4, x, {});
            if (g.status === 'ok' && g.conflict) out.conflicts.push({ planId: String(x._id), code: String(x.schemeCode || ''), bookFen: g.bookFen, wholeFen: g.wholeFen, direction: g.direction });
          });
          out.conflictsStatus = 'ok';
        }
      }
    } catch (e) { out.conflictsStatus = 'unavailable'; }
  } catch (e) { out.status = 'unavailable'; out.reasons = [String(e && e.message || 'RISK_FAIL')]; out.specs = []; out.lossOrders = []; out.conflicts = []; }
  return out;
}
// 2026-10-16 G22～G29：客户与趋势类事实（只公司级；失败整块写 unavailable，不影响周报其它块）。近 90 天窗口用同一个 windowOf，口径同本周。
function rtrendOf(R, orders, period, current, previous, q, prices, invComparison) {
  try {
    const end = period.current[1];
    const w90 = windowOf(R, [addDays(end, -89), end], q.inScope, q.sources.users.rows, prices);
    return RT.facts({ end, start: period.current[0], current, previous, w90, orders, invComparison });
  } catch (e) { return { ver: RT.VER, status: 'unavailable', reasons: [String(e && e.message || 'RTREND_FAIL')] }; }
}
// 2026-10-16 W3／W8：「暂估没结算」「结算没核」「等审批超 N 小时」三条读现在的数据（封存周也一样，页面不看封存那一刻的旧结论）。
//   W8：结算没核只数本期（报告期内的出库／直发单），早于本期的老单不进本期的数。
function liveStuck(q, orders, plans, R, period, current) {
  const out = [];
  const inScope = q.inScope;
  // 2026-10-24 问094-6-01：「暂估」吨＝本期出库中来自暂估层的出库吨（公司级、单位级同一口径，必 ≤ 本期出库吨）；
  //   暂估层剩余在库吨另给 estInStockMilli（供「卡在哪」用），不再拿全账本暂估入库层吨冒充本期数。
  //   逐笔看出库单的 FIFO 分配：分到暂估层的吨都算（含暂估层尚未定价的 UNPRICED 分配），待核整行移出者不算，同 windowOf 的四数口径。
  const estimated = R.outs.concat(R.direct).filter(x => x.date >= period.current[0] && x.date <= period.current[1] && (!inScope || inScope(x.src)))
    .reduce((n, x) => (x.allocs || []).filter(a => a.est && FIFO.okKind(a.kind)).reduce((v, a) => sum(v, Math.abs(a.milli)), n), 0);
  const layerById = {}; R.layers.forEach(l => { if (l) layerById[l.id] = l; });
  const estInStock = FIFO.fifoLayerLeft(R).filter(L => L.est && L.left > 0 && (!inScope || (layerById[L.id] && layerById[L.id].src && inScope(layerById[L.id].src)))).reduce((n, L) => sum(n, L.left), 0);
  const estIds = R.layers.filter(l => l.est && l.src && (!inScope || inScope(l.src))).map(l => l.src._id);
  if (estimated || estInStock) out.push({ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: estimated, estInStockMilli: estInStock, ref: refOf(estIds), rows: estRowsOf(R.layers.filter(l => l.est && l.src && (!inScope || inScope(l.src)))) });
  const unsettled = new Set(orders.filter(o => !o.voided && ['out', 'direct'].includes(o.mode) && String(o.date) >= period.current[0] && String(o.date) <= period.current[1] && (!inScope || inScope(o)) && o.saleSettleStatus !== 'settled').map(o => o._id));
  if (unsettled.size) out.push({ code: 'SALE_SETTLEMENT_PENDING', count: unsettled.size, ref: refOf([...unsettled]), rows: unsettledRowsOf(orders.filter(o => unsettled.has(o._id)), R) });
  const threshold = q.approvalHours;
  if (Number.isFinite(threshold) && threshold > 0 && Number.isFinite(q.asOfMs)) {
    const delayed = plans.filter(p => p && !p.voided && p.status === 'pending' && inBk(p, bkOf(q.sources)) && (!inScope || inScope(p)) &&   // 问1004-18：自营周报只数自营计划，集采、本部的待审计划不进（否则带出别账计划号）
      Number.isFinite(new Date(p.createTime).getTime()) && q.asOfMs - new Date(p.createTime).getTime() > threshold * 3600000);
    // 等得最久的排前面（审批页「待审」按等待时间从久到短）
    delayed.sort((a, b) => new Date(a.createTime).getTime() - new Date(b.createTime).getTime());
    if (delayed.length) out.push({ code: 'APPROVAL_DELAYED', count: delayed.length, hours: threshold, ref: refOf(delayed.map(p => p._id)) });
  }
  return out;
}
const LIVE_CODES = ['ESTIMATE_NOT_SETTLED', 'SALE_SETTLEMENT_PENDING', 'APPROVAL_DELAYED'];
// 2026-10-16 W2：单据本身坏了（业务日不对、没有明细）的单不拖垮整份周报——单独隔开不进计算，单号只交运维（reportBad），不进周报返回值、不进封存、前端不见
function badOrderRows(rows, bk) {
  return rows.filter(o => inBk(o, bk) && !o.voided && ['in', 'out', 'direct'].includes(o.mode) && (!ymdOk(o.date) || !Array.isArray(o.items)));
}
const BAD_MAX = 20;
function takeBad(r) {
  if (r && typeof r === 'object') delete r.badRows;   // 2026-10-16 N20：逐单明细由 serve 先取走，其余路径（封存）一律不带
  if (!r || !Array.isArray(r.badOrders)) return [];
  const b = r.badOrders; delete r.badOrders; return b;
}
// 2026-10-16 N20：坏单逐行（单号、日期、吨、问题）——只给运维看；其他岗位只给张数
const BAD_WHY = { BAD_DATE: '业务日不对', BAD_EVENT: '没有明细', BAD_QTY: '吨数不对', BAD_SPEC: '规格不对', NEG_QTY: '负数未指回原单', DUPLICATE_EVENT: '单号重复', CORR_ORPHAN: '订正找不到原单', CORR_ORDER: '订正找不到原单', CORR_CHAIN: '订正指向订正', CORR_MODE: '订正与原单类型不符', CORR_SCOPE: '订正与原单单位不符', CORR_EXCESS: '订正超过原单', CORR_USED_LAYER: '订正的货已被用掉', CORR_SIGN: '订正符号不对' };
function badRowOf(o, why) {
  const t = Array.isArray(o.items) ? o.items.reduce((n, i) => n + (Number(i && i.weight) || 0), 0) : null;
  return { code: String(o.code || o._id || ''), id: String(o._id || ''), date: typeof o.date === 'string' ? o.date : '', tons: t === null ? null : Number(t.toFixed(3)), why: why || (!ymdOk(o.date) ? BAD_WHY.BAD_DATE : BAD_WHY.BAD_EVENT) };
}
// W2：先进先出点名的坏单（坏日期、坏吨数、坏规格、订正找不到原单…）同样隔开重算，最多三轮、总数不超过 BAD_MAX
//   N20：有 issues 时先进先出自己会标 ready=false，不能再拿 ready 当前提，否则点名的坏单永远隔不开
const ISOLATE_OK = ['BAD_DATE', 'BAD_EVENT', 'BAD_QTY', 'BAD_SPEC', 'NEG_QTY', 'DUPLICATE_EVENT'];
function isolateBad(orders, R, badSet, badWhy, refifo) {
  for (let round = 0; round < 3 && R.issues.length; round++) {
    const codes = new Set(R.issues.filter(x => ISOLATE_OK.indexOf(x.code) >= 0).map(x => String(x.order || '')).filter(Boolean));   // 只隔开单据自己有毛病的；订正链（找不到原单、超原单…）仍整份不出，同期间指标一致（d1753／d611）
    const hit = orders.filter(o => codes.has(String(o.code || o._id || '')));
    if (!hit.length || badSet.size + hit.length > BAD_MAX) break;
    hit.forEach(o => { badSet.add(o); const is = R.issues.find(x => ISOLATE_OK.indexOf(x.code) >= 0 && String(x.order || '') === String(o.code || o._id || '')); if (is) badWhy.set(o, BAD_WHY[is.code] || '来源数据有误'); });
    orders = orders.filter(o => !badSet.has(o));
    R = refifo(orders);
  }
  return { orders, R };
}
// 问094-8-03：半屏「怎么来的／为什么」用的明细——逐单待核、按客户汇总及客户／经理的量价成本拆分、额度占用。只在实时现算时带，不进封存快照（seal 前删）。
function mergeM(a, b) { ['quantityMilli', 'outQuantityMilli', 'directQuantityMilli', 'pendingMilli', 'saleFen', 'cogsFen', 'fundingFen'].forEach(k => { a[k] = sum(a[k], b[k]); }); a.grossFen = sum(a.saleFen, -a.cogsFen); a.estimated = a.estimated || b.estimated; return a; }
function custAgg(side) {
  const m = Object.create(null);
  Object.values(side.managers).forEach(mm => (mm.customers || []).forEach(c => { const e = m[c.customerName] || (m[c.customerName] = Object.assign(metric(), { customerName: c.customerName })); mergeM(e, c); }));
  Object.values(m).forEach(decorate); return m;
}
function pendRowsOf(R, range, inScope) {
  const by = Object.create(null);
  R.outs.concat(R.direct || []).filter(x => x.date >= range[0] && x.date <= range[1] && x.pendMilli > 0 && (!inScope || inScope(x.src))).forEach(x => {
    const c = String(x.code || ''); if (!c) return;
    const e = by[c] || (by[c] = { code: c, cust: CN.custOf(x.src), date: x.date, pendingMilli: 0 }); e.pendingMilli = sum(e.pendingMilli, Math.abs(x.pendMilli));
    // 问820：盘螺出多于入、超 COIL_TOL（1‰，问973） 的待核行注明磅差（累计超出吨与千分比，吨 3 位、‰ 2 位）
    (x.allocs || []).filter(a => a.kind === 'UNMATCHED' && a.coilBase !== undefined).forEach(a => { e.note = FIFO.coilAllocNote(a); });
  });
  return Object.values(by).sort((a, b) => b.pendingMilli - a.pendingMilli || (a.code < b.code ? -1 : 1)).slice(0, ROWS_MAX);
}
function detailOf(R, period, compare, current, previous, inv, inScope, mismatched, curC) {
  const d = { pendRows: pendRowsOf(R, period.current, inScope), customers: Object.values(custAgg(current)).sort((a, b) => b.grossFen - a.grossFen || a.customerName.localeCompare(b.customerName)), factors: null };
  if (!mismatched) { try { const cc = curC || current; d.factors = { customers: decompose(custAgg(cc), custAgg(previous)), managers: decompose(cc.managers, previous.managers) }; } catch (e) { d.factors = null; } }
  if (!inScope && inv) d.fundDetail = { usedFen: inv.fundUsedFen, limitFen: inv.fundLimitFen, occupancyPct: inv.fundOccupancyPct, specs: inv.specs };
  return d;
}
function build(input) {
  const q = input || {}, sources = q.sources || {};
  const absent = ['orders', 'prices', 'plans', 'users', 'millstock'].filter(k => !sources[k] || sources[k].complete !== true || sources[k].stable !== true || !Array.isArray(sources[k].rows));
  if (absent.length) return fail('SOURCE_INCOMPLETE', absent);
  if (q.fifoReady === false) return fail('FIFO_NOT_READY', ['FIFO_ENGINE']);
  try {
    const period = periods(q.period, q.today), compare = q.comparePeriod || period.compare;
    if (!Array.isArray(compare) || compare.length !== 2 || !compare.every(ymdOk) || compare[0] > compare[1]) return fail('BAD_INPUT');
    const badSet = new Set(badOrderRows(sources.orders.rows, bkOf(sources))), badWhy = new Map();
    if (badSet.size > BAD_MAX) return fail('SOURCE_INCOMPLETE', ['ORDER_DATE_OR_ROWS_INVALID']);   // 坏单成片是来源出了问题，不是个别单，仍整份不出
    let orders = sources.orders.rows.filter(o => inBk(o, bkOf(sources)) && !badSet.has(o) && o.date <= period.current[1]);   // 2026-10-15 审核裁定：寄存货不进自营 FIFO／周报，来源已剔，这里再剔一次
    const prices = PRICE.expandPrices(sources.prices.rows);
    const fifo2 = orders => FIFO.fifoBuild(orders, (i, o) => PRICE.lineCost(i, o.date, prices), { attribution: 'booking', asOf: period.current[1], rateFen: toCents(PRICE.HOLD_RATE) });
    let R = fifo2(orders);
    ({ orders, R } = isolateBad(orders, R, badSet, badWhy, o2 => fifo2(o2)));
    if (R.ready === false || R.issues.length) return fail('FIFO_NOT_READY', ['FIFO_SOURCE_INVALID']);
    const badOrders = [...badSet].map(o => String(o.code || o._id || '')).filter(Boolean).slice(0, BAD_MAX);
    const badRows = [...badSet].filter(o => String(o.code || o._id || '')).slice(0, BAD_MAX).map(o => badRowOf(o, badWhy.get(o)));
    const current = windowOf(R, period.current, q.inScope, sources.users.rows, prices);
    // 问841②：比较块用「过完的整天」窗口；止日不是今天时 cmpCur 就是整个本期（curC 即 current），旧口径不变
    const cmpEmpty = !period.cmpCur, trimmed = !cmpEmpty && period.cmpCur[1] !== period.current[1];
    const curC = cmpEmpty ? null : trimmed ? windowOf(R, period.cmpCur, q.inScope, sources.users.rows, prices) : current;
    const cmpRange = cmpEmpty ? null : (q.comparePeriod ? compare : period.cmpPrev);
    const previous = cmpEmpty ? null : windowOf(R, cmpRange, q.inScope, sources.users.rows, prices);
    const mismatched = q.comparisonVersion && q.comparisonVersion !== VERSION;
    const bottlenecks = [];
    if (mismatched) bottlenecks.push({ code: 'VERSION_MISMATCH' });
    if (current.summary.pendingMilli) bottlenecks.push({ code: 'PENDING', quantityMilli: current.summary.pendingMilli });
    liveStuck(q, orders, sources.plans.rows, R, period, current).forEach(b => bottlenecks.push(b));
    const threshold = q.approvalHours;
    const inv = inventory(orders, prices, sources.millstock.rows, period.current[1], q.inScope, period.current[0], out14By(R, period.current[1], ymdOk(q.today) ? q.today : PRICE.stockCutDay(), null), bookOf(q), bkOf(sources));
    // 问094-8-08：批完后在库（预计）＝在库吨 − 待审批／已锁定提货计划吨（库存在领导审批完才核减，未批的不扣；全库口径，与在库吨同范围）
    // 单位领导不给：待审批吨是全库各单位的合计，会泄露外单位吨数
    inv.fundBadN = badSet.size;   // 问894-19：坏单没计入已用（额度页计），带张数不静默少算
    inv.approvingMilli = q.inScope ? undefined : (sources.plans.rows || []).filter(p => p && !p.voided && inBk(p, bkOf(sources)) && p.mode !== 'direct' && (p.status === 'pending' || p.status === 'locked'))
      .reduce((n, p) => (Array.isArray(p.rows) ? p.rows : []).reduce((m, r) => { const w = toMilli(r && r.weight); return w !== null && w > 0 ? sum(m, w) : m; }, n), 0);
    inv.afterApprovalMilli = q.inScope ? undefined : sum(inv.quantityMilli, -inv.approvingMilli);
    // 2026-10-09 周报 D「较比较期」：库存／资金比的是两个期末点（本期止日 vs 比较期止日），不是期间流量。
    //   比较期止日有同范围的已封存周快照（q.comparisonSnapshot，api 按止日读）就用它封存时的在库数——只有 inventoryValuationVersion 与现行 INV_VERSION 相同才出差额；
    //   旧快照没写版本（null）也算不同。没有封存点时按现行同一版本重算比较期止日（source 'recomputed'，版本必然相同）。
    //   版本不同：不出差额，client 写「版本不同，暂不比较」；盈亏（FIFO weekly-fifo-v1）比较照常，不一并禁掉。
    const cs = q.comparisonSnapshot && typeof q.comparisonSnapshot === 'object' ? q.comparisonSnapshot : null;
    const csVer = cs ? (typeof cs.inventoryValuationVersion === 'string' ? cs.inventoryValuationVersion : null) : INV_VERSION;
    const invComparable = csVer === INV_VERSION && (!q.comparisonInventoryVersion || q.comparisonInventoryVersion === INV_VERSION);
    let invComparison = null;
    if (invComparable) {
      const prev = cs ? (cs.inventory || {}) : inventory(orders.filter(o => o.date <= compare[1]), prices, sources.millstock.rows, compare[1], q.inScope, compare[0], undefined, bookOf(q), bkOf(sources));
      const dif = k => Number.isSafeInteger(inv[k]) && Number.isSafeInteger(prev[k]) ? sum(inv[k], -prev[k]) : null;
      invComparison = { quantityMilli: dif('quantityMilli'), bookValueFen: dif('bookValueFen'), fundUsedFen: dif('fundUsedFen'),
        cutoff: compare[1], source: cs ? 'sealed' : 'recomputed', inventoryValuationVersion: INV_VERSION };
      // 规格级差额：比较期那头没有规格明细（旧封存）就不给，客户端该格不显示
      if (Array.isArray(prev.specs)) {
        const pm = {}; prev.specs.forEach(x => { if (x && x.specKey) pm[x.specKey] = x; });
        invComparison.specs = inv.specs.map(x => ({ specKey: x.specKey, valueFen: sum(x.valueFen, -((pm[x.specKey] || {}).valueFen || 0)) }));
      }
      if (invComparison.quantityMilli === null || invComparison.bookValueFen === null) throw Error('INVENTORY_NOT_READY');
    }
    if (inv.fundLimitFen === null) bottlenecks.push({ code: 'FUND_LIMIT_UNKNOWN' });
    const hash = crypto.createHash('sha256').update(JSON.stringify({ sources, period, version: VERSION })).digest('hex');
    // 问841：本期（本周／本月）零出入库零单据 → 整块对比、因素、规格对比不出；数格由页面换成 text 一句话
    const pe = ymdOk(q.today) ? PE.forPeriod(period.kind, q.today, period.current[0], period.current[1], sources.orders.rows, sources.plans.rows, q.inScope) : null;
    const peOn = !!(pe && pe.empty);
    return { ready: true, complete: true, code: null, scopeKey: q.scopeKey || 'role:boss', calculationVersion: VERSION, sourceHash: hash, snapshotStatus: 'preview_not_sealed', badOrders, badRows,
      lossOrders: q.inScope ? undefined : lossOrdersOf(R, period.current, null),
      detail: detailOf(R, period, compare, current, previous, inv, q.inScope, mismatched || cmpEmpty, curC),
      out14: out14Of(R, period.current[1], ymdOk(q.today) ? q.today : PRICE.stockCutDay(), q.inScope),
      asOfBJ: bjMinute(q.asOfMs), asOfMs: q.asOfMs, period: Object.assign({}, period, { compare }),
      periodEmpty: pe || undefined,
      summary: current.summary, comparison: mismatched || cmpEmpty || peOn ? null : previous.summary,
      comparisonCurrent: trimmed && !mismatched ? curC.summary : undefined,
      comparisonCurrentSpecs: trimmed && !mismatched ? Object.values(curC.specs) : undefined,
      comparisonCurrentManagers: trimmed && !mismatched ? Object.values(curC.managers) : undefined,
      factors: mismatched || cmpEmpty || peOn ? null : decompose(curC.specs, previous.specs),
      specs: Object.values(current.specs).sort((a, b) => b.grossFen - a.grossFen || a.specKey.localeCompare(b.specKey)),
      comparisonSpecs: mismatched || cmpEmpty || peOn ? null : Object.values(previous.specs),
      managers: Object.values(current.managers).sort((a, b) => b.grossFen - a.grossFen || a.managerRef.localeCompare(b.managerRef)),
      comparisonManagers: mismatched || cmpEmpty || peOn ? null : Object.values(previous.managers),
      risk: (q.inScope && !bkOf(sources)) ? undefined : riskFacts(orders, prices, sources.plans.rows, period.current[1], period.current[0], bkOf(sources)),
      rtrend: (q.inScope && !bkOf(sources)) ? undefined : rtrendOf(R, orders, period, curC || current, previous || windowOf(R, compare, q.inScope, sources.users.rows, prices), q, prices, invComparison),
      inventory: inv, inventoryValuationVersion: INV_VERSION, inventoryComparable: invComparable, inventoryComparison: invComparison, bottlenecks, blocks: NAMES.map((title, i) => ({ id: i + 1, title })),
      missing: (Number.isFinite(threshold) && threshold > 0 ? [] : ['APPROVAL_HOURS_NOT_CONFIGURED']).concat(q.inScope ? ['UNIT_FUNDS_NOT_ATTRIBUTED'] : []) };
  } catch (e) { return fail(e.message === 'BAD_INPUT' ? 'BAD_INPUT' : 'FIFO_NOT_READY', [e.message]); }
}
const MONEY = ['saleFen', 'cogsFen', 'fundingFen', 'bookValueFen', 'fundUsedFen', 'fundOverFen', 'fundLimitFen', 'receivableFen', 'aged30ValueFen'];
function snapshotValid(doc) {
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  const validMetric = m => obj(m) && Object.keys(m).every(k => {
    if (['specKey', 'managerRef'].includes(k)) return typeof m[k] === 'string';
    if (MONEY.concat(['quantityMilli', 'outQuantityMilli', 'directQuantityMilli', 'pendingMilli', 'aged30Milli', 'aged30PricedMilli', 'aged30UnpricedMilli', 'aged30Batches', 'watchBatches', 'watchMilli', 'grossFen', 'afterFundingFen', 'unitOutMilli']).includes(k)) return m[k] === null || Number.isSafeInteger(m[k]);
    if (k === 'estimated') return typeof m[k] === 'boolean';
    return true;
  });
  const totals = m => validMetric(m) && ['quantityMilli', 'saleFen', 'cogsFen', 'fundingFen'].every(k => Number.isSafeInteger(m[k]));
  return obj(doc) && totals(doc.summary) && Number.isSafeInteger(doc.summary.pendingMilli) &&
    (doc.comparison == null || validMetric(doc.comparison)) && validMetric(doc.inventory) &&
    Array.isArray(doc.specs) && doc.specs.every(totals) && (doc.comparisonSpecs == null || Array.isArray(doc.comparisonSpecs) && doc.comparisonSpecs.every(totals)) && Array.isArray(doc.managers) && doc.managers.every(totals) &&
    Array.isArray(doc.bottlenecks) && doc.bottlenecks.every(b => obj(b) && typeof b.code === 'string' &&
      (b.count === undefined || (Number.isSafeInteger(b.count) && b.count >= 0)) &&
      (b.quantityMilli === undefined || Number.isSafeInteger(b.quantityMilli)));
}
const PL_EXACT = ['saleFen', 'cogsFen', 'fundingFen'];
function unitMetric(m) {
  if (!m) return null;
  const out = {};
    ['specKey', 'managerRef', 'managerName', 'customerName', 'quantityMilli', 'outQuantityMilli', 'directQuantityMilli', 'pendingMilli', 'aged30Milli', 'aged30PricedMilli', 'aged30UnpricedMilli', 'aged30Batches', 'watchBatches', 'watchMilli', 'unpricedMilli', 'estimated', 'positiveMilli', 'overMilli', 'corrPendMilli', 'dayAssumedMilli', 'scope', 'stockScope', 'unitOutMilli'].forEach(k => { if (m[k] !== undefined) out[k] = m[k]; });
  // 问094-8-05／8-07（Fable 裁定 A、用户定）：单位领导的盈亏四项（销售额、成本、资金成本、毛利）按本单位口径给到分，不再千元取整；
  //   库存货值、额度、未结清等其余金额仍取整到千元（不放宽）
  MONEY.forEach(k => { if (m[k] !== undefined) out[k] = !Number.isSafeInteger(m[k]) ? null : (PL_EXACT.indexOf(k) >= 0 ? m[k] : Math.sign(m[k]) * Math.floor((Math.abs(m[k]) + 50000) / 100000) * 100000); });
  if (out.saleFen !== undefined && out.cogsFen !== undefined && out.fundingFen !== undefined) {
    out.grossFen = out.saleFen - out.cogsFen; decorate(out);
  }
  if (Array.isArray(m.customers)) out.customers = m.customers.map(unitMetric);
  return out;
}
function projectUnit(doc) {
  const specs = (doc.specs || []).map(unitMetric), comparisonSpecs = Array.isArray(doc.comparisonSpecs) ? doc.comparisonSpecs.map(unitMetric) : null;
  const curCSpecs = Array.isArray(doc.comparisonCurrentSpecs) ? doc.comparisonCurrentSpecs.map(unitMetric) : specs;   // 问841②：止日是今天时，比较用「过完的整天」那份规格
  const cmpEmpty = !!(doc.period && doc.period.cmpCur === null);
  let factors = null;
  if (comparisonSpecs && doc.comparison && doc.calculationVersion === VERSION) {
    const map = rows => Object.fromEntries(rows.map(x => [x.specKey, x]));
    const coarse = decompose(map(curCSpecs), map(comparisonSpecs));
    factors = { basis: '本单位口径精确到分', displayYuan: coarse.displayYuan, displayFen: coarse.displayFen,
      rows: coarse.rows.map(x => ({ specKey: x.specKey, displayYuan: x.displayYuan, displayFen: x.displayFen })) };
  }
  return { ready: true, complete: doc.complete, calculationVersion: doc.calculationVersion, revision: doc.revision,
    period: { kind: doc.period.kind, current: doc.period.current.slice(), compare: doc.period.compare.slice(), cmpCur: doc.period.cmpCur === undefined ? undefined : doc.period.cmpCur, cmpPrev: doc.period.cmpPrev === undefined ? undefined : doc.period.cmpPrev }, snapshotStatus: 'sealed', summary: unitMetric(doc.summary), comparison: unitMetric(doc.comparison),
    comparisonCurrent: doc.comparisonCurrent ? unitMetric(doc.comparisonCurrent) : undefined, comparisonCurrentSpecs: Array.isArray(doc.comparisonCurrentSpecs) ? curCSpecs : undefined,
    comparisonCurrentManagers: Array.isArray(doc.comparisonCurrentManagers) ? doc.comparisonCurrentManagers.map(unitMetric) : undefined,
    specs, comparisonSpecs, managers: (doc.managers || []).map(unitMetric),
    comparisonManagers: Array.isArray(doc.comparisonManagers) ? doc.comparisonManagers.map(unitMetric) : null, asOfBJ: typeof doc.asOfBJ === 'string' ? doc.asOfBJ : null,
    inventory: Object.assign(unitMetric(doc.inventory), { valueLabel: '在库货值', valueBasis: '先进先出', cutoff: doc.period.current[1] }),
    inventoryValuationVersion: typeof doc.inventoryValuationVersion === 'string' ? doc.inventoryValuationVersion : null,
    inventoryComparable: doc.inventoryComparable !== false, inventoryComparison: doc.inventoryComparison ? unitMetric(doc.inventoryComparison) : null,
    out14: doc.out14 && Number.isSafeInteger(doc.out14.quantityMilli) ? doc.out14 : undefined,
    factors, bottlenecks: (doc.bottlenecks || []).map(b => ({ code: b.code, quantityMilli: b.quantityMilli, count: b.count, hours: b.hours })),
    blocks: NAMES.map((title, i) => ({ id: i + 1, title })), missing: factors || cmpEmpty ? [] : ['UNIT_COMPARISON_SPECS_NOT_SEALED'] };
}
// 2026-10-09 周报 F／D：按范围＋周读一份真封存快照；范围、周、封存状态、结构任一不符都当没有（不拿别周、别范围的冒充）。
function sealedOk(doc, scope, week) {
  return !!doc && doc.scopeKey === scope && !!doc.period && Array.isArray(doc.period.current) && doc.period.current.join('|') === week.join('|') &&
    doc.snapshotStatus === 'sealed' && !!doc.ready && !!doc.complete && snapshotValid(doc);
}
async function readSealed(readSnapshot, scope, week) {
  if (typeof readSnapshot !== 'function') return null;
  const doc = await readSnapshot(scope, week);
  return sealedOk(doc, scope, week) ? doc : null;
}
// 比较期止日是周日（＝某个完整周的止日）才有封存点可读；否则返回 null，build 按现行版本重算比较期止日。
async function comparisonSealed(readSnapshot, scope, compare) {
  if (!Array.isArray(compare) || !ymdOk(compare[1]) || ((bjDayNo(compare[1]) + 3) % 7 + 7) % 7 !== 6) return null;
  return readSealed(readSnapshot, scope, [addDays(compare[1], -6), compare[1]]);
}
// 2026-10-09 周报 F「8 周走势」：只读已封存周快照（上周往前共 8 个完整周），绝不调 build／loadSources，不实时重估、不补算。
//   缺快照／范围周不符／结构坏 → 该周 sealed:false、why:'missing'；盈亏版本（calculationVersion）≠ 现行 → profit:null、why:'version'；
//   在库计价版本（inventoryValuationVersion）≠ 现行或旧快照没写 → inv:null、invWhy:'version'。前端只在相邻两周都有值时连线。
const TREND_WEEKS = 8;
async function trendOf(readSnapshot, scope, today, unit) {
  const last = periods({ kind: 'lastWeek' }, today).current, points = [];
  for (let i = TREND_WEEKS - 1; i >= 0; i--) {
    const week = [addDays(last[0], -7 * i), addDays(last[1], -7 * i)];
    const doc = await readSealed(readSnapshot, scope, week);
    if (!doc) { points.push({ week, sealed: false, profit: null, inv: null, why: 'missing' }); continue; }
    const m = unit ? unitMetric : (x => x);
    const sm = m(doc.summary), im = doc.inventory ? m(doc.inventory) : null;
    const profit = doc.calculationVersion === VERSION ? { saleFen: sm.saleFen, cogsFen: sm.cogsFen, grossFen: sm.grossFen, quantityMilli: sm.quantityMilli } : null;
    const inv = im && doc.inventoryValuationVersion === INV_VERSION ? { bookValueFen: im.bookValueFen, quantityMilli: im.quantityMilli, aged30ValueFen: Number.isSafeInteger(im.aged30ValueFen) ? im.aged30ValueFen : null } : null;
    points.push({ week, sealed: true, revision: doc.revision, profit, inv, why: profit ? null : 'version', invWhy: inv ? null : 'version' });
  }
  return { weeks: TREND_WEEKS, scopeKey: scope, calculationVersion: VERSION, inventoryValuationVersion: INV_VERSION, source: 'sealed_only', points };
}
// 2026-10-11 用户定「运维看和改都放开」（10-04 原为运维也关）：预付额度已用、额度、占用率（fundUsedFen / fundLimitFen / fundOccupancyPct）
//   和「额度未配置」瓶颈只给运维、公司领导、贸易分公司领导（boss 且 isFullUnit）；分公司 / 科室领导一律去掉（资金成本 fundingFen 不属额度，照给）
const FUND_KEYS = ['fundUsedFen', 'fundOverFen', 'fundLimitFen', 'fundOccupancyPct', 'fundBadN'];
// 2026-10-11 用户定：运维看和改都放开
function fundSee(a) { return !!a && (a.role === 'admin' || (a.role === 'boss' && typeof a.orgUnit === 'string' && a.orgUnit !== '' && OU.isFullUnit(a.orgUnit) && !OU.isConsignUnit(a.orgUnit))); }   // 2026-11-04 问499 审核裁：与 api fundSeeOk 同口径，空单位、寄存账单位不给
function stripFund(r) {
  if (!r || typeof r !== 'object') return r;
  if (r.inventory && typeof r.inventory === 'object') { r.inventory = Object.assign({}, r.inventory); FUND_KEYS.forEach(k => { delete r.inventory[k]; }); }
  if (r.inventoryComparison && typeof r.inventoryComparison === 'object') { r.inventoryComparison = Object.assign({}, r.inventoryComparison); FUND_KEYS.forEach(k => { delete r.inventoryComparison[k]; }); }   // 2026-10-09 D：额度已用的较比较期差额同额度一起裁
  if (Array.isArray(r.bottlenecks)) r.bottlenecks = r.bottlenecks.filter(b => !(b && b.code === 'FUND_LIMIT_UNKNOWN'));
  if (r.detail && typeof r.detail === 'object') { r.detail = Object.assign({}, r.detail); delete r.detail.fundDetail; }   // 问094-8-03：额度占用明细同额度一起裁
  return r;
}
// 问842：毛利率下跌的拆解（只读已有 build／封存的规格毛利，FIFO 口径，范围同本次出口＝按人收口）。
//   毛利率 ＝ 毛利 ÷ 销售额；规格 i 的贡献 ＝ 本期 gi/S本 − 同期 gi/S同，各规格贡献之和恒等于总变化（不另造「其他」凑数；超出前 3 项的并入「其他」）。
//   规格只写规格，不写客户；取不到可比同期、无销售额、拆不出规格 → 返回 null（前端不画 ›、不弹半屏）。数全由程序算，模型只组织话。
function explainDrop(r) {
  if (!r || r.ready !== true || !r.summary || !r.comparison || !Array.isArray(r.specs) || !Array.isArray(r.comparisonSpecs)) return null;
  const S = r.summary.saleFen, P = r.comparison.saleFen, G = r.summary.grossFen, PG = r.comparison.grossFen;
  if (!(S > 0) || !(P > 0) || ![G, PG].every(Number.isFinite)) return null;
  const now = G / S * 100, base = PG / P * 100, delta = now - base;
  const prev = {}; r.comparisonSpecs.forEach(x => { if (x && x.specKey) prev[x.specKey] = x; });
  const keys = [...new Set(r.specs.map(x => x.specKey).concat(Object.keys(prev)))];
  const cur = {}; r.specs.forEach(x => { if (x && x.specKey) cur[x.specKey] = x; });
  const pct = (g, s) => (s > 0 ? g / s * 100 : null);
  const rows = keys.map(k => {
    const a = cur[k], b = prev[k];
    const d = (a ? a.grossFen / S : 0) - (b ? b.grossFen / P : 0);
    const dd = a && Array.isArray(a.details) ? a.details.filter(x => x && x.outRef) : [], seen = new Set(), docs = [], docIds = [];
    dd.forEach(x => { if (!seen.has(x.outRef) && docs.length < 10) { seen.add(x.outRef); docs.push(x.outRef); docIds.push(typeof x.outId === 'string' ? x.outId : ''); } });
    return { spec: k, nowPct: a ? pct(a.grossFen, a.saleFen) : null, basePct: b ? pct(b.grossFen, b.saleFen) : null, deltaPp: d * 100, docs, docIds };
  }).filter(x => Math.abs(x.deltaPp) > 0).sort((x, y) => Math.abs(y.deltaPp) - Math.abs(x.deltaPp) || x.spec.localeCompare(y.spec));
  if (!rows.length) return null;
  let items = rows;
  if (rows.length > 3) { const rest = rows.slice(3); items = rows.slice(0, 3).concat([{ spec: '其他', nowPct: null, basePct: null, deltaPp: rest.reduce((n, x) => n + x.deltaPp, 0), docs: [], docIds: [] }]); }
  return { metric: '毛利率', now, base, deltaPp: delta, items };
}
async function serve(actor, event, deps) {
  const r = await serveRaw(actor, event, deps);
  if (r && r.ready && r.summary && r.comparison && !(r.periodEmpty && r.periodEmpty.empty)) { const ex = explainDrop(r); if (ex) r.explain = ex; }
  // W2：坏单号只交运维（deps.reportBad），不进返回值
  const badRows = r && Array.isArray(r.badRows) ? r.badRows : [];
  const bad = takeBad(r);
  if (r && r.ready && bad.length) { r.badN = bad.length; if (actor && actor.role === 'admin') r.badRows = badRows; }   // N20：张数人人有；逐单只给运维
  if (bad.length && deps && typeof deps.reportBad === 'function') { try { await deps.reportBad(bad); } catch (e) { /* 记不上不影响出报告 */ } }
  if (r && r.lossOrders && !(actor && ((actor.role === 'boss' && typeof actor.orgUnit === 'string' && OU.isFullUnit(actor.orgUnit)) || actor.role === 'admin'))) delete r.lossOrders;   // N21：逐单亏损只给公司领导／贸易分公司领导和运维（问353「运维全部功能可用」）
  return fundSee(actor) ? r : stripFund(r);
}
// W3：封存周报里这三条读现在的数据。没传 loadSources 的调用（演练老路径）保持封存原样；传了但读不全 → 三条去掉并标 LIVE_STUCK_UNAVAILABLE，不拿旧结论冒充现在
async function liveSwap(d, bottlenecks, period, unit) {
  if (typeof d.loadSources !== 'function') return { bottlenecks, missing: [] };
  const keep = (bottlenecks || []).filter(b => LIVE_CODES.indexOf(b.code) < 0);
  let live = null, badRows = [], lossOrders = null, detail = null;
  try {
    const sources = bookSources(await d.loadSources(), unit);
    if (['orders', 'prices', 'plans', 'users', 'millstock'].every(k => sources && sources[k] && sources[k].complete === true && sources[k].stable === true)) {
      const badSet = new Set(badOrderRows(sources.orders.rows, bkOf(sources))), badWhy = new Map();
      let orders = sources.orders.rows.filter(o => inBk(o, bkOf(sources)) && !badSet.has(o) && o.date <= period.current[1]);
      const prices = PRICE.expandPrices(sources.prices.rows);
      const fifo2 = orders => FIFO.fifoBuild(orders, (i, o) => PRICE.lineCost(i, o.date, prices), { attribution: 'booking', asOf: period.current[1], rateFen: toCents(PRICE.HOLD_RATE) });
      let R = fifo2(orders);
      ({ orders, R } = isolateBad(orders, R, badSet, badWhy, fifo2));   // N20：先进先出点名的坏单也隔开，封存周同样数得出
      badRows = [...badSet].filter(o => String(o.code || o._id || '')).slice(0, BAD_MAX).map(o => badRowOf(o, badWhy.get(o)));   // N20：封存周也要看到现在有几张坏单
      if (R.ready !== false && !R.issues.length) {
        if (!unit) lossOrders = lossOrdersOf(R, period.current, null);   // N21：封存周也读现在的逐单亏损
        const inScope = unit ? o => o.orgUnit === unit : undefined;
        const current = windowOf(R, period.current, inScope, sources.users.rows, prices);   // 问094-6-01：公司级也要本期窗口（暂估吨取本期出库）
        live = liveStuck({ inScope, approvalHours: d.approvalHours, asOfMs: d.asOfMs, sources }, orders, sources.plans.rows, R, period, current);
        try { const previous = windowOf(R, period.compare, inScope, sources.users.rows, prices); detail = detailOf(R, period, period.compare, current, previous, null, inScope, false); } catch (e) { detail = null; }   // 问094-8-03：封存周的半屏明细也读现在的单（额度占用不带）
      }
    }
  } catch (e) { live = null; }
  if (!live) return { bottlenecks: keep, missing: ['LIVE_STUCK_UNAVAILABLE'], badRows, lossOrders, detail: null };
  const at = keep.findIndex(b => b.code === 'FUND_LIMIT_UNKNOWN');
  keep.splice(at < 0 ? keep.length : at, 0, ...live);
  return { bottlenecks: keep, missing: [], badRows, lossOrders, detail };
}
// 问1004-115：全库口径（stockScope:'all'）白名单只给运维、公司领导、贸易分公司领导（非 unit: 范围或 FULL_UNITS）；其余单位一律取本账（'book'）
function bookOf(q) { return !!(q && typeof q.scopeKey === 'string' && q.scopeKey.indexOf('unit:') === 0 && !OU.isFullUnit(q.scopeKey.slice(5))); }
// 问1004-75：寄存账单位（集采、本部）领导的周报按他本人那本账算——订单、计划只留货主＝本单位的并去掉货主标记，下游同一套 FIFO／在库照旧；其余单位原样
function bookSources(sources, unit) {
  if (!unit || !OU.isConsignUnit(unit) || !sources) return sources;
  const view = rows => (rows || []).filter(x => x && String(x.stockOwner || '') === unit);   // 问1203：只按 stockOwner === 本账取，不再抹货主；下游凭 sources.book 显式取
  return Object.assign({}, sources, { book: unit, orders: Object.assign({}, sources.orders, { rows: view(sources.orders && sources.orders.consignRows) }), plans: Object.assign({}, sources.plans, { rows: view(sources.plans && sources.plans.rows) }) });
}
// 问1192-04：三本账（自营／集采分公司／物资贸易总部）各封一份上周快照；scopeKey 约定：自营＝role:boss（山晋是自营别名），集采、本部＝unit:<单位>。
//   readBookSnapshot(readSnapshot, book, week) 返回已封存快照或 null（没封、账本名不认都返回 null，不回落到别的账）。
const BOOK_SELF = '自营';
function bookScopeKey(book) {
  const b = String(book || '');
  if (b === BOOK_SELF || b === '山晋') return 'role:boss';
  return OU.isConsignUnit(b) ? 'unit:' + b : null;
}
async function readBookSnapshot(readSnapshot, book, week) {
  const k = bookScopeKey(book);
  if (!k || typeof readSnapshot !== 'function' || !Array.isArray(week) || week.length !== 2) return null;
  const doc = await readSnapshot(k, week);
  return doc && doc.scopeKey === k && doc.snapshotStatus === 'sealed' && doc.ready && doc.complete ? doc : null;
}
async function serveRaw(actor, event, deps) {
  const a = actor || {}, d = deps || {};
  // 问1081-34：白名单（问1085）：单位名经 canonUnit 归并后不在 REG_UNITS 的一律拒（已撤、拼错、未登记）；ORG_UNITS 只增不删，不能当闸
  if (a.status !== 'active' || a.loggedOut === true || !['admin', 'boss'].includes(a.role) ||
    (a.role === 'boss' && (typeof a.orgUnit !== 'string' || !OU.REG_UNITS.includes(OU.canonUnit(a.orgUnit))))) return fail('NO_PERMISSION');
  const today = d.today;
  const ouC = a.role === 'boss' ? OU.canonUnit(a.orgUnit) : '';   // 别名（海南山晋）归并到贸易分公司，数与贸易一致
  if (a.role === 'boss' && !OU.isFullUnit(ouC)) {
    // 2026-10-24 问094-6-13（用户定 A，不隐藏页签）：单位领导上周读本单位封存快照；本周、本月按本单位实时现算（同公司级一套 FIFO，按 orgUnit 隔开，
    //   经 projectUnit 同样取整到千元下发）；自选不给单位领导（隔离越1）。不带 period 的老调用等同上周。
    const pk = event && event.period && typeof event.period === 'object' ? event.period.kind : 'lastWeek';
    if (pk !== 'lastWeek' && pk !== 'week' && pk !== 'month') return fail('NO_PERMISSION');
    const scope = 'unit:' + ouC;
    if (pk === 'week' || pk === 'month') {
      const lp = periods({ kind: pk }, today);
      const unit = ouC, sources = bookSources(await d.loadSources(), unit);
      const comparisonSnapshot = await comparisonSealed(d.readSnapshot, scope, lp.compare);
      const rep = build({ sources, today, asOfMs: d.asOfMs, period: { kind: pk }, scopeKey: scope, inScope: o => o.orgUnit === unit, approvalHours: d.approvalHours, comparisonSnapshot });
      if (!rep || !rep.ready) return rep;
      if (!snapshotValid(rep)) return fail('SNAPSHOT_SCHEMA_INVALID');
      const live = projectUnit(rep);
      live.snapshotStatus = 'preview_not_sealed';
      if (rep.periodEmpty) live.periodEmpty = rep.periodEmpty;   // 问841
      live.bottlenecks = (rep.bottlenecks || []).map(x => ({ code: x.code, quantityMilli: x.quantityMilli, estInStockMilli: x.estInStockMilli, count: x.count, hours: x.hours }));
      if (rep.detail) live.detail = { pendRows: rep.detail.pendRows, customers: rep.detail.customers, factors: rep.detail.factors };   // 问094-8-03/8-05：本单位明细，无额度占用
      if (Array.isArray(rep.badOrders)) { live.badOrders = rep.badOrders; live.badRows = rep.badRows; }   // serve 取走：只剩张数，逐单只给运维
      return Object.assign(live, { trend: await trendOf(d.readSnapshot, scope, today, true) });
    }
    const period = periods({ kind: 'lastWeek' }, today);
    const doc = await d.readSnapshot(scope, period.current);
    if (!doc) return Object.assign(fail('WEEK_NOT_SEALED'), { period });
    if (doc.scopeKey !== scope || !doc.period || !Array.isArray(doc.period.current) || doc.period.current.join('|') !== period.current.join('|') || doc.snapshotStatus !== 'sealed' || !doc.ready || !doc.complete) return fail('SNAPSHOT_SCOPE_INVALID');
    if (!Array.isArray(doc.period.compare) || doc.period.compare.length !== 2 || !doc.period.compare.every(ymdOk)) return fail('SNAPSHOT_SCHEMA_INVALID');
    if (!snapshotValid(doc)) return fail('SNAPSHOT_SCHEMA_INVALID');
    const pu = projectUnit(doc), sw = await liveSwap(d, doc.bottlenecks, period, ouC);
    pu.bottlenecks = sw.bottlenecks.map(b => ({ code: b.code, quantityMilli: b.quantityMilli, estInStockMilli: b.estInStockMilli, count: b.count, hours: b.hours }));
    pu.missing = pu.missing.concat(sw.missing);
    if (sw.detail) pu.detail = { pendRows: sw.detail.pendRows, customers: sw.detail.customers, factors: sw.detail.factors };
    return Object.assign(pu, { trend: await trendOf(d.readSnapshot, scope, today, true) });
  }
  const period = periods(event && event.period, today);
  if ((period.kind === 'lastWeek' || period.kind === 'lastMonth') && typeof d.readSnapshot === 'function') {   // 问205：上月也读封存月快照
    const sealed = await d.readSnapshot('role:boss', period.current);
    if (sealed) {
      if (sealed.scopeKey !== 'role:boss' || !sealed.period || !Array.isArray(sealed.period.current) || sealed.period.current.join('|') !== period.current.join('|') || sealed.snapshotStatus !== 'sealed' || !sealed.ready || !sealed.complete) return fail('SNAPSHOT_SCOPE_INVALID');
      if (!snapshotValid(sealed)) return fail('SNAPSHOT_SCHEMA_INVALID');
      const out = JSON.parse(JSON.stringify(sealed)); delete out._id; delete out.snapshotHash; delete out.risk; delete out.rtrend;   // 2026-10-16 G05/G22：成本层、客户毛利事实不进周报接口，AI 云函数按封存快照算
      const sw = await liveSwap(d, out.bottlenecks, period, null);
      out.bottlenecks = sw.bottlenecks; out.missing = (out.missing || []).concat(sw.missing);
      if (sw.lossOrders) out.lossOrders = sw.lossOrders;
      if (sw.detail) out.detail = sw.detail;
      if (sw.badRows && sw.badRows.length) { out.badOrders = sw.badRows.map(x => x.code); out.badRows = sw.badRows; }   // N20：serve 取走后只剩张数／运维明细
      out.trend = await trendOf(d.readSnapshot, 'role:boss', today, false);
      return out;
    }
  }
  const comparisonSnapshot = await comparisonSealed(d.readSnapshot, 'role:boss', period.compare);
  const sources = await d.loadSources();
  const r = build({ sources, today, asOfMs: d.asOfMs, period: event && event.period, approvalHours: d.approvalHours, comparisonSnapshot });   // 2026-10-05 wfc：实时路径同封存路径取 approvalHours
  // （badOrders 由 serve 取走交运维）
  if (r && r.risk) delete r.risk;
  if (r && r.rtrend) delete r.rtrend;
  if (r && r.ready && typeof d.readSnapshot === 'function') r.trend = await trendOf(d.readSnapshot, 'role:boss', today, false);
  return r;
}

// ---------- 问205：运营报告一键导出的扩展事实（与 build 同一批来源、同一套 FIFO；只读，不写库）----------
// 入参 { sources, period:{kind,start?,end?}, today, inScope? }。inScope 给了＝单位领导版：只给销售侧（车次、周表出库列、品类），
// 不给入库明细、结存对账、库龄、价格史（单位领导不看进价、货值）。
const EXT_VER = 'ext-v1';
const REP_SPECS = [{ label: '盘螺Φ8', spec: '盘螺Φ8' }, { label: '螺纹Φ20', spec: '螺纹钢Φ20' }, { label: '螺纹Φ25', spec: '螺纹钢Φ25' }];
function weekSegs(a, b) {
  const out = []; let s = a;
  while (s <= b) {
    const n = bjDayNo(s), sunday = dayOfNo(n + 6 - ((n + 3) % 7 + 7) % 7);
    const e = sunday < b ? sunday : b; out.push([s, e]); s = addDays(e, 1);
  }
  return out;
}
function reportExt(input) {
  const q = input || {}, sources = q.sources || {}, today = q.today;
  const absent = ['orders', 'prices', 'plans', 'users', 'millstock'].filter(k => !sources[k] || sources[k].complete !== true || sources[k].stable !== true || !Array.isArray(sources[k].rows));
  if (absent.length) return fail('SOURCE_INCOMPLETE', absent);
  try {
    const period = periods(q.period, today), [A, B] = period.current, inScope = q.inScope;
    const badSet = new Set(badOrderRows(sources.orders.rows, bkOf(sources))), badWhy = new Map();
    let orders = sources.orders.rows.filter(o => inBk(o, bkOf(sources)) && !badSet.has(o) && o.date <= B);
    const prices = PRICE.expandPrices(sources.prices.rows);
    const fifo2 = os => FIFO.fifoBuild(os, (i, o) => PRICE.lineCost(i, o.date, prices), { attribution: 'booking', asOf: B, rateFen: toCents(PRICE.HOLD_RATE) });
    let R = fifo2(orders);
    ({ orders, R } = isolateBad(orders, R, badSet, badWhy, o2 => fifo2(o2)));
    if (R.ready === false || R.issues.length) return fail('FIFO_NOT_READY', ['FIFO_SOURCE_INVALID']);
    const users = sources.users.rows;
    const evs = R.outs.concat(R.direct || []).filter(x => x.date >= A && x.date <= B && x.okMilli !== 0 && (!inScope || inScope(x.src)));
    const idOf = x => { const uu = users.filter(u => u && u.role === 'sales' && u.status === 'active' && u._openid === x.src.salesOpenid); return uu.length === 1 ? uu[0]._id : 'unassigned'; };
    const oid = x => String(x.src._id || x.src.code || x.code || '');
    const byCust = Object.create(null), byMgr = Object.create(null), allT = new Set(), custs = new Set();
    const setIn = (m, k, v) => { (m[k] || (m[k] = new Set())).add(v); };
    evs.forEach(x => { const id = idOf(x), cn = CN.custOf(x.src), o = oid(x); setIn(byCust, id + '|' + cn, o); setIn(byMgr, id, o); allT.add(o); custs.add(cn); });
    const cnt = m => { const r = {}; Object.keys(m).forEach(k => { r[k] = m[k].size; }); return r; };
    const weekly = weekSegs(A, B).map(([a, b]) => {
      const w = windowOf(R, [a, b], inScope, users, prices), t = new Set();
      evs.forEach(x => { if (x.date >= a && x.date <= b) t.add(oid(x)); });
      const row = { a, b, outTrucks: t.size, outMilli: w.summary.quantityMilli, saleFen: w.summary.saleFen, inTrucks: null, inMilli: null };
      if (!inScope) {
        let n = 0, m = 0;
        orders.forEach(o => { if (o.voided || o.mode !== 'in' || o.date < a || o.date > b) return; (o.items || []).forEach(i => { const w2 = toMilli(i && i.weight); if (w2 && w2 > 0) { n++; m = sum(m, w2); } }); });
        row.inTrucks = n; row.inMilli = m;
      }
      return row;
    });
    const cats = Object.create(null), win = windowOf(R, [A, B], inScope, users, prices);
    Object.keys(win.specs).forEach(k => {
      const c = PRICE.catOf(k), e = cats[c] || (cats[c] = { cat: c, tonsMilli: 0, saleFen: 0, grossFen: 0 }), s = win.specs[k];
      e.tonsMilli = sum(e.tonsMilli, s.quantityMilli); e.saleFen = sum(e.saleFen, s.saleFen); e.grossFen = sum(e.grossFen, s.grossFen);
    });
    const out = { ver: EXT_VER, period: { kind: period.kind, current: period.current.slice() }, trucks: { out: allT.size, byCust: cnt(byCust), byMgr: cnt(byMgr), custCount: custs.size },
      weekly, cats: Object.values(cats), inbound: null, stock: null, turnoverDays: null, prices: null };
    if (inScope) return out;
    // 入库明细（表2）：每条发货单行一行；单价＝结算价或发货日指导价暂估（lineCost），金额以分
    const inRows = [];
    orders.forEach(o => {
      if (o.voided || o.mode !== 'in' || o.date < A || o.date > B) return;
      (o.items || []).forEach(i => {
        const w2 = toMilli(i && i.weight); if (!w2 || w2 <= 0) return;
        const lc = PRICE.lineCost(i, o.date, prices), pf = toCents(lc.price), af = toCents(lc.amount);
        inRows.push({ date: String(o.date), code: String(o.code || ''), spec: String(i.spec || ''), tonsMilli: w2, priceFenPerTon: lc.priced ? pf : null, amountFen: lc.priced ? af : null, settled: i.settled === true });
      });
    });
    inRows.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.code < y.code ? -1 : x.code > y.code ? 1 : 0));
    out.inbound = { rows: inRows, count: inRows.length, tonsMilli: inRows.reduce((n, r) => sum(n, r.tonsMilli), 0), amountFen: inRows.reduce((n, r) => sum(n, r.amountFen || 0), 0), unpriced: inRows.filter(r => r.amountFen === null).length };
    // 逐单亏损（表10）：按出库单合并，只列毛利为负的单；售价／成本为吨均（分）
    const lb = Object.create(null);
    evs.forEach(x => {
      const c = String(x.code || ''); if (!c) return;
      const e = lb[c] || (lb[c] = { date: x.date, code: c, cust: CN.custOf(x.src), spec: String(x.spec || x.key || ''), tonsMilli: 0, saleFen: 0, cogsFen: 0 });
      e.tonsMilli = sum(e.tonsMilli, Math.abs(Number(x.okMilli) || 0)); e.saleFen = sum(e.saleFen, Number(x.okSaleFen) || 0); e.cogsFen = sum(e.cogsFen, Number(x.okCogsFen) || 0);
    });
    out.losses = Object.values(lb).filter(e => e.tonsMilli > 0 && e.saleFen - e.cogsFen < 0).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.code < b.code ? -1 : 1)).slice(0, 50)
      .map(e => ({ date: e.date, cust: e.cust, spec: e.spec, tonsMilli: e.tonsMilli, salePerTonFen: Math.round(e.saleFen * 1000 / e.tonsMilli), costPerTonFen: Math.round(e.cogsFen * 1000 / e.tonsMilli), lossFen: e.saleFen - e.cogsFen }));
    // 结存对账（表8）与库龄（表9）：期初＝起日前一天的账面净结存，期末＝止日；期间入库／出库按单据合计；差＝期初＋入－出－期末
    const net = v => { const q2 = toMilli(v.weight), ov = toMilli(v.over || 0); return sum(q2, -ov); };
    const open = A > '0000-00-00' ? PRICE.stockShape(PRICE.stockLayers(orders, prices, addDays(A, -1), bkOf(sources))) : {};
    const poolEnd = PRICE.stockLayers(orders, prices, B, bkOf(sources)), close = PRICE.stockShape(poolEnd);
    const flow = {}; 
    orders.forEach(o => {
      if (o.voided || (o.mode !== 'in' && o.mode !== 'out') || o.date < A || o.date > B) return;
      (o.items || []).forEach(i => {
        const w2 = toMilli(i && i.weight); if (w2 === null) throw Error('INVENTORY_NOT_READY:' + String(o.code || o._id || '')); if (!w2) return;   // 问894-13：认不出的吨数不静默跳过，抛未就绪并带单号
        const k = PRICE.specKey(i.spec), f = flow[k] || (flow[k] = { inMilli: 0, outMilli: 0 });
        if (o.mode === 'in') f.inMilli = sum(f.inMilli, w2); else f.outMilli = sum(f.outMilli, w2);
      });
    });
    const keys = [...new Set(Object.keys(open).concat(Object.keys(close), Object.keys(flow)))].sort();
    const rows = keys.map(k => {
      const o0 = open[k] ? net(open[k]) : 0, c0 = close[k] ? net(close[k]) : 0, f = flow[k] || { inMilli: 0, outMilli: 0 };
      return { specKey: k, openMilli: o0, inMilli: f.inMilli, outMilli: f.outMilli, closeMilli: c0, diffMilli: o0 + f.inMilli - f.outMilli - c0 };
    }).filter(r => r.openMilli || r.inMilli || r.outMilli || r.closeMilli);
    const age = [];
    Object.keys(poolEnd.specs).forEach(k => {
      const g = poolEnd.specs[k], ls = (g.layers || []).filter(L => L.leftMilli > 0);
      if (!close[k] || !ls.length) return;
      const v = close[k], cm = net(v); if (cm <= 0) return;
      const dated = ls.filter(L => L.date && ymdOk(L.date)).sort((x, y) => x.date < y.date ? -1 : 1);
      const earliest = dated.length ? dated[0].date : null, days = earliest ? bjDayNo(B) - bjDayNo(earliest) : null;
      const valueFen = toCents(v.cost);
      age.push({ specKey: k, closeMilli: cm, valueFen, unitFenPerTon: valueFen !== null && cm > 0 ? Math.round(valueFen * 1000 / cm) : null, earliest, ageDays: days,
        status: days === null ? null : (days > 60 ? 'slow' : days > 30 ? 'watch' : 'ok') });
    });
    age.sort((x, y) => x.specKey < y.specKey ? -1 : 1);
    const sumK = k => rows.reduce((n, r) => sum(n, r[k]), 0);
    out.stock = { rows, openMilli: sumK('openMilli'), inMilli: sumK('inMilli'), outMilli: sumK('outMilli'), closeMilli: sumK('closeMilli'), tieDiffMilli: sumK('diffMilli'), tieBad: rows.filter(r => r.diffMilli !== 0).map(r => r.specKey), age };
    const days = bjDayNo(B) - bjDayNo(A) + 1;
    out.turnoverDays = KPI.periodKpi(orders, prices, A, B, bkOf(sources)).turnDays;   // 问894 M13：平均周转天数＝平均库存÷日均出货（kpi.periodKpi 同一份，看板同用）；取不到为 null，导出印「—」
    // 价格史（表7）：代表规格逐日比对建龙价（mill），变动日成行；采购价＝指导价−价差（priceOf）。库里没有这三个规格任何价格 → available:false，整表写「暂不可用」
    const has = REP_SPECS.some(r => prices.some(p => Number(p.diameter) === PRICE.diaOf(r.spec) && String(p.category || '') === PRICE.catOf(r.spec)));
    if (!has || !prices.length) out.prices = { available: false, specs: REP_SPECS.map(r => r.label), rows: [], avgSale: [] };
    else {
      const rowsP = []; let last = null;
      for (let d = A; d <= B; d = addDays(d, 1)) {
        const vals = REP_SPECS.map(r => ({ mill: toCents(PRICE.millOf(prices, r.spec, d)), buy: toCents(PRICE.priceOf(prices, r.spec, d)) }));
        const sig = JSON.stringify(vals);
        if (sig !== last && vals.some(v => v.mill > 0)) rowsP.push({ day: d, vals });
        last = sig;
      }
      const avg = REP_SPECS.map(r => { const k = Object.keys(win.specs).find(x => PRICE.diaOf(x) === PRICE.diaOf(r.spec) && PRICE.catOf(x) === PRICE.catOf(r.spec)); const s = k && win.specs[k]; return s && s.quantityMilli > 0 ? Math.round(s.saleFen * 1000 / s.quantityMilli) : null; });
      out.prices = { available: rowsP.length > 0, specs: REP_SPECS.map(r => r.label), rows: rowsP, avgSale: avg };
    }
    return out;
  } catch (e) { return fail('FIFO_NOT_READY', [e.message]); }
}
module.exports = { inventory, bookScopeKey, readBookSnapshot, BOOK_SELF, bookSources, explainDrop, AGE_DAYS, TREND_WEEKS, trendOf, agedOf, comparisonSealed, sealedOk, INV_VERSION, REF_MAX, build, reportExt, EXT_VER, periods, decompose, serve, VERSION, COLL, APPROVAL_HOURS, takeBad, BAD_MAX, RISK_VER };
