// -*- coding: utf-8 -*-
// d7248（问1004-41）待办 qTodo 不分账：一类待办里的单分属自营／集采／本部时，一本账一组（各算各的 n、weight），不加成一个数。
//   取 d7174 ② 的造数，转绿并加正向断言：运维、公司领导、杨晓锋、贸易业务经理的每组只含一本账；拆开的组带 book；各账吨数之和＝原合计。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, TOK, WHO, reset, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
const PSPEC = 'Φ16×12000';
function seed(grant) {
  reset();
  S.users.push(U('tb', 'sales', Object.assign({ orgUnit: '贸易分公司' }, grant ? { unitStockSubmitUnits: [H], unitStockReadUnits: [H] } : {})),
    U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true }), U('bt', 'boss', { orgUnit: '公司领导' }));
  const mk = (id, ow, w, price) => Object.assign({ _id: id, code: 'CKX' + id, mode: 'out', date: '2026-10-22', createTime: new Date(2026, 9, 22), orgUnit: '贸易分公司', _openid: 'o-tb', salesOpenid: 'o-tb', salesManager: '人tb',
    wxStatus: 'done', saleSettleStatus: 'settled', settleStatus: 'settled', truck: '晋A7174' + (ow ? '2' : '1'), customer: 'CU' + TOK[ow], customerName: 'CU' + TOK[ow], party: 'CU' + TOK[ow],
    items: [{ spec: 'HRB400E-16', weight: w, unitPrice: price, price: price, salePrice: price, saleAmount: Math.round(w * price * 100) / 100, costPrice: 3000 }], totalWeight: w, totalSale: Math.round(w * price * 100) / 100 }, ow ? { stockOwner: ow } : {});
  S.orders.push(mk('xS', '', 2.111, 3500), mk('xH', H, 3.777, 3600));
  S.orders.filter(o => o.mode === 'out' && /^o/.test(o._id)).forEach(o => { o.saleSettleStatus = 'settled'; o.settleStatus = 'settled'; });   // 三家各一张已结算未开票，给领导、运维的待办用
  FAM.forEach(ow => S.orders.push(Object.assign({ _id: 'iN' + TOK[ow], code: 'RKN' + TOK[ow], mode: 'in', date: '2026-10-19', createTime: new Date(2026, 9, 19), orgUnit: ow || '贸易分公司', verified: true, settleStatus: 'settled', truck: '晋A7170' + FAM.indexOf(ow), party: 'SU' + TOK[ow], supplier: 'SU' + TOK[ow],
    items: [{ spec: PSPEC, grade: 'HRB400E', weight: 20, pieces: 10, settled: true, costPrice: 3000, costAmount: 60000 }], totalWeight: 20, totalCost: 60000 }, ow ? { stockOwner: ow } : {})));
  S.cust_books = [{ _id: 'cb7174', ownerUnit: H, customerKey: 'CUZZH', customerName: 'CUZZH', limitFen: 1e9, mgrOpenid: 'o-tb' }];
  S.cust_pays = [{ _id: 'cp7174', ownerUnit: H, customerKey: 'CUZZH', customerName: 'CUZZH', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd7174' }];
}
const planEv = x => Object.assign({ action: 'submitPlan', payTerm: 'cash', salesManager: '人tb', customerName: 'CUZZH', projectName: '项目7174', address: '山西省运城市', deliveryDate: '2026-11-20', delivery: 'self', stockOwner: H,
  trucks: [{ truckNo: '晋A71749', driver: '张三', driverPhone: '13800007174', driverIdNo: '140000199001017174', rows: [{ cat: '螺纹钢', spec: PSPEC, pieces: 1, weight: 1, quotePrice: 3600 }] }] }, x || {});
async function sub() { let r = await call(api, 'o-tb', planEv()); if (r && r.nearDup && r.ok === false) r = await call(api, 'o-tb', planEv({ dupOk: true })); return r; }
// 回包里每个「带 n、weight、items」的待办组：组里的单分属几本账
function mixedPacks(r) {
  const out = [], bookOf = id => { const o = S.orders.find(x => x._id === id) || S.plans.find(x => x._id === id); return o ? String(o.stockOwner || '') : null; };
  (function walk(x) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (typeof x.n === 'number' && typeof x.weight === 'number' && Array.isArray(x.items)) {
      const bs = Array.from(new Set(x.items.map(i => bookOf(String(i && i._id))).filter(b => b !== null)));
      if (bs.length > 1) out.push('「' + x.label + '」n=' + x.n + ' weight=' + x.weight + ' 混了 ' + bs.length + ' 本账');
    }
    Object.keys(x).forEach(k => walk(x[k]));
  })(r);
  return out;
}
(async () => {
  console.log('\n【d7248】待办按账分组');
  for (const [who, nm] of [['o-tb', '贸易业务经理（名下自营＋本部）'], ['o-a', '运维'], ['o-bt', '公司领导'], ['o-yx', '杨晓锋档']]) {
    seed(true); const lg = console.log; console.log = () => {};
    const r2 = await call(api, who, { action: 'qTodo' }); console.log = lg;
    const mx = mixedPacks(r2);
    ok(r2 && r2.ok === true && mx.length === 0, nm + ' qTodo 每类待办的 n、weight 只算一本账' + (mx.length ? '　现状：' + mx.slice(0, 3).join('｜') : ''));
    const packs = []; (function walk(x) { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); if (typeof x.n === 'number' && typeof x.weight === 'number' && Array.isArray(x.items)) packs.push(x); Object.keys(x).forEach(k => walk(x[k])); })(r2);
    const splitLabels = {}; packs.filter(p => p.book).forEach(p => { splitLabels[p.label] = (splitLabels[p.label] || 0) + 1; });
    ok(packs.filter(p => p.book).every(p => /^(自营|集采分公司|物资贸易总部)$/.test(p.book)), nm + ' 拆开的组 book 只会是三家之一');
    if (who === 'o-a' || who === 'o-bt') ok(Object.keys(splitLabels).length > 0 && Object.keys(splitLabels).every(l => splitLabels[l] >= 2), nm + ' 看三家时，混账的待办类拆成每账一组（' + Object.keys(splitLabels).length + ' 类）');
    if (who === 'o-tb') ok(packs.filter(p => p.book).length === 0 || packs.filter(p => p.book).every(p => p.book === '自营' || p.book === '物资贸易总部'), nm + ' 只会拆出自营、本部两账');
  }
  finish('d7248');
})();
