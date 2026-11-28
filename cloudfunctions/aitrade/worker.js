// AI 贸易 · 扫描规则接线（手册 01 T04/T09）：把 source.readFacts → rules.analyze 包成 tick 的 rule（{ key, types, produce }）。
// 自营库存 / 有效成交的派生（任务书 A1）未就绪时 facts 里 stock/trades 是 null、missing 带 DEPENDENCY_BLOCKED：
// 此时不能当「没有机会」去撤旧机会，所以回 FACTS_NOT_READY，扫描如实记错、旧机会不动；源读失败另由 SYSTEM_FAILURE 机会给运维。
'use strict';
const source = require('./source');
const rules = require('./rules');
const profit = require('./profit');
const { bjDay } = require('./runtime/bjday.js');

const BLOCKED = f => (f.missing || []).some(m => m && m.code === 'DEPENDENCY_BLOCKED');
// 审核 A1 合入项 2：profit 的 sources / actor / queue / inScope 由服务端在这里绑定，rules 只传业务参数。
//   sources：orders、prices 两个源整读（不完整就原样交给 profit，回 SOURCE_INCOMPLETE）；actor：只有公司级范围（role:boss）才带公司领导身份，其余范围不带 → SCOPE_UNRESOLVED，不放宽；
//   queue：已批未发计划的影子队列由 deps.queueOf 给（顺序口径待审核定）；没给就不传，profit.preview 回 PLAN_QUEUE_MISSING，情景不 ready，不拿空队列顶替。
function bindProfit(cfg, deps) {
  const cap = (cfg && cfg.sourceMaxRows) || 20000;
  let cache = null;
  const load = async () => {
    if (!cache) cache = (async () => ({ orders: await source.readAll('orders', {}, { maxRows: cap }), prices: await source.readAll('prices', {}, { maxRows: cap }) }))();
    return cache;
  };
  const bind = async (q) => {
    const d = { sources: await load() };
    if (q && q.scope === 'role:boss') d.actor = { role: 'boss', orgUnit: '公司领导' };
    if (typeof deps.queueOf === 'function') d.queue = await deps.queueOf(d.sources, q);
    return d;
  };
  return {
    preview: async (q) => profit.preview(q, await bind(q)),
    actual: async (q) => profit.actual(q, await bind(q))
  };
}
function make(deps) {
  deps = deps || {};
  return {
    key: 'trade-rules', types: rules.TYPES,
    produce: async (ctx) => {
      const cfg = ctx.cfg;
      const facts = await (deps.readFacts || source.readFacts)({ scopeKey: 'role:boss', requiredSources: ['orders', 'plans', 'prices'], optionalSources: ['users', 'millstock'] }, { maxRows: cfg.sourceMaxRows || 20000 });
      const nowBJ = bjDay(Date.now());
      if (!facts.complete) {                       // 源读不全：只出给运维的故障机会，不出经营机会
        const list = rules.detectCases({ scopeKey: 'role:admin', missing: facts.missing }, cfg, nowBJ);
        return { candidates: await Promise.all(list.map(c => rules.evaluateCase(c, facts, cfg, null, nowBJ))) };
      }
      if (BLOCKED(facts) && (facts.stock === null || facts.trades === null)) return { code: 'FACTS_NOT_READY' };
      return { candidates: await rules.analyze(facts, cfg, deps.adapter || bindProfit(cfg, deps), nowBJ) };
    }
  };
}
module.exports = { make: make, bindProfit: bindProfit };
