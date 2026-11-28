// 问597：集采、本部按客户分预付／赊销两本账——列表和详情共用的整形（万元 3 位，负号 U+2212）
const AP = require('../../utils/arpay.js');
const SHORT = require('../../utils/bookunits.js').SHORT;
function w3(fen) { const s = AP.wan(fen); return s.charAt(0) === '-' ? '−' + s.slice(1) : s; }
function y2(fen) { const s = AP.yuan(fen); return s.charAt(0) === '-' ? '−' + s.slice(1) : s; }
function books(r) {
  const p = (r && r.prepay) || {}, c = (r && r.credit) || {};
  const pre = { t: '预付', k1: '已打款', v1: w3(p.paidFen), k2: '已占用', v2: w3(p.occFen), v3: w3(p.availFen), f: p.flag || '' };
  if (r && r.noCredit) return [pre];   // 问1231-05：自营先款后货、无赊销额度，不画赊销块
  return [
    pre,
    { t: '赊销', k1: '额度', v1: w3(c.limitFen), k2: '已占用＋应收', v2: w3(c.occFen), v3: w3(c.availFen), f: c.flag || '' }
  ];
}
function row(r) {
  const fl = r.flag || (r.noCredit && r.prepay && r.prepay.flag) || '';   // 自营只有预付一本账，标记取预付的
  return { key: r.customerKey, name: r.customerName, noCredit: !!r.noCredit, flag: fl, tag: fl === 'over' ? '超额' : (fl === 'near' ? '接近' : ''), books: books(r) };
}
module.exports = { SHORT: SHORT, w3: w3, y2: y2, books: books, row: row };
