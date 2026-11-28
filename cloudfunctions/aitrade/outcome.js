// AI 贸易 · 建议结果账（2026-10-16 N09）：AI 建议 → 领导决定 → 单据 → 回款 → 账本毛利，一条链核到底。
// 只读、只给公司领导（boss 且 scopeKey＝role:boss、无 unitScope；单位领导、业务岗、客户都拒；运维 10-29 起放开）；不写任何集合、不新增集合。
// 毛利一律走 profit.actual（FIFO 引擎，与周报／看板同一份），不另写算法；只写「关联销售 X 吨，账本毛利 Y 元」。
// 费用（运费、利息、杂费）有一项没算全就不出净收益：杂费目前没有权威来源，恒为缺，所以净收益现在恒不出（netOf 留着，来源接上才会有数）。
// 回款：山晋自营先款后货，没有应收（集采、本部的应收台账不在这里算）；这里的回款只是看关联销售单的 payStatus（paid＝已回款）占多少吨。
'use strict';
const cloud = require('wx-server-sdk');
const store = require('./store');
const source = require('./source');
const profit = require('./profit');
const view = require('./view');
const ids = require('./ids');
const { rejected } = require('./errors');
const { bjDay } = require('./runtime/bjday.js');
const _ = cloud.database().command;

const CASE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const TASK_CAP = 500, CASE_BATCH = 20, APPROVED_CAP = 200, ORDER_CAP = 20000;
const NO = () => rejected('NO_PERMISSION', '无权限');
const isInt = n => typeof n === 'number' && Number.isSafeInteger(n);
const milli = w => { const n = Number(w); return isFinite(n) && n >= 0 ? Math.round(n * 1000) : null; };

// 公司领导：boss、全公司口径、不带单位范围。运维和单位领导一律不算。
function bossOk(actor) {
  return !!actor && ((actor.role === 'boss' && actor.scopeKey === 'role:boss' && !(typeof actor.unitScope === 'string' && actor.unitScope)) || actor.role === 'admin');   // 10-29 用户令：运维全部功能可用，只读账运维可看
}
// 本月／本季的起始北京日
function windowOf(period, today) {
  const y = today.slice(0, 4), m = Number(today.slice(5, 7));
  const m0 = period === 'quarter' ? Math.floor((m - 1) / 3) * 3 + 1 : m;
  return y + '-' + (m0 < 10 ? '0' : '') + m0 + '-01';
}
const dayOfIso = s => { const t = Date.parse(s); return isFinite(t) ? bjDay(t) : ''; };

// 净收益：三项费用都算全才出；否则 null（不当 0）。freight/funding/other 各为 整数分 或 null。
function netOf(grossFen, freightFen, fundingFen, otherFen) {
  if (![grossFen, freightFen, fundingFen, otherFen].every(isInt)) return null;
  return grossFen - freightFen - fundingFen - otherFen;
}

// 一件建议关联的销售单：order 引用直接认；plan 引用取该计划下的出库／直发单。作废、寄存货已被 source 排除。
function ordersOf(refs, orders) {
  const out = {};
  const sale = o => o && o.voided !== true && (o.mode === 'out' || o.mode === 'direct');
  refs.forEach(r => {
    if (!r || typeof r.id !== 'string') return;
    orders.forEach(o => {
      if (!sale(o)) return;
      if (r.kind === 'plan' ? String(o.planId || '') === r.id : (o._id === r.id || o.showCode === r.id || o.code === r.id)) out[o._id] = o;
    });
  });
  return Object.keys(out).map(k => out[k]);
}
function payOf(list) {
  let total = 0, paid = 0, bad = false;
  list.forEach(o => { const m = milli(o.totalWeight); if (m === null) { bad = true; return; } total += m; if (o.payStatus === 'paid') paid += m; });
  if (bad || !list.length) return { stage: 'unknown', totalMilli: null, paidMilli: null };
  return { stage: paid >= total ? 'paid' : paid > 0 ? 'part' : 'none', totalMilli: total, paidMilli: paid };
}
function freightOf(list) {
  if (!list.length) return { known: false, fen: null };
  let fen = 0;
  for (const o of list) {
    const f = Number(o.freight), m = milli(o.totalWeight);
    if (o.freight === undefined || o.freight === null || o.freight === '' || !isFinite(f) || f < 0 || m === null) return { known: false, fen: null };
    fen += Math.round(f * m / 1000 * 100);
  }
  return { known: true, fen: fen };
}
// 毛利：profit.actual；没算全（源不全、引用找不到、有待核吨数）→ pending，不出数
async function ledgerOf(list, asOf, srcs, actor) {
  if (!list.length) return { state: 'none' };
  const r = await profit.actual({ businessRefs: list.map(o => o._id), asOf: asOf, scope: 'role:boss' }, { sources: srcs, actor: actor });
  if (!r.ready) return { state: 'pending', code: r.code };
  if (r.pendingMilli !== 0 || !isInt(r.grossFen) || r.missing.some(m => /^REF_NOT_FOUND/.test(m))) return { state: 'pending', quantityMilli: r.quantityMilli, code: 'PENDING' };
  return { state: 'ok', quantityMilli: r.quantityMilli, grossFen: r.grossFen, fundingFen: isInt(r.fundingFen) ? r.fundingFen : null, saleFen: r.saleFen };
}

