// -*- coding: utf-8 -*-
'use strict';
// 2026-10-30 问200-三本账：杨晓锋、公司领导、运维在 AI 里，自营、本部（物资贸易总部）、集采三本账分开答，任何地方不相加。
//  ①问句只点名一家寄存单位（集采或本部）→ 这一问按该单位的寄存账答：身份上挂 _lv，data.ledgerUnit 认它，
//    两单位那一套（本单位账、去钱只集采、越界闸、吨数周报、出口扫金额）原样生效；岗位、额度档、历史验签都按本人不变。
//  ②同时点名两本以上，或点名后要合计、相加 → 程序直接挡，不进模型。
//  ③不点名 → 照旧自营（自营的单、计划都不含两单位寄存货）。
//  追问沿用：本问没点名任何账、上一句用户问话只点名了一家寄存单位 → 沿用那一家（只收窄到他本来就能看的一本账，不会相加）。
//  资格由调用方判（运维、公司领导、名单内的人；本人就在两单位的不算——他们只看本单位）。
const OU = require('./orgunits.js');
const NAMES = {
  '集采分公司': /集采/,
  '物资贸易总部': /物资贸易总部|物贸总部|本部|总部/,
  '自营': /自营|贸易分公司|公司自己的货|我们自己的货/
};
const SUM_RE = /合计|加起来|加在一起|合起来|合在一起|一共|总共|共计|汇总|总和|相加|加总|总量|总数|一起算|放一起|混在一起/;
const MULTI_RE = /三本账|三家|两家|两单位|两个单位|三个单位|各单位|所有单位|全部单位|每个单位|各家/;
const MIX_TEXT = '自营、本部、集采三本账分开列，不相加。';
function named(q) {
  const t = String(q || '');
  return Object.keys(NAMES).filter(k => NAMES[k].test(t));
}
// 返回 null（照旧）｜{ fence: 文字, books: [账名…] }｜{ unit: 集采分公司／物资贸易总部, carried?: true }
//  问237-2：fence 不再是「直接挡」——点两本以上、说「全公司」、要合计的，程序按 books 列出分开的行（只吨数，不相加）；调用方 ledgerbooks.js 出
const ALL = ['自营', '本部', '集采'];
const BOOK_OF = { '集采分公司': '集采', '物资贸易总部': '本部', '自营': '自营' };
const NOT_LEDGER = /客户|欠款|回款|开票|应收|未结算|已结算/;   // 这些主题和账本无关，「全公司」在这里是范围词，不拦成三行
// 问741 R1：「账」字类词本身就是账本问法；「全公司」类范围词只有同时带库存收发类词（库存、在库、入库、出库、吨、收发存）才是三行库存表，问毛利、金额等走原流程
const OVERALL_RE = /三本账|三本帐|三个账|全部账|所有账|各本账|每本账|^(?=[\s\S]*(?:库存|在库|入库|出库|吨|收发存))[\s\S]*(?:全公司|公司整体|整个公司|公司全部)/;
function decide(q, prevUserQ) {
  const t = String(q || '');
  const ns = named(t);
  const bk = ns.map(n => BOOK_OF[n]).filter(Boolean);
  if (ns.length >= 2) return { fence: MIX_TEXT, books: bk };
  if (MULTI_RE.test(t) && (SUM_RE.test(t) || ns.length || /寄存/.test(t))) return { fence: MIX_TEXT, books: ns.length ? bk : ALL };
  if (ns.length === 1 && OU.isConsignUnit(ns[0])) {
    if (SUM_RE.test(t) && /自营|全公司|公司整体|整个公司|别的单位|其他单位|其它单位/.test(t)) return { fence: MIX_TEXT, books: ALL };
    return { unit: ns[0] };
  }
  // 问237-2：「全公司」只出分开的三行，不出合计；回归修：问客户、欠款、回款这类与账本无关的主题，不是账本问法，照旧走原流程（d159 反证）
  // 问741 R1：光说「那全公司呢」的追问，库存类话题随上一句用户问话走（上一句没提库存、收发就不算）
  if (ns.length === 0 && /^[那还再]?(?:全公司|公司整体|整个公司|公司全部)[呢吗呀？?]*$/.test(t.trim()) && /库存|在库|入库|出库|吨|收发存/.test(String(prevUserQ || ''))) return { fence: MIX_TEXT, books: ALL };
  if (OVERALL_RE.test(t) && ns.length === 0 && !NOT_LEDGER.test(t)) return { fence: MIX_TEXT, books: ALL };
  if (ns.length === 1) return null;
  const pv = named(prevUserQ);
  if (pv.length === 1 && OU.isConsignUnit(pv[0]) && !/全公司|公司整体|整个公司/.test(t)) return { unit: pv[0], carried: true };
  return null;
}
// 上一句用户问话（前端带的历史，只取最后一条 user）
function prevUser(history) {
  const h = Array.isArray(history) ? history : [];
  for (let i = h.length - 1; i >= 0; i--) { const m = h[i]; if (m && m.role === 'user' && typeof m.content === 'string') return m.content.slice(0, 1000); }
  return '';
}
const SHORT = { '集采分公司': '集采', '物资贸易总部': '本部' };
module.exports = { ALL, BOOK_OF, decide, prevUser, named, MIX_TEXT, SHORT, SUM_RE, MULTI_RE };
