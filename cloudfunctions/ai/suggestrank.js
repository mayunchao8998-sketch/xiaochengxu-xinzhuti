// -*- coding: utf-8 -*-
// 问723：首页「试着问问」胶囊按本岗位近 30 天的真实问法排序（只读、只留文字和次数）。
// 规矩：
//  - 来源只有 ai_traces（trace.js 写的一问一行；开关 traceOn 关着就没有行，自然回退静态清单）；只读，一行都不写。
//  - 只取同岗位、同一本账（trace.bookOf＝山晋／集采／本部）的行；三本账不混；客户岗不做（回退）。
//  - 每句先过 aimask.maskText；脱敏后与原句不一样（带手机号、卡号、邮箱等）的整句丢掉；上文续问的轮丢掉（不是单句能直答的）。
//  - 只留「现在就能程序直答」的问法：快路径、数字快路径、场景表命中的（点开不调模型）；命中要看本岗位工具名单。
//  - 按归一后的句子计次，次数降序、同次数先出现者在前；展示的是脱敏后的原句。内存里只有句子和次数，不带 openid、姓名、uk。
//  - 样本不够（直答的不同问法不到 MIN_DISTINCT 条）或读失败：原样返回静态 suggestFor，输出形状和条数都不变。
'use strict';
const SC = require('./scenes.js');
const MASK = require('./aimask.js');

const DAYS = 30;
const MIN_DISTINCT = 3;
const READ_LIMIT = 500;
const ROLES = ['boss', 'admin', 'sales', 'keeper', 'purchase'];

// 直答链：与 index.js 固定流程同序（快路径、数字快路径、场景表）；命中返回 true
function direct(q, role, allowed, specOf) {
  try {
    return !!(require('./fastpath.js').match(q, allowed, false)
      || require('./finnum.js').fastMatch(q, allowed, false, specOf, role)
      || SC.match(role, q, allowed, false));
  } catch (e) { return false; }
}

// rows：[{ q, prior?, day? }]；返回 [{ text, n }]（次数降序，同次数先出现在前）
function count(rows, o) {
  const op = o || {}, map = Object.create(null), order = [];
  (Array.isArray(rows) ? rows : []).forEach(r => {
    if (!r || typeof r.q !== 'string') return;
    if (Array.isArray(r.prior) && r.prior.length) return;
    const raw = r.q.trim();
    if (!raw || raw.length > 20) return;
    const masked = MASK.maskText(raw);
    if (masked !== raw) return;
    if (!direct(masked, op.role, op.allowed, op.specOf)) return;
    const k = SC.norm(masked);
    if (!k) return;
    if (!map[k]) { map[k] = { text: masked, n: 0 }; order.push(k); }
    map[k].n++;
  });
  return order.map((k, i) => ({ x: map[k], i })).sort((a, b) => (b.x.n - a.x.n) || (a.i - b.i)).map(z => z.x);
}

// base：静态 suggestFor 的结果（[{key,label,ask,kb?}]）。条数、形状、知识类胶囊位置都不变；
// 排出来的问法顶替静态的前几条，不够的用静态的补，不重复；样本不足原样返回 base。
function rank(base, ranked) {
  const b = Array.isArray(base) ? base : [];
  if (!Array.isArray(ranked) || ranked.length < MIN_DISTINCT) return b;
  const kb = b.filter(x => x && x.kb), plain = b.filter(x => !(x && x.kb));
  if (!plain.length) return b;
  const seen = Object.create(null), out = [];
  const push = t => { const k = SC.norm(t); if (k && !seen[k] && out.length < plain.length) { seen[k] = 1; out.push(t); } };
  ranked.forEach(x => push(x.text));
  plain.forEach(x => push(x.ask));
  return out.map((t, i) => ({ key: 'sg' + i, label: t, ask: t })).concat(kb);
}

// 读近 30 天本岗位本账的问句；只返回 { q, prior }，不带别的字段
async function load(coll, me, book, now) {
  const since = new Date((now || new Date()).getTime() + 8 * 3600000 - DAYS * 86400000).toISOString().slice(0, 10);
  const r = await coll.where({ role: me.role, book }).orderBy('ts', 'desc').limit(READ_LIMIT).get();
  return ((r && r.data) || []).filter(x => x && String(x.day || '') >= since)
    .map(x => ({ q: x.q, prior: x.prior }));
}

// 入口：永不抛错。deps：{ coll(name), data, asst, now? }；base＝静态 suggestFor 的结果
async function pick(me, base, deps) {
  try {
    if (!me || ROLES.indexOf(me.role) < 0 || !deps) return base;
    const book = require('./trace.js').bookOf(me, null, deps.data.ledgerUnit(me));
    const rows = await load(deps.coll('ai_traces'), me, book, deps.now);
    const allowed = deps.asst.toolsFor(me.role, me).map(t => t.name);
    return rank(base, count(rows, { role: me.role, allowed, specOf: deps.asst.specOf }));
  } catch (e) { return base; }
}
module.exports = { DAYS, MIN_DISTINCT, direct, count, rank, load, pick };