async function casesOf(rows) {
  const C = store.trade('ai_trade_cases'), cids = rows.map(r => r.caseId).filter((x, i, a) => typeof x === 'string' && x && a.indexOf(x) === i), by = {};
  for (let i = 0; i < cids.length; i += CASE_BATCH) ((await C.where({ _id: _.in(cids.slice(i, i + CASE_BATCH)) }).get()).data || []).forEach(c => { by[c._id] = c; });
  return by;
}
async function refsOfCase(caseId) {
  const K = store.trade('ai_trade_tasks');
  const ts = (await K.where({ caseId: caseId }).limit(100).get()).data || [];
  const seen = {}, refs = [];
  ts.forEach(t => (Array.isArray(t.linkedBusinessRefs) ? t.linkedBusinessRefs : []).forEach(x => {
    if (x && (x.kind === 'plan' || x.kind === 'order') && typeof x.id === 'string' && x.id && !seen[x.kind + ':' + x.id]) { seen[x.kind + ':' + x.id] = 1; refs.push({ kind: x.kind, id: x.id }); }
  }));
  return refs;
}
const titleOf = cs => (view.TYPE_LABEL[cs.type] || '山晋智能体建议') + (cs.specKey ? ' ' + cs.specKey : '');
async function sourcesOf() {
  const o = await source.readAll('orders', {}, { maxRows: ORDER_CAP }), p = await source.readAll('prices', {}, { maxRows: ORDER_CAP });
  return { orders: o, prices: p, ok: o.complete === true && o.stable === true && p.complete === true && p.stable === true };
}

// 列表：本月／本季（北京日，按案例生成日）
async function book(actor, ev) {
  if (!bossOk(actor)) return NO();
  const period = ev && ev.period === 'quarter' ? 'quarter' : 'month';
  const today = bjDay(Date.now()), from = windowOf(period, today);
  let all, by, srcs;
  try {
    const K = store.trade('ai_trade_tasks');
    all = (await K.where({ recipientScope: 'role:boss', taskKind: 'decide' }).limit(TASK_CAP + 1).get()).data || [];
    if (all.length > TASK_CAP) return { ok: false, code: 'LIST_READ_FAILED', msg: '内容过多，暂时无法读取', completion: 'unknown' };
    by = await casesOf(all);
    srcs = await sourcesOf();
  } catch (e) { console.error('[aitrade] outcome book', e && e.message); return { ok: false, code: 'READ_FAILED', msg: '读取失败，请稍后再试', completion: 'rejected' }; }
  const cs = Object.keys(by).map(k => by[k]).filter(c => c.scopeKey === 'role:boss' && dayOfIso(c.createdAt) >= from && dayOfIso(c.createdAt) <= today);
  const approved = cs.filter(c => c.decision && c.decision.decision === 'approve');
  if (approved.length > APPROVED_CAP) return { ok: false, code: 'LIST_READ_FAILED', msg: '内容过多，暂时无法读取', completion: 'unknown' };
  const items = [], union = {};
  try {
    for (const c of approved.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))) {
      const list = srcs.ok ? ordersOf(await refsOfCase(c._id), srcs.orders.rows) : [];
      if (!list.length) continue;   // 采纳了但还没出单：只进「领导采纳」计数，不进已出单清单
      list.forEach(o => { union[o._id] = o; });
      const led = srcs.ok ? await ledgerOf(list, today, srcs, actor) : { state: 'pending' };
      items.push({ caseId: c._id, title: titleOf(c), pay: payOf(list).stage, ledger: led.state === 'ok' ? { state: 'ok', quantityMilli: led.quantityMilli, grossFen: led.grossFen } : { state: 'pending' } });
    }
  } catch (e) { console.error('[aitrade] outcome book rows', e && e.message); return { ok: false, code: 'READ_FAILED', msg: '读取失败，请稍后再试', completion: 'rejected' }; }
  // 头部合计：同一张销售单被多件建议引用只算一次
  let head = { advice: cs.length, approved: approved.length, quantityMilli: null, grossFen: null };
  const ul = Object.keys(union).map(k => union[k]);
  if (!ul.length) head = { advice: cs.length, approved: approved.length, quantityMilli: 0, grossFen: 0 };
  else if (srcs.ok) {
    try { const l = await ledgerOf(ul, today, srcs, actor); if (l.state === 'ok') head = { advice: cs.length, approved: approved.length, quantityMilli: l.quantityMilli, grossFen: l.grossFen }; }
    catch (e) { console.error('[aitrade] outcome book head', e && e.message); }
  }
  return { ok: true, data: { period: period, from: from, asOf: today, head: head, items: items }, completion: 'done' };
}

