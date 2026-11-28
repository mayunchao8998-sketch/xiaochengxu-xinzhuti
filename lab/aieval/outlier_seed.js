// -*- coding: utf-8 -*-
// 问260-4 纸面题的造数：今天出库 todayW 吨、前 30 天每天 baseW 吨（单日偏离近 30 天日均，程序应改查近 7 天）。与 d4897 同口径。
'use strict';
const core = require('../../cloudfunctions/ai/core.js');
const ordOut = (id, date, w) => ({ _id: id, code: 'SJTH-P2604-' + id, mode: 'out', voided: false, date, party: '甲家客户有限公司', truck: '晋A2604' + id, salesOpenid: 'o-sA', salesManager: '业务甲', orgUnit: '电商分公司', channel: 'external',
  payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', exported: true, totalWeight: w, totalSale: w * 3400, items: [{ spec: 'Φ25×9000', weight: w, pieces: Math.round(w * 0.3), salePrice: 3400, saleAmount: w * 3400, truck: '晋A2604' + id }] });
function outlierSeed(S, todayW, baseW) {
  const T = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  S.orders = (S.orders || []).filter(o => o.mode !== 'out' && o.mode !== 'direct');
  S.orders.push(ordOut('t0', T, todayW));
  for (let i = 1; i <= 30; i++) S.orders.push(ordOut('b' + i, core.ymdAdd(T, -i), baseW));
}
module.exports = { outlierSeed };
