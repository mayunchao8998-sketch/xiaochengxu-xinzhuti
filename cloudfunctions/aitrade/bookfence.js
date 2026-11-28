// -*- coding: utf-8 -*-
'use strict';
// 问1300-07（AI 侧）：任务详情（含通知、站内信点进来）只给「任务里挂的单据所属那本账」本人有权的人看；账不对一律按「没有这条任务」拒，不透露单据在哪家。
//  账归属＝单据自己的 stockOwner（空＝自营）。本人能看哪些账：运维、公司领导单位领导、bookAll 名单＝三本；集采、本部全体＝只本单位；贸易分公司＝自营＋本部；其余自营。
//  前端若带了当前账（ev.book），任务单据的账必须就是它——「现在看的是哪家」之外的单据，不管有没有权，都不在这一页出。
const OU = require('./runtime/orgunits.js');
const bookKey = b => (b && OU.isConsignUnit(b) ? String(b) : '');
function mayBook(actor, b) {
  const u = String((actor && actor.orgUnit) || ''), k = bookKey(b);
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  if (actor.role === 'boss' && (u === OU.TOP_UNIT || actor.bookAll === true)) return true;
  if (OU.isConsignUnit(u)) return k === u;
  if (u === '' && actor.role === 'keeper') return true;   // 没填单位的老库管三本账都能碰（同 AI 侧）
  if (u === '贸易分公司' || /海南山晋|山晋国际贸易（海南）/.test(u)) return k === '' || k === OU.CONSIGN_UNITS[1];
  return k === '';
}
// 任务挂的单据（order／plan）所在账；读不到的单据不当作别家（旧单被删不该锁死任务），但读库出错时由调用方当读失败
async function refBooks(task, biz) {
  const out = [];
  for (const r of (Array.isArray(task && task.linkedBusinessRefs) ? task.linkedBusinessRefs : [])) {
    if (!r || typeof r.id !== 'string' || (r.kind !== 'order' && r.kind !== 'plan')) continue;
    const d = await biz.findOne(r.kind === 'plan' ? 'plans' : 'orders', { _id: r.id });
    if (d) out.push(bookKey(d.stockOwner));
  }
  return out;
}
// 返回 true＝要拒
async function denied(actor, task, ev, biz) {
  const bs = await refBooks(task, biz);
  const cur = ev && typeof ev.book === 'string' && ev.book !== 'self' && ev.book !== '自营' ? bookKey(ev.book) : null;
  return bs.some(b => !mayBook(actor, b) || (cur !== null && b !== cur) || (cur === null && ev && ev.book !== undefined && b !== ''));
}
module.exports = { denied, mayBook, refBooks, bookKey };
