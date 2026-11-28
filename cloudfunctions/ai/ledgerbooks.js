// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问237-2：领导（公司领导）、运维、杨晓锋按单位看三本账——自营、本部、集采三行分开出，任何地方不相加，「全公司」只出分开的三行不出合计。
//  数从 data.ordersAll 取，按货主分账：自营＝无货主的单，本部＝货主物资贸易总部，集采＝货主集采分公司（外部货主不进任何一本）。
//  同 ledgerview（问200-三本账）的单位口径；寄存两本只出吨数、不出任何钱；库存吨走 core.stockBySpec（未来单不算在库、作废不算），与 AI 库存工具同一个算法。
//  2026-10-31 问237 审核裁2：只有本来能看钱的岗位（两类领导、运维、杨晓锋；调用方传 opt.money＝true 并给 opt.prices）才在【自营行】多一列「库存货值万元」（FIFO，同看板口径）；
//   本部、集采两行一律只给吨，任何情况都不带钱、不出合计行。
//  接口（给工具层／F 接「单位」参数）：compute(单位, 今天, 订单全集) → { text, table, data }；单位取 自营｜本部｜集采｜全部（也认全称、「全公司」）
const OU = require('./orgunits.js');
const core = require('./core.js');
const BOOKS = { '自营': '', '本部': '物资贸易总部', '集采': '集采分公司' };
const ALIAS = { '集采分公司': '集采', '物资贸易总部': '本部', '贸易分公司': '自营', '全公司': '全部', '全部': '全部', '全部账': '全部', '三本账': '全部' };
function bookOf(x) {
  const s = String(x || '').trim();
  if (BOOKS[s] !== undefined) return s;
  return ALIAS[s] || '';
}
const t3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);
function ownerOk(o, book) {
  const so = String((o && o.stockOwner) || '');
  if (book === '自营') return !so;
  return so === BOOKS[book];
}
// 一本账的三个吨数：库存（到今天）、本月入库、本月出库；订单全集已去作废
function one(book, orders, today, prices, money, homeMoney) {
  const rows = (orders || []).filter(o => o && o.voided !== true && ownerOk(o, book)).map(o => { const c = Object.assign({}, o); delete c.stockOwner; return c; });
  // 问499-C4（问522 放开资金）：集采按单位配置带货值（FIFO，同自营算法；指导价表是自营的，集采不传价表）；本部照现状不动，只吨
  const withMoney = money === true && Array.isArray(prices) && (book === '自营' || book === '集采' || (book === '本部' && homeMoney === true));   // 问1025：贸易领导看本部货值（FIFO，同自营算法；调用方只给贸易领导传 homeMoney）
  const st = core.stockBySpec(rows, withMoney && book === '自营' ? prices : [], today);
  const bal = Object.keys(st).reduce((a, k) => a + Number((st[k] && st[k].bal) || 0), 0);
  const ym = String(today || '').slice(0, 7);
  let inW = 0, outW = 0;
  rows.forEach(o => {
    if (String(o.date || '').slice(0, 7) !== ym || String(o.date || '') > today) return;
    const w = (o.items || []).reduce((a, it) => a + Number(it.weight || 0), 0);
    if (o.mode === 'in') inW += w; else if (o.mode === 'out') outW += w;
  });
  const cost = withMoney ? Object.keys(st).reduce((a, k) => a + Number((st[k] && st[k].cost) || 0), 0) : 0;
  return Object.assign({ 账: book, 库存吨: t3(bal) }, withMoney ? { 库存货值万元: t3(cost / 10000) } : {}, { 本月入库吨: t3(inW), 本月出库吨: t3(outW) });
}
// books：要列的账名数组（自营／本部／集采），空或含「全部」＝三本；顺序固定为 自营、本部、集采
function compute(books, today, orders, opt) {
  let want = (Array.isArray(books) ? books : [books]).map(bookOf).filter(Boolean);
  if (!want.length || want.indexOf('全部') >= 0) want = ['自营', '本部', '集采'];
  const order = ['自营', '本部', '集采'].filter(b => want.indexOf(b) >= 0);
  const money = !!(opt && opt.money === true);
  const table = order.map(b => one(b, orders, today, opt && opt.prices, money, !!(opt && opt.homeMoney)));
  const lead = (opt && opt.lead) || '';
  const text = (lead ? lead + '\n' : '') + order.map(b => b + '：库存 ' + table.find(r => r.账 === b).库存吨 + ' 吨，' + (table.find(r => r.账 === b).库存货值万元 !== undefined ? '库存货值 ' + table.find(r => r.账 === b).库存货值万元 + ' 万元，' : '') + '本月入库 ' + table.find(r => r.账 === b).本月入库吨 + ' 吨，本月出库 ' + table.find(r => r.账 === b).本月出库吨 + ' 吨').join('；') + '。';
  return { text, table, data: { ledgers: table.map(r => Object.assign({ book: r.账, stockTons: Number(r.库存吨), inTons: Number(r.本月入库吨), outTons: Number(r.本月出库吨) }, r.库存货值万元 !== undefined ? { stockWan: Number(r.库存货值万元) } : {})), sumed: false } };
}
module.exports = { compute, bookOf, BOOKS, one, isConsign: OU.isConsignUnit };
