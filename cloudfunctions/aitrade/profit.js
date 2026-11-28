// AI 贸易 · 权威盈亏适配器（02 §3）。盈亏只认已定 FIFO 引擎（任务书 V1-2 / 原 C3，正本 shared/fifo.js，运行副本 runtime/fifo.js）；
// 本服务不另写成本算法，也不拿旧的平均成本 / calcPL / 报表函数顶替。行取价 lineCost、资金费率 HOLD_RATE 用 price.js 原样（runtime 副本）。
//
// deps（调用方在服务端组好，原始行不出本函数）：
//   sources: { orders, prices } —— source.readAll 的结果；任一不完整 / 不稳定 → 不出数字（SOURCE_INCOMPLETE）
//   queue:   preview 必填。已批未发的计划影子队列，按服务端提交先后排好：[{ id, dayNo?, rows:[{ spec, weight, saleAmount }] }]，试算排在它们之后
//   inScope: 单位范围谓词 inScope(原单) → bool；全公司口径（FULL_SCOPES）不用给。别的范围不给 → SCOPE_UNRESOLVED
//   actor:   auth.resolveActor 的 actor；全公司口径（FULL_SCOPES）必填（缺 → SCOPE_UNRESOLVED，审核 1635 K2），按人再核（fullActor），单位领导即使 scope 写成 role:boss 也不算全公司
//   knownOtherCostFen: 已知其他费用（整数分）；没有权威来源时不给 → null，扣已知费用后收益随之 null，不当 0
// actual 和 preview 都只读：preview 只影子分配，不占实物、不写任何快照（审批 / 周报快照照旧由原流程留）。
'use strict';
const crypto = require('crypto');
const FF = require('./runtime/fifo.js');
const { lineCost, expandPrices, HOLD_RATE } = require('./runtime/price.js');
const { lineCents, toCents } = require('./runtime/cents.js');
const { bjDayNo, ymdOk } = require('./runtime/bjday.js');
const { specKey } = require('./runtime/speckey.js');
const { isFullUnit } = require('./runtime/orgunits.js');

const FULL_SCOPES = ['role:boss', 'role:admin'];   // 2026-10-03 审核返修③：role:boss 只剩公司领导（单位领导 scopeKey 是 unit:<单位>，不给 inScope → SCOPE_UNRESOLVED）
const RATE_FEN = toCents(HOLD_RATE);   // 资金费率：分/吨/天，权威源 price.js HOLD_RATE（0.45 元 → 45 分）
const isInt = n => typeof n === 'number' && Number.isSafeInteger(n);
// 2026-10-03 审核返修 E（10dc971 核后）：全公司不只认 scopeKey 字符串——调用方带了 actor（auth.resolveActor 出的那份）就再按人核一次：
//   只有运维、公司领导（boss 且单位空或属 FULL_UNITS：公司领导、贸易分公司）算全公司；单位领导（boss 带别的单位，或带 unitScope）、其他岗位一律不算，不给 inScope → SCOPE_UNRESOLVED
function fullActor(a) {
  if (!a || typeof a !== 'object') return false;
  if (typeof a.unitScope === 'string' && a.unitScope) return false;
  if (a.role === 'admin') return true;
  return a.role === 'boss' && (typeof a.orgUnit === 'string' && isFullUnit(a.orgUnit) && a.orgUnit !== '');   // 2026-11-03 问499 修补四 5：空单位不当全公司   // 审核 4c655a7 L1：undefined 不放宽，只认字符串   // 2026-10-03 审核 1640 甲：认 FULL_UNITS（贸易分公司领导＝公司领导）
}

function empty(code, missing) {
  return { ready: false, method: 'FIFO', code: code, calculationVersion: null, sourceHash: null,
    quantityMilli: null, pendingMilli: null, saleFen: null, cogsFen: null, grossFen: null,
    fundingFen: null, knownOtherCostFen: null, contributionFen: null,
    costStatus: 'pending', amountQuality: null, ageBasis: 'unknown', layers: null, missing: missing };
}

