// -*- coding: utf-8 -*-
// d7260 · 问1004-48：qLastIn 最近入库日按账本分开（原 d7177 ② 段，Fable 查出）
//   集采、本部、自营物采各取自己账的最近入库日，别家账入库不变；运维、公司领导仍看全库。
//   撤修反证：D7260_MUT=1 去掉物采的账本条件 → 必须转红
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7260_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) { const a = "const bq = me.role === 'purchase' ? ledOwnerQ(me) : null;"; if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "const bq = null;")); }
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, reset, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
const PSPEC = 'Φ16×12000';
const OWNER = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const COST = { '': 3000, [J]: 3100, [H]: 3200 }, INW = { '': 20.011, [J]: 20.103, [H]: 20.307 }, OUTW = { '': 5.013, [J]: 5.127, [H]: 5.409 };
const r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;
function mkIn(id, ow, w, cost, date) {
  return Object.assign({ _id: id, code: 'RK' + id, mode: 'in', date: date, createTime: new Date(date + 'T08:00:00+08:00'), orgUnit: ow || '贸易分公司', verified: true, settleStatus: 'settled', truck: '晋A7176' + FAM.indexOf(ow),
    party: 'SU' + TOK[ow], supplier: 'SU' + TOK[ow], items: [{ spec: PSPEC, grade: 'HRB400E', weight: w, pieces: 10, settled: true, costPrice: cost, costAmount: r2(w * cost) }], totalWeight: w, totalCost: r2(w * cost) }, ow ? { stockOwner: ow } : {});
}
function mkOut(id, ow, w, price, date) {
  return Object.assign({ _id: id, code: 'CK' + id, mode: 'out', date: date, createTime: new Date(date + 'T09:00:00+08:00'), orgUnit: ow || '贸易分公司', _openid: OWNER[ow], salesOpenid: OWNER[ow], salesManager: '人' + OWNER[ow].slice(2),
    wxStatus: 'done', wbConfirmed: true, saleSettleStatus: 'settled', settleStatus: 'settled', truck: '晋A7177' + FAM.indexOf(ow), customer: 'CU' + TOK[ow], customerName: 'CU' + TOK[ow], party: 'CU' + TOK[ow],
    items: [{ spec: PSPEC, weight: w, pieces: 2, unitPrice: price, price: price, salePrice: price, saleAmount: r2(w * price), costPrice: COST[ow] }], totalWeight: w, totalSale: r2(w * price) }, ow ? { stockOwner: ow } : {});
}
function seed(addTo) {
  reset(); S.orders = []; S.plans = [];
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true }), U('bt', 'boss', { orgUnit: '公司领导' }));
  FAM.forEach(ow => { S.orders.push(mkIn('iB' + TOK[ow], ow, INW[ow], COST[ow], '2026-10-19'), mkOut('oB' + TOK[ow], ow, OUTW[ow], 3500, '2026-10-21')); });
  if (addTo !== undefined) S.orders.push(mkIn('iX' + TOK[addTo], addTo, 7.777, 4444, '2026-10-23'));
}
const quiet = async f => { const lg = console.log; console.log = () => {}; try { return await f(); } finally { console.log = lg; } };
const q = (who, ev) => quiet(() => call(api, who, ev));
// 跨账相加的数：入库吨、出库吨、结存吨，两两或三家之和
const SUMS = {};
[[0, 1], [0, 2], [1, 2], [0, 1, 2]].forEach(ix => {
  const nm = ix.map(i => NAME[FAM[i]]).join('＋');
  SUMS[r3(ix.reduce((s, i) => s + INW[FAM[i]], 0))] = nm + ' 入库吨';
  SUMS[r3(ix.reduce((s, i) => s + OUTW[FAM[i]], 0))] = nm + ' 出库吨';
  SUMS[r3(ix.reduce((s, i) => s + INW[FAM[i]] - OUTW[FAM[i]], 0))] = nm + ' 结存吨';
});
function sumsIn(r) {
  const out = [];
  (function walk(x, p) {
    if (x === null || x === undefined) return;
    if (typeof x === 'number' || (typeof x === 'string' && /^-?\d+\.\d+$/.test(x))) { const k = r3(Number(x)); if (SUMS[k]) out.push(p + '=' + x + '（' + SUMS[k] + '）'); return; }
    if (typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach((y, i) => walk(y, p + '[' + i + ']'));
    Object.keys(x).forEach(k => walk(x[k], p + '.' + k));
  })(r, '');
  return out;
}
(async () => {
  console.log('\n【d7260】问1004-48 qLastIn 最近入库日分账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  for (const [who, own] of [['o-pj', J], ['o-ph', H], ['o-pb', '']]) {
    const X = own === '' ? J : '';
    seed(); const a = await q(who, { action: 'qLastIn' }); seed(X); const b = await q(who, { action: 'qLastIn' });
    ok(a && a.ok === true && JSON.stringify(a) === JSON.stringify(b), '② ' + NAME[own] + '物采 qLastIn 不随' + NAME[X] + '账入库变　现状：' + JSON.stringify(a && a.data) + ' → ' + JSON.stringify(b && b.data));
  }
  { seed(); const t = await q('o-a', { action: 'qLastIn' }); seed(J); const t2 = await q('o-a', { action: 'qLastIn' });
    ok(t && t.ok === true && t2 && t2.ok === true && t2.data.date >= t.data.date, '运维仍看全库最近入库日（不分账）　' + JSON.stringify(t && t.data) + ' → ' + JSON.stringify(t2 && t2.data)); }
  finish('d7260');
})();
