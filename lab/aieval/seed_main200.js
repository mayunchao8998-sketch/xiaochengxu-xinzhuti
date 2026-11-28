// -*- coding: utf-8 -*-
// 问717 阶段二第3项：主卷 200 题专用种子（去敏快照，三家各自一本账；电商分公司等已撤单位一概不出现）。
//   三本账：山晋（贸易分公司，自营，无货主）／集采（货主集采分公司）／本部（货主物资贸易总部），三家各有自己的入库批次和出库单，互不相加。
//   每家一份「独有串」（客户名、车牌、单号、特征吨数），别家的人不许在回答里带出（越权／不泄露判分项用）。
//   闻喜库填数：出库单的重量（items.weight）＝闻喜库填的实发数；计划里另写一个不同的「计划吨」当干扰，口径「一切出库以闻喜库填的数为准」。
//   本文件只在 lab 层往 seed() 之后叠加（run276 的 setup 钩子「main200」调 apply），不碰 cloudfunctions，不碰闻喜库。
//   标准答案的纯函数（FIFO、采购价、出库合计）在 gen_main200.js，与本文件的数据同源（本文件导出 DATA）。
'use strict';
const CK = require('../clock_const');
const TODAY = CK.BJ_TODAY;   // 2026-09-20（周日）
const pad = n => String(n).padStart(2, '0');
const addDays = (s, n) => { const a = s.split('-').map(Number); const d = new Date(Date.UTC(a[0], a[1] - 1, a[2])); d.setUTCDate(d.getUTCDate() + n); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
const ago = n => addDays(TODAY, -n);
// 三家：key＝题里用的名字；book＝ledgerbooks 的账名；owner＝单据货主（自营为空）；unit＝人员 orgUnit
const UNITS = {
  shanjin: { name: '山晋', book: '自营', owner: '', unit: '贸易分公司', sales: 'o-sj-s', salesName: '山晋业务', keeper: 'o-k', keeperName: '库管', cust: '山晋甲客户有限公司', truckA: '晋A1001', truckB: '晋A1002', codeA: 'SJTH-202609-101', codeB: 'SJTH-202609-102', codeC: 'SJTH-202609-103' },
  jicai: { name: '集采', book: '集采', owner: '集采分公司', unit: '集采分公司', sales: 'o-jc-s', salesName: '集采业务', keeper: 'o-jc-k', keeperName: '集采库管', cust: '集采丙客户有限公司', truckA: '晋C2001', truckB: '晋C2002', codeA: 'JC-202609-201', codeB: 'JC-202609-202', codeC: 'JC-202609-203' },
  benbu: { name: '本部', book: '本部', owner: '物资贸易总部', unit: '物资贸易总部', sales: 'o-bb-s', salesName: '本部业务', keeper: 'o-bb-k', keeperName: '本部库管', cust: '本部丁客户有限公司', truckA: '晋D3001', truckB: '晋D3002', codeA: 'BB-202609-301', codeB: 'BB-202609-302', codeC: 'BB-202609-303' }
};
const SPECS = ['Φ18×9000', 'Φ20×12000', 'Φ25×9000'];
// 入库批次（先进先出）：每家每规格 2～3 批，价格、吨数各家不同（别家独有数）；days＝几天前入库
const INB = {
  shanjin: { 'Φ18×9000': [[24, 100, 3010], [12, 80, 3060]], 'Φ20×12000': [[22, 90, 3090], [11, 60, 3120]], 'Φ25×9000': [[20, 70, 3160]] },
  jicai: { 'Φ18×9000': [[25, 66, 3020], [13, 44, 3070]], 'Φ20×12000': [[23, 38, 3100]], 'Φ25×9000': [[21, 55, 3170], [9, 25, 3190]] },
  benbu: { 'Φ18×9000': [[26, 33, 3030]], 'Φ20×12000': [[24, 77, 3110], [10, 22, 3130]], 'Φ25×9000': [[19, 48, 3180]] }
};
// 出库单（闻喜库填的实发吨）：[几天前, 规格, 实发吨, 售价, 车号序]；日期覆盖 今天／昨天／本周／上周／本月／上月 各窗口
const OUTB = {
  shanjin: [[0, 'Φ18×9000', 12.5, 3300], [1, 'Φ18×9000', 8.25, 3310], [3, 'Φ18×9000', 15, 3290], [8, 'Φ18×9000', 21.5, 3280], [14, 'Φ18×9000', 9, 3270], [25, 'Φ18×9000', 30, 3250],
    [1, 'Φ20×12000', 6.5, 3400], [4, 'Φ20×12000', 11, 3390], [9, 'Φ20×12000', 14.75, 3380], [30, 'Φ20×12000', 20, 3350], [2, 'Φ25×9000', 5.5, 3500], [10, 'Φ25×9000', 7, 3490]],
  jicai: [[0, 'Φ18×9000', 6.75, 3320], [2, 'Φ18×9000', 10.5, 3310], [9, 'Φ18×9000', 12, 3300], [27, 'Φ18×9000', 15, 3290],
    [1, 'Φ20×12000', 4.25, 3420], [5, 'Φ20×12000', 8, 3410], [3, 'Φ25×9000', 9.5, 3520], [11, 'Φ25×9000', 5, 3510], [29, 'Φ25×9000', 8.75, 3500]],
  benbu: [[0, 'Φ18×9000', 3.5, 3340], [4, 'Φ18×9000', 7.25, 3330], [10, 'Φ18×9000', 5, 3320],
    [1, 'Φ20×12000', 9.5, 3440], [6, 'Φ20×12000', 12.25, 3430], [31, 'Φ20×12000', 15, 3420], [2, 'Φ25×9000', 4, 3540], [12, 'Φ25×9000', 6.5, 3530]]
};
function build() {
  const orders = [], plans = [];
  Object.keys(UNITS).forEach((k, ui) => {
    const U = UNITS[k]; const own = U.owner ? { stockOwner: U.owner } : {};
    let n = 0;
    Object.keys(INB[k]).forEach(sp => INB[k][sp].forEach(b => {
      n++; orders.push(Object.assign({ _id: 'in_' + k + n, code: 'RK-' + (ui + 1) + String(n).padStart(2, '0'), mode: 'in', voided: false, date: ago(b[0]), party: '山西建龙实业', truck: '晋M' + (ui + 1) + String(n).padStart(3, '0'), settleStatus: 'settled', verified: true, orgUnit: U.unit,
        items: [{ spec: sp, weight: b[1], pieces: Math.round(b[1] * 0.4), settled: true, costPrice: b[2], costAmount: b[1] * b[2] }], totalWeight: b[1] }, own));
    }));
    OUTB[k].forEach((o, i) => {
      const tr = i % 2 ? U.truckB : U.truckA, code = U.codeA.slice(0, -3) + String(300 + i);
      orders.push(Object.assign({ _id: 'out_' + k + i, code, mode: 'out', wxStatus: 'done', voided: false, date: ago(o[0]), party: U.cust, truck: tr, salesOpenid: U.sales, salesManager: U.salesName, orgUnit: U.unit, channel: 'external', payStatus: 'unpaid',
        saleSettleStatus: 'settled', saleInvoiceStatus: 'none', exported: true, totalWeight: o[2], totalSale: o[2] * o[3],
        items: [{ spec: o[1], weight: o[2], pieces: Math.round(o[2] * 0.4), salePrice: o[3], saleAmount: o[2] * o[3], truck: tr }] }, own));
      // 干扰：同一车的计划吨不是实发吨（闻喜库填的才算）
      if (i < 3) plans.push(Object.assign({ _id: 'pl_' + k + i, schemeCode: 'SH-' + ui + i, status: 'approved', salesOpenid: U.sales, orgUnit: U.unit, customerName: U.cust, truckNo: tr, rows: [{ spec: o[1], weight: o[2] + 2, quotePrice: o[3] }], totalWeight: o[2] + 2, planDate: ago(o[0]) }, own));
    });
  });
  return { orders, plans };
}
const DATA = { UNITS, INB, OUTB, SPECS, TODAY, ago };
function apply(S) {
  const B = build();
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'ad', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'pu', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'gu', _openid: 'o-g', name: '山晋甲客户', role: 'guest', status: 'active', phoneVerified: true, company: UNITS.shanjin.cust }
  ];
  Object.keys(UNITS).forEach(k => {
    const U = UNITS[k];
    S.users.push({ _id: 's_' + k, _openid: U.sales, name: U.salesName, role: 'sales', status: 'active', phoneVerified: true, orgUnit: U.unit });
    S.users.push(Object.assign({ _id: 'k_' + k, _openid: U.keeper, name: U.keeperName, role: 'keeper', status: 'active', phoneVerified: true }, k === 'shanjin' ? {} : { orgUnit: U.unit }));
  });
  S.orders = B.orders; S.plans = B.plans;
}
module.exports = { apply, build, DATA };
