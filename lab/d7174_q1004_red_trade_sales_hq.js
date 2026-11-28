// -*- coding: utf-8 -*-
// d7174 · 现红＝坐实缺陷「贸易业务经理做本部业务不通」「待办合计不分账」（问1004 统筹补判据，用户 11-12 原话「贸易分公司的业务员可以做物贸本部的业务，只是你这里要分清楚这几本账」）
//   ① 贸易分公司业务经理提本部货源计划应成功、计划 stockOwner＝物资贸易总部。
//      现状：已点名授权（unitStockSubmitUnits 含本部）也被「这个客户不在你名下，不能提计划」拒——名下客户闸 custbook.js salesMayFor 走 scope(me,{})，业务经理的账本锁在本人编制单位（贸易＝空），永远不等于本部；
//            没点名授权的在更前面的货源授权闸（api/index.js submitPlan 的 UNIT_RUNTIME.granted）就被拒。
//   ② qTodo 每一类待办的 n、weight 应只算一本账。现状：pack()（api/index.js 约 16901 行）把这一类所有单的吨数直接相加，
//      同一业务经理名下自营 2.111 吨＋本部 3.777 吨合成 5.888 吨；运维、公司领导、杨晓锋档把三家合成一个数。
//   反证：D7174_MUT=1 把名下客户闸对本人编制的限制放开（scope 的单位改用提单的货源），①的已授权一条应转绿——证明①断言盯的就是这道闸
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7174_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/custbook.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) { const a = "    return !sc.err && sc.unit === s_(unit) && !!sc.mine && sc.mine.has(ck);";
  if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "    if (s_(unit) === '物资贸易总部' && s_(me.orgUnit) === '贸易分公司') return true;\n" + a)); }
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
  console.log('\n【d7174】现红＝坐实缺陷：贸易业务经理做本部业务不通、待办合计不分账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  let r;
  seed(true); r = await sub();
  { const p = S.plans.filter(p => p._openid === 'o-tb' || p.salesOpenid === 'o-tb'); ok(r && r.ok === true && p.length === 1 && p[0].stockOwner === H, '① 贸易业务经理（已点名授权本部）提本部货源计划成功、stockOwner＝物资贸易总部　现状：' + JSON.stringify(r).slice(0, 90)); }
  seed(false); r = await sub();
  { const p = S.plans.filter(p => p._openid === 'o-tb' || p.salesOpenid === 'o-tb'); ok(r && r.ok === true && p.length === 1 && p[0].stockOwner === H, '① 贸易业务经理（没单独授权，照用户原话贸易的人就能做本部业务）提本部货源计划成功、stockOwner＝物资贸易总部　现状：' + JSON.stringify(r).slice(0, 90)); }
  // 问1004-46 守卫：放开只到「本人名下客户＋本部」；别人名下的客户、集采货源照旧拒
  seed(true); S.cust_books[0].mgrOpenid = 'o-other'; r = await sub();
  ok(r && r.ok === false && /不在你名下/.test(String(r.msg || '')) && S.plans.filter(p => p.salesOpenid === 'o-tb').length === 0, '① 守卫：客户不在本人名下仍拒（不因放开本部而放行）　' + JSON.stringify(r).slice(0, 80));
  seed(true); r = await call(api, 'o-tb', planEv({ stockOwner: '集采分公司' }));
  ok(r && r.ok === false && S.plans.filter(p => p.salesOpenid === 'o-tb').length === 0, '① 守卫：贸易业务经理提集采货源计划仍拒　' + JSON.stringify(r).slice(0, 80));
  for (const [who, nm] of [['o-tb', '贸易业务经理（名下自营＋本部）'], ['o-a', '运维'], ['o-bt', '公司领导'], ['o-yx', '杨晓锋档']]) {
    seed(true); const lg = console.log; console.log = () => {};
    const r2 = await call(api, who, { action: 'qTodo' }); console.log = lg;
    const mx = mixedPacks(r2);
    ok(r2 && r2.ok === true && mx.length === 0, '② ' + nm + ' qTodo 每类待办的 n、weight 只算一本账' + (mx.length ? '　现状：' + mx.slice(0, 3).join('｜') : '　' + JSON.stringify(r2).slice(0, 60)));
  }
  finish('d7174');
})();
