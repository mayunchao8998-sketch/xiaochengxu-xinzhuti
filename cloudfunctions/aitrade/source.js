// AI 贸易 · 完整读取（手册 01 T02、02 §3）：_id 游标 100 条一页；满技术上限探下一条，越限显式不完整；
// 收集后再读一遍核指纹，不一致最多重读两次，仍变标不稳定。这是「前后核验」，不是数据库事务快照；最终业务动作仍由原事务重核。
// 原始行只留在服务端内部，不进 FactBundle、不进日志。
'use strict';
const crypto = require('crypto');
const store = require('./store');
const { bjDay } = require('./runtime/bjday.js');

const PAGE = 100;
const MAX_RETRY = 2;
const SOURCES = ['orders', 'plans', 'prices', 'users', 'millstock'];

function canon(v) {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const fp = rows => crypto.createHash('sha256').update(canon(rows)).digest('hex');

// 一遍完整收集：{ rows } 或 { code, rows }
async function collect(coll, where, cap) {
  const rows = [];
  let after = '';
  for (;;) {
    const want = Math.min(PAGE, cap - rows.length);
    const page = await store.biz.page(coll, where, after, want);
    for (const r of page) {
      if (!r || typeof r._id !== 'string' || !r._id) return { code: 'SOURCE_BAD_ID', rows: [] };
      rows.push(r);
    }
    if (page.length < want) return { rows: rows };
    after = rows[rows.length - 1]._id;
    if (rows.length >= cap) {
      const probe = await store.biz.page(coll, where, after, 1);
      return probe.length ? { code: 'SOURCE_OVER_LIMIT', rows: rows } : { rows: rows };
    }
  }
}

async function readAll(coll, where, opts) {
  if (store.BIZ_READ.indexOf(coll) < 0 || SOURCES.indexOf(coll) < 0) throw new Error('SOURCE_DENIED: ' + String(coll));
  const cap = opts && opts.maxRows;
  const manifest = { collection: coll, countBefore: null, countRead: 0, countAfter: null, fingerprintBefore: null, fingerprintAfter: null, completedAt: null, complete: false };
  const out = (code, rows, extra) => Object.assign({ complete: false, stable: false, code: code, rows: rows || [], retries: 0, manifest: manifest }, extra || {});
  if (!(Number.isInteger(cap) && cap > 0)) return out('SOURCE_LIMIT_INVALID');
  try {
    manifest.countBefore = await store.biz.count(coll, where);
    let a = await collect(coll, where, cap);
    if (a.code) { manifest.countRead = a.rows.length; return out(a.code, a.code === 'SOURCE_OVER_LIMIT' ? a.rows : []); }
    let retries = 0;
    for (;;) {
      const b = await collect(coll, where, cap);
      if (b.code) { manifest.countRead = b.rows.length; return out(b.code, b.code === 'SOURCE_OVER_LIMIT' ? b.rows : [], { retries: retries }); }
      manifest.fingerprintBefore = fp(a.rows);
      manifest.fingerprintAfter = fp(b.rows);
      if (manifest.fingerprintBefore === manifest.fingerprintAfter) {
        manifest.countRead = b.rows.length;
        manifest.countAfter = await store.biz.count(coll, where);
        if (!Number.isSafeInteger(manifest.countAfter) || manifest.countAfter !== b.rows.length) return out('SOURCE_COUNT_MISMATCH');
        manifest.completedAt = new Date(Date.now()).toISOString();
        manifest.complete = true;
        // 2026-10-15 审核裁定：智能体看的是公司自营口径，寄存货（stockOwner 非空）的入库和销售不进来源（完整性、稳定性、指纹仍按原始全量核过）
        // 2026-11-08 问774：四档提醒 G30 三家各一本账，要看寄存账本——只有显式 keepConsign 才带出，其余调用方（G10～G20 等）照旧只见自营
        return { complete: true, stable: true, rows: coll === 'orders' && opts && typeof opts.book === 'string' ? b.rows.filter(o => String((o && o.stockOwner) || '') === opts.book) : (coll === 'orders' && !(opts && opts.keepConsign) ? b.rows.filter(o => !(o && o.stockOwner)) : b.rows), retries: retries, manifest: manifest };   // 问1299-10：opts.book 点名取哪本账（空串＝自营）
      }
      if (retries >= MAX_RETRY) { manifest.countRead = b.rows.length; return out('SOURCE_UNSTABLE', [], { retries: retries }); }
      retries++;
      a = b;
    }
  } catch (e) {
    return out('SOURCE_READ_FAILED');
  }
}

// 内部用：带原始行，给后续规则函数
async function readSources(required, optional, deps) {
  const cap = (deps && deps.maxRows) || 20000;
  const res = {};
  for (const s of required.concat(optional)) {
    if (SOURCES.indexOf(s) < 0) throw new Error('SOURCE_DENIED: ' + String(s));
    if (!res[s]) res[s] = await readAll(s, {}, { maxRows: cap });
  }
  return res;
}

// FactBundle（02 §3）：只带派生事实与缺口，不带原始行
async function readFacts(q, deps) {
  const required = (q && q.requiredSources) || [];
  const optional = ((q && q.optionalSources) || []).filter(s => required.indexOf(s) < 0);
  let res = await readSources(required, optional, deps);
  // 每个源的前后核验不是跨集合快照；再核整个向量，防orders核完后plans读取期间变化。
  for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
    const next = await readSources(required, optional, deps);
    const changed = Object.keys(res).filter(s => res[s].complete && next[s].complete && fp(res[s].rows) !== fp(next[s].rows));
    res = next;
    if (!changed.length) break;
    if (attempt === MAX_RETRY) changed.forEach(s => { res[s] = Object.assign({}, res[s], { complete: false, stable: false, code: 'SOURCE_UNSTABLE', rows: [] }); res[s].manifest.complete = false; });
  }
  const missing = [];
  Object.keys(res).forEach(s => { if (!res[s].complete) missing.push({ source: s, code: res[s].code, required: required.indexOf(s) >= 0 }); });
  const derived = require('./source-facts').derive(res, bjDay(Date.now()));
  const complete = required.every(s => res[s].complete) && (required.includes('orders') && required.includes('plans') ? derived.derivedComplete : true);
  missing.push.apply(missing, derived.missing);
  missing.push({ source: 'cost', code: 'VIA_PROFIT_ADAPTER' });   // 2026-10-03 V1-2：FIFO 引擎已定；成本 / 毛利只经 profit.js（profitAdapter）出，FactBundle 不带
  const facts = Object.assign({}, derived, {
    scopeKey: q && q.scopeKey, asOfBJ: bjDay(Date.now()),
    sourceManifest: Object.keys(res).map(s => res[s].manifest),
    complete: complete, stable: required.every(s => res[s].stable),
    missing: missing, costStatus: 'VIA_PROFIT_ADAPTER'
  });
  delete facts.derivedComplete;
  if (facts.stock && res.orders && res.orders.complete) {
    const ages = require('./profit').inventoryFacts(res.orders, facts.asOfBJ);
    facts.stock.forEach(s => {
      const a = ages[s.specKey]; if (a) Object.assign(s, a);
      if (a && s.physicalMilli !== s.layerMilli) {
        s.discrepancy = true;
        facts.missing.push({ source: 'stock', code: 'STOCK_LAYER_DISCREPANCY', specKey: s.specKey });
      }
    });
  }
  return facts;
}
module.exports = { readAll: readAll, readSources: readSources, readFacts: readFacts, fingerprint: fp, SOURCES: SOURCES };
