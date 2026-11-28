// -*- coding: utf-8 -*-
// 问219-3／217-2：结果为 0（或偏少）先用程序查是不是数据缺口，缺口照实说，绝不直接答「0 吨」。
// 事故：运维代录的出库单 salesOpenid 为空，AI 按业务员只认 openid（data.js 归属口径不变：不按 salesManager 名字认），筛出 0 就答「0 吨」。
// 本模块只读已取到的单据，不改归属口径：按名字另算一个「参考数」告诉用户，不并进名下合计。
// 缺口类：①未挂账号（salesOpenid 空而 salesManager 是此人）②已作废单（口径外）③本人名下但不在区间内、别的月有（只提示有无）。
'use strict';
const clean = s => String(s == null ? '' : s).replace(/\s+/g, '').trim();
const t3 = n => (Math.round(Number(n || 0) * 1000) / 1000).toFixed(3);

// orders＝已按岗位隔开的单据；person＝{name, ids}；opt＝{a,b,spec,normSpec}
function scan(orders, person, opt) {
  const o0 = opt || {}, name = clean(person && person.name), ids = new Set((person && person.ids) || []);
  const inRange = o => String(o.date || '') >= o0.a && String(o.date || '') <= o0.b;
  const out = { unlinked: { n: 0, tons: 0, codes: [] }, voided: { n: 0 }, elsewhere: { n: 0, months: [] } };
  (orders || []).forEach(o => {
    if (!o || (o.mode !== 'out' && o.mode !== 'direct')) return;
    const mine = ids.has(String(o.salesOpenid || '')) || (!o.salesOpenid && clean(o.salesManager) === name);
    if (!mine) return;
    const its = (o.items || []).filter(it => !o0.spec || (o0.normSpec ? o0.normSpec(it.spec) : it.spec) === o0.spec);
    if (!its.length) return;
    if (o.voided) { if (inRange(o)) out.voided.n++; return; }
    const linked = ids.has(String(o.salesOpenid || ''));
    if (!inRange(o)) { if (linked) { const m = String(o.date || '').slice(0, 7); if (m && out.elsewhere.months.indexOf(m) < 0) { out.elsewhere.months.push(m); out.elsewhere.n++; } } return; }
    if (!o.salesOpenid && clean(o.salesManager) === name) {
      out.unlinked.n++; out.unlinked.tons += its.reduce((s, it) => s + Number(it.weight || 0), 0);
      if (out.unlinked.codes.length < 5) out.unlinked.codes.push(String(o.ticketNo || o.code || ''));
    }
  });
  return out;
}

const ZERO = /没有出库|没有成交|没有新成交|没有.{0,6}记录|0\.000 吨/;
// 把缺口说明补进工具结果。r＝原结果；返回新结果（没缺口原样返回）
function augment(r, sq, g, whenText) {
  if (!r || typeof r.text !== 'string' || !sq || !sq.staff || !g) return r;
  const zero = (r.data && (r.data.tons === 0 || r.data.cars === 0)) || ZERO.test(r.text);
  const parts = [];
  // 问434：没挂账号但单据上写此人名的单已并进合计（staffq.keep），这里不再另说「没并进」；unlinked 仍记进 data.gap 供核对
  if (zero && g.voided.n > 0) parts.push('另有 ' + g.voided.n + ' 张已作废单，不在口径内');
  if (zero && !parts.length && g.elsewhere.n > 0) parts.push('这段时间没有，但' + g.elsewhere.months.sort().join('、') + '有单');
  if (!parts.length) return r;
  const note = parts.join('；') + '。';
  const text = zero ? sq.label.replace(/：?$/, '') + (whenText ? '，' + whenText : '') + '按账号归属查到 0 吨。' + note : r.text.replace(/\s+$/, '') + '\n' + note;
  return Object.assign({}, r, { text: text, data: Object.assign({}, r.data || {}, { gap: { unlinked: g.unlinked.n, unlinkedTons: Math.round(g.unlinked.tons * 1000) / 1000, voided: g.voided.n } }) });
}

// 包一层工具函数：fn(me,args,today,env) → 结果；back 同该工具 span 的默认；deps＝{SQ, scoped, spanInfo, normSpec}
function wrap(fn, back, deps) {
  return async function (me, args, today, env) {
    const r = await fn(me, args, today, env);
    try {
      if (!r || r.refused || !args || (!args.sales && !args.party) || !env) return r;
      const os = me.role === 'keeper' ? await env.orders() : await deps.scoped(env, me);
      const sq = await deps.SQ.apply(me, args, env, os);
      if (!sq || !sq.ids || !sq.staff) return r;
      const si = deps.spanInfo(args, today, back);
      const p = (await (env.staff ? env.staff() : [])).find(x => x.name === sq.staff);
      const g = scan(os, { name: sq.staff, ids: p ? p.ids : Array.from(sq.ids) }, { a: si.a, b: si.b, spec: args.spec ? deps.normSpec(args.spec) : '', normSpec: deps.normSpec });
      return augment(r, sq, g, si.a === si.b ? si.a : si.a + ' 至 ' + si.b);
    } catch (e) { return r; }
  };
}

module.exports = { scan, augment, wrap, ZERO };
