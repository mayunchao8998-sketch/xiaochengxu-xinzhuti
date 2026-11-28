// -*- coding: utf-8 -*-
'use strict';
// 问1300-07（AI 侧）：别家账的单号、计划号，不管怎么问都由程序硬拦——不进模型、不查取数，回固定句；不靠守则措辞（问197：越权程序硬拦）。
//  「当前账」＝服务端判：集采、本部的人固定本单位（data.ledgerUnit）；运维、公司领导、名单内的人、贸易两账的人按前端当前账 e.book，且必须在本人账本范围内（bookgate.booksOf），否则当自营；
//  单据所属账＝单据自己的 stockOwner（空＝自营）。凭单号认单据：问句里、工具参数里出现的单号，命中的单据不在当前账就拦。
const BG = require('./bookgate.js'), OU = require('./orgunits.js');
const TOKEN = /[A-Za-z0-9][A-Za-z0-9_-]{4,}/g;
const bookOfDoc = d => String((d && d.stockOwner) || '');
const nameOf = b => (b ? b + '账' : '自营账');
function curBook(me, e, ledgerUnit) {
  const lu = typeof ledgerUnit === 'function' ? ledgerUnit(me) : '';
  if (lu) return String(lu);
  const b = e && typeof e.book === 'string' ? e.book : '';
  return b && OU.isConsignUnit(b) && BG.booksOf(me).indexOf(b) >= 0 ? b : '';
}
// 问1305-30：前端带来的账不在本人账本范围内（或根本不是账本单位）＝程序硬拦，不悄悄回自营（与 api 侧「越界拒」一致）。
//  集采、本部的人账由服务端固定（ledgerUnit），不看前端传值；空、'self'、'自营' 视为自营，放行。返回 null（放行）或固定句。
function bookReject(me, e, ledgerUnit) {
  if (typeof ledgerUnit === 'function' && ledgerUnit(me)) return null;
  const b = e && e.book != null ? e.book : '';
  if (b === '' || b === 'self' || b === '自营') return null;
  if (typeof b === 'string' && OU.isConsignUnit(b) && BG.booksOf(me).indexOf(b) >= 0) return null;
  return '你选的账不在你的账本范围内，这次没有回答；请切回你有权看的账再问。';
}
// 从文本里挑出像单号的词（≥5 位、含数字）
function tokensOf(texts) {
  const out = [];
  [].concat(texts).forEach(t => { (String(t == null ? '' : t).match(TOKEN) || []).forEach(w => { if (/\d/.test(w) && !/^\d{4}-\d{2}(-\d{2})?$/.test(w) && out.indexOf(w.toUpperCase()) < 0) out.push(w.toUpperCase()); }); });
  return out;
}
// 参数里所有字符串值（含数组、一层对象）
function argTexts(args) {
  const out = [];
  const walk = (v, d) => { if (typeof v === 'string') out.push(v); else if (Array.isArray(v) && d < 3) v.forEach(x => walk(x, d + 1)); else if (v && typeof v === 'object' && d < 3) Object.keys(v).forEach(k => walk(v[k], d + 1)); };
  walk(args, 0);
  return out;
}
// 单据索引：单号（code／schemeCode／_id，大写）→ 所属账；只给命中的词查
function indexOf(tokens, orders, plans) {
  const want = {}; tokens.forEach(t => { want[t] = 1; });
  const hit = {};
  [].concat(orders || [], plans || []).forEach(d => {
    if (!d) return;
    [d.code, d.schemeCode, d._id].forEach(k => { const u = String(k || '').toUpperCase(); if (u && want[u] && hit[u] === undefined) hit[u] = bookOfDoc(d); });
  });
  return hit;
}
// 返回 null（放行）或 { code, book, cur, text }。orders／plans 由调用方传（全账原表），没词可查时不会被调用。
function check(me, cur, texts, orders, plans) {
  const toks = tokensOf(texts);
  if (!toks.length) return null;
  const hit = indexOf(toks, orders, plans);
  for (const t of toks) {
    if (hit[t] === undefined || hit[t] === cur) continue;
    const may = BG.booksOf(me).indexOf(hit[t] || 'self') >= 0 || (!hit[t] && BG.booksOf(me).indexOf('self') >= 0);
    return { code: t, book: hit[t], cur: cur, text: may ? ('这张单属于' + nameOf(hit[t]) + '，现在看的是' + nameOf(cur) + '，请先在页面上切到那本账再问。') : BG.FIXED };
  }
  return null;
}
// 要不要查：问句／参数里没有像单号的词就不读库
const wants = texts => tokensOf(texts).length > 0;
// 入口：问句／工具参数里有像单号的词才读库（订单原表本请求已读过的复用）；读不到就拒（宁拒勿放）。cur 由入口在 env._curBook 记下，工具层复用。
async function gate(me, texts, env, data, e) {
  if (!wants(texts)) return null;
  const cur = env && env._curBook !== undefined ? env._curBook : curBook(me, e, data.ledgerUnit);
  let o, p;
  try { o = await (env && typeof env.ordersRaw === 'function' ? env.ordersRaw() : data.all('orders', {})); p = env ? (env._planRaw || (env._planRaw = data.all('plans', {}))) : data.all('plans', {}); p = await p; } catch (err) { return { code: '', book: '', cur: cur, text: '现在核不了这张单属于哪本账，请稍后再问。' }; }
  return check(me, cur, texts, o, p);
}
module.exports = { gate, check, curBook, bookReject, tokensOf, argTexts, wants, bookOfDoc };