// 详情：一件建议的完整链路
async function detail(actor, ev) {
  if (!bossOk(actor)) return NO();
  const caseId = ev && ev.caseId;
  if (typeof caseId !== 'string' || !CASE_RE.test(caseId)) return rejected('BAD_REQUEST', '参数不完整');
  const today = bjDay(Date.now());
  let cs, ver = null, refs, srcs, plans = [], decider = null;
  try {
    cs = (await store.getDoc(store.trade('ai_trade_cases'), caseId));
    if (!cs || cs.scopeKey !== 'role:boss') return rejected('TASK_NOT_FOUND', '没有找到这件事');
    const d = cs.decision;
    ver = await store.getDoc(store.trade('ai_trade_versions'), ids.versionId(caseId, d && d.version ? d.version : cs.currentVersion));
    refs = d && d.decision === 'approve' ? await refsOfCase(caseId) : [];
    srcs = await sourcesOf();
    if (d && d.byUserId) { const u = await store.biz.findOne('users', { _id: d.byUserId }); decider = u && typeof u.name === 'string' ? u.name : null; }
    const pids = refs.filter(r => r.kind === 'plan').map(r => r.id);
    for (const id of pids) { const p = await store.biz.findOne('plans', { _id: id }); if (p) plans.push(p); }
  } catch (e) { console.error('[aitrade] outcome detail', e && e.message); return { ok: false, code: 'READ_FAILED', msg: '读取失败，请稍后再试', completion: 'rejected' }; }
  const d = cs.decision || null;
  const sc = ver && Array.isArray(ver.scenarios) ? (ver.scenarios.filter(s => d && s.id === d.scenarioId)[0] || ver.scenarios[0] || null) : null;
  const list = srcs.ok ? ordersOf(refs, srcs.orders.rows) : [];
  const pay = payOf(list), fr = freightOf(list);
  const led = list.length ? (srcs.ok ? await ledgerOf(list, today, srcs, actor) : { state: 'pending' }) : { state: 'none' };
  const gross = led.state === 'ok' ? led.grossFen : null;
  const funding = led.state === 'ok' ? led.fundingFen : null;
  const other = null;   // 杂费没有权威来源
  const shipped = list.reduce((a, o) => a + (milli(o.totalWeight) || 0), 0);
  return { ok: true, data: {
    caseId: caseId, title: titleOf(cs), asOf: today,
    advice: { at: dayOfIso(cs.createdAt), type: view.TYPE_LABEL[cs.type] || '', specKey: cs.specKey || '', quantityMilli: sc && isInt(sc.quantityMilli) ? sc.quantityMilli : null },
    decision: d ? { decision: d.decision, by: decider, at: dayOfIso(d.at) } : null,
    docs: { plans: plans.map(p => String(p.code || p.schemeCode || p._id)), orders: list.length, shippedMilli: list.length ? shipped : null },
    pay: pay,
    ledger: led.state === 'ok' ? { state: 'ok', quantityMilli: led.quantityMilli, grossFen: led.grossFen } : { state: led.state },
    fees: { freight: fr.known, interest: funding !== null, other: false },
    net: netOf(gross, fr.fen, funding, other)
  }, completion: 'done' };
}

module.exports = { book: book, detail: detail, netOf: netOf, bossOk: bossOk, windowOf: windowOf, ordersOf: ordersOf, payOf: payOf, freightOf: freightOf };