// 公共前置：源完整、范围可解析；返回 { err } 或 { R, pred, hash }
function prepare(scope, asOf, deps) {
  const d = deps || {};
  const S = d.sources || {};
  const miss = ['orders', 'prices'].filter(k => !(S[k] && S[k].complete === true && S[k].stable === true));
  if (miss.length) return { err: empty('SOURCE_INCOMPLETE', miss.map(k => 'SOURCE:' + k)) };
  if (!ymdOk(asOf)) return { err: empty('BAD_INPUT', ['AS_OF']) };
  let pred = null;
  // 2026-10-03 审核 1635 K2：全公司口径必须带 actor 按人核；调用方漏传 actor 一律 SCOPE_UNRESOLVED（防单位领导被当全公司）
  if (FULL_SCOPES.indexOf(scope) >= 0 && d.actor === undefined) return { err: empty('SCOPE_UNRESOLVED', ['SCOPE', 'ACTOR']) };
  if (FULL_SCOPES.indexOf(scope) < 0 || !fullActor(d.actor)) {
    if (typeof d.inScope !== 'function') return { err: empty('SCOPE_UNRESOLVED', ['SCOPE']) };
    pred = d.inScope;
  }
  const prices = expandPrices(S.prices.rows);
  const R = FF.fifoBuild(S.orders.rows.filter(o => String((o && o.stockOwner) || '') === String(d.book || '')), (it, o) => lineCost(it, o.date, prices), { asOf: asOf, rateFen: RATE_FEN });
  const mf = k => (S[k].manifest && S[k].manifest.fingerprintAfter) || '';
  const hash = crypto.createHash('sha256').update([R.ver, asOf, mf('orders'), mf('prices')].join('|')).digest('hex');
  return { R: R, pred: pred, hash: hash };
}

// fifoSum 结果 → ProfitResult
function shape(s, hash, deps, extraMissing) {
  const missing = (extraMissing || []).slice();
  const known = isInt(deps && deps.knownOtherCostFen) && deps.knownOtherCostFen >= 0 ? deps.knownOtherCostFen : null;
  if (known === null) missing.push('KNOWN_OTHER_COST');
  if (s.fundingFen === null) missing.push('FUNDING');
  const layers = Object.keys(s.reasons).map(k => ({ kind: k, quantityMilli: s.reasons[k] }));
  layers.unshift({ kind: 'ok', quantityMilli: s.quantityMilli });
  return {
    ready: true, method: 'FIFO', code: null, calculationVersion: s.calculationVersion, sourceHash: hash,
    quantityMilli: s.quantityMilli, pendingMilli: s.pendingMilli, saleFen: s.saleFen, cogsFen: s.cogsFen, grossFen: s.saleFen - s.cogsFen,
    fundingFen: s.fundingFen, knownOtherCostFen: known,
    contributionFen: s.fundingFen === null || known === null ? null : s.saleFen - s.cogsFen - s.fundingFen - known,
    costStatus: s.costStatus,
    amountQuality: s.pendingMilli !== 0 ? 'partial' : (s.costStatus === 'estimated' ? 'estimated' : 'exact'),
    ageBasis: 'fifo_layer_days',
    layers: layers,   // 只给按类别的吨数（ok / SAME_DAY / UNMATCHED / UNPRICED / NO_SALE），不给逐层成本和入库日（防反推进价）
    missing: missing
  };
}

