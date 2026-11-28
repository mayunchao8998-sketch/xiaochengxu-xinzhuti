// -*- coding: utf-8 -*-
// 问217-3：口径局限不再单独成行下发（lim 灰字）；只有「不含的东西这个人范围里真有」时，才在回答正文末尾补一句
//   库存类：本人可见的寄存货入库／出库单、未来日期的入库单；按单据算的：寄存货单、已作废单。只读，数来自 orders 集合。
const asst = require('./assistant.js');
const data = require('./data.js');

// 问354：「有需要」才出——被排除的东西会改变这一次回答的数，才补那一项。
//   scope＝本次工具实际用的过滤条件（工具参数原样传入：spec／party／sales／from／to／start／end／date）；不传＝不收窄（全量，同改前）。
//   规格、客户、时间段（只认调用方明给的区间；出库不给日期＝今天）收窄后，该范围里没有寄存货、作废单、未来单就一句不出。
//   用户问到寄存货、作废、未来单本身或「含不含」（scope.ask）：不收窄，照常答。
// 问1179：自营账（山晋国贸）问答只算这本账，另有集采、本部的单就补这一句；措辞说清算的是哪一本，不用「寄存货」字样
const BOOK_NOTE = '只算山晋国贸这本账';
const ASK_RE = /寄存|作废|未来单|含不含|包不包括|包不包含|算不算|不含|计不计/;
function norm(a) {
  a = a || {};
  const from = String(a.from || a.start || a.date || '').slice(0, 10), to = String(a.to || a.end || a.date || from || '').slice(0, 10);
  return { spec: String(a.spec || ''), party: String(a.party || ''), sales: String(a.sales || ''), from, to };
}
function inScope(o, sc, intent, todayStr, isStock) {
  if (sc.spec) {
    const its = Array.isArray(o.items) ? o.items : [];
    if (!its.some(i => i && String(i.spec || '') === sc.spec)) return false;
  }
  if (sc.party && String(o.party || o.customer || '').indexOf(sc.party) < 0) return false;
  if (sc.sales && String(o.salesName || o.sales || '').indexOf(sc.sales) < 0) return false;
  if (!isStock) {   // 库存类按「现在」算，时间段不收窄；按单据算的，只认明给的区间
    let f = sc.from, t = sc.to;
    if (!f && !t && intent === 'outbound') { f = todayStr; t = todayStr; }
    const d = String(o.date || '').slice(0, 10);
    if (f && d < f) return false;
    if (t && d > t) return false;
  }
  return true;
}

async function noteFor(intent, me, todayStr, scope, rawRows) {   // rawRows：调用方已读好的订单原表（问355，同一请求不重读）
  const base = asst.limitFor(intent, me && me.role);
  if (!base) return '';
  let rows = [];
  // 2026-10-31 问237 审核裁5：寄存账（集采、本部，含领导点名问某一本）的回答不带「不含寄存货」——那一本账本身就是寄存货，这句话在这里是错的；
  //  只算本单位的单（自营的未来单、作废单不让两单位的人从这句话里得知有没有）。自营账照旧
  const lu = data.ledgerUnit(me);
  try { rows = (Array.isArray(rawRows) ? rawRows : await data.all('orders', {})).filter(o => o && (lu ? String(o.stockOwner || '') === lu : (!data.inUnit || data.inUnit(me, o)))); } catch (e) { return ''; }
  if (scope && !scope.ask) { const sc = norm(scope), isStock = /未来单/.test(base); rows = rows.filter(o => inScope(o, sc, intent, todayStr, isStock)); }
  const hasOwner = !lu && rows.some(o => o.voided !== true && o.stockOwner);
  if (/未来单/.test(base)) {
    const hasFuture = rows.some(o => o.voided !== true && (lu ? true : !o.stockOwner) && o.mode === 'in' && String(o.date || '').slice(0, 10) > todayStr);
    const p = [hasOwner ? BOOK_NOTE : '', hasFuture ? '不含未来单' : ''].filter(Boolean);
    return p.join('，');
  }
  const hasVoid = rows.some(o => o.voided === true);
  return [hasOwner ? BOOK_NOTE : '', hasVoid ? '不含已作废单' : ''].filter(Boolean).join('，');
}
module.exports = { noteFor, ASK_RE };