// 实际：关联原业务（出库 / 直发单号或 _id）的已结转 FIFO 盈亏；订正已并回原单
async function actual(q, deps) {
  const p = q || {};
  const refs = Array.isArray(p.businessRefs) ? p.businessRefs.filter(x => typeof x === 'string' && x) : [];
  if (!refs.length) return empty('BAD_INPUT', ['BUSINESS_REFS']);
  const P = prepare(p.scope, p.asOf, deps);
  if (P.err) return P.err;
  const want = {};
  refs.forEach(r => { want[r] = true; });
  const hit = {};
  const pick = X => {
    const id = X.src && X.src._id;
    const k = want[X.code] ? X.code : (want[id] ? id : null);
    if (k === null) return false;
    if (P.pred && !P.pred(X.src)) return false;
    hit[k] = true;
    return true;
  };
  const s = FF.fifoSum(P.R, pick);
  const lost = refs.filter(r => !hit[r]);
  if (lost.length === refs.length) return empty('REF_NOT_FOUND', ['BUSINESS_REFS']);
  return shape(s, P.hash, deps, lost.length ? ['REF_NOT_FOUND:' + lost.length] : []);
}

// 试算：一个规格、一笔量价、持有到 holdUntil。排在已批未发计划之后影子分配，不占实物
async function preview(q, deps) {
  const p = q || {};
  const key = typeof p.specKey === 'string' ? p.specKey : '';
  if (!key || specKey(key) !== key) return empty('BAD_INPUT', ['SPEC_KEY']);
  if (!(isInt(p.quantityMilli) && p.quantityMilli > 0)) return empty('BAD_INPUT', ['QUANTITY']);
  if (!(isInt(p.salePriceFenPerTon) && p.salePriceFenPerTon > 0)) return empty('BAD_INPUT', ['SALE_PRICE']);
  if (!Array.isArray(deps && deps.queue)) return empty('PLAN_QUEUE_MISSING', ['PLAN_QUEUE']);
  const P = prepare(p.scope, p.asOf, deps);
  if (P.err) return P.err;
  const saleFen = lineCents(p.quantityMilli / 1000, p.salePriceFenPerTon / 100);
  if (saleFen === null) return empty('BAD_INPUT', ['SALE_AMOUNT']);
  const holdOk = ymdOk(p.holdUntil) && p.holdUntil >= p.asOf;
  const me = { id: 'preview', dayNo: holdOk ? bjDayNo(p.holdUntil) : bjDayNo(p.asOf),
    rows: [{ spec: key, weight: p.quantityMilli / 1000, saleAmount: saleFen / 100 }] };
  const res = FF.fifoShadow(P.R, deps.queue.concat([me]), { rateFen: RATE_FEN });
  const s = res[res.length - 1];
  if (!holdOk) s.fundingFen = null;   // 没给持有到哪天：资金天数不成立，null 不当 0（D09）
  return shape(s, P.hash, deps, holdOk ? [] : ['HOLD_UNTIL']);
}

// 仅服务端事实推导用：同一FIFO引擎的数量层库龄，不给金额/层号/日期，不冒充实物批次。
function inventoryFacts(orderSource, asOf, book) {
  if (!orderSource || !orderSource.complete || !orderSource.stable || !ymdOk(asOf)) return {};
  const R = FF.fifoBuild(orderSource.rows.filter(o => String((o && o.stockOwner) || '') === String(book || '')), () => ({ priced: false }), { asOf });
  if (R.issues.length) return {};
  const out = Object.create(null);
  R.layers.forEach(L => {
    const n = L.milli - L.used; if (n <= 0) return;
    const a = out[L.key] || (out[L.key] = { layerMilli: 0, oldestDays: 0, ageBasis: 'accounting_layer', ageBand: null });
    a.layerMilli += n; a.oldestDays = Math.max(a.oldestDays, bjDayNo(asOf) - L.dayNo);
  });
  Object.keys(out).forEach(k => { const a = out[k]; a.ageBand = a.oldestDays <= 7 ? '≤7' : a.oldestDays <= 30 ? '8～30' : a.oldestDays <= 60 ? '31～60' : '>60'; });
  return out;
}
module.exports = { actual: actual, preview: preview, RATE_FEN: RATE_FEN, inventoryFacts: inventoryFacts };
