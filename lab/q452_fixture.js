'use strict';
// -*- coding: utf-8 -*-
// 问452 三家隔离演练共用造数（不单独跑；d5621～d5624 引用）
//   三家：自营（山晋，stockOwner 为空）、集采分公司、物资贸易总部（本部）；每家各一张入库、出库、计划，规格、车牌、单号各带本家记号，
//   回包里出现别家记号即算漏。改写自隔离审查员 probe4.js／probe5.js 的造数。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
const { S, as } = L;
const H = '物资贸易总部', J = '集采分公司';
const FAM = ['', J, H];
const NAME = { '': '自营', [J]: '集采', [H]: '本部' };
const SPEC = { '': 'HRB400E-12', [J]: 'HRB400E-25', [H]: 'HRB400E-28' };
const TOK = { '': 'ZZS', [J]: 'ZZJ', [H]: 'ZZH' };
const TRUCK = { '': '晋A12341', [J]: '晋A12342', [H]: '晋A12343' };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
// 人员：每家 业务经理 s、物采 p、库管 k、领导 b；后缀 b＝自营（贸易分公司）、j＝集采、h＝本部
const WHO = {};
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'),
    U('sb', 'sales', { orgUnit: '贸易分公司' }), U('pb', 'purchase', { orgUnit: '贸易分公司' }), U('kb', 'keeper', { orgUnit: '贸易分公司' }), U('bb', 'boss', { orgUnit: '贸易分公司' }),
    U('sj', 'sales', { orgUnit: J }), U('pj', 'purchase', { orgUnit: J }), U('kj', 'keeper', { orgUnit: J }), U('bj', 'boss', { orgUnit: J }),
    U('sh', 'sales', { orgUnit: H }), U('ph', 'purchase', { orgUnit: H }), U('kh', 'keeper', { orgUnit: H }), U('bh', 'boss', { orgUnit: H })];
  S.users.forEach(u => { WHO[u._openid] = u.orgUnit === J ? J : u.orgUnit === H ? H : ''; });
  S.ext_consignors = [];
  const orders = [], plans = [];
  const own = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
  FAM.forEach(ow => {
    const t = TOK[ow];
    const base = { date: '2026-10-20', createTime: new Date(2026, 9, 20), items: [{ spec: SPEC[ow], weight: 10, unitPrice: 3333, costPrice: 3111, price: 3333 }], totalWeight: 10, truck: TRUCK[ow], customer: 'CU' + t, customerName: 'CU' + t, supplier: 'SU' + t };
    if (ow) base.stockOwner = ow;
    orders.push(Object.assign({}, base, { _id: 'i' + t, mode: 'in', code: 'RK' + t, orgUnit: ow || '贸易分公司' }));
    orders.push(Object.assign({}, base, { _id: 'o' + t, mode: 'out', code: 'CK' + t, orgUnit: ow || '贸易分公司', _openid: own[ow], salesOpenid: own[ow], wxStatus: 'done', items: [{ spec: SPEC[ow], weight: 4, unitPrice: 3555, price: 3555, costPrice: 3111 }], totalWeight: 4 }));
    plans.push(Object.assign({}, base, { _id: 'p' + t, schemeCode: 'PL' + t, status: 'pending', orgUnit: ow || '贸易分公司', _openid: own[ow], salesOpenid: own[ow] }));
  });
  S.orders = orders; S.plans = plans; S.customer_stock_jobs = [];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
// 回包里出现的别家记号（单号记号或规格）
function leak(r, own) {
  const s = JSON.stringify(r === undefined ? null : r), out = [];
  FAM.forEach(o => { if (o === own) return; if (s.indexOf(TOK[o]) >= 0 || s.indexOf(SPEC[o]) >= 0) out.push(NAME[o]); });
  return out;
}
function hasOwn(r, own) { const s = JSON.stringify(r === undefined ? null : r); return s.indexOf(TOK[own]) >= 0 || s.indexOf(SPEC[own]) >= 0; }
let pass = 0, failN = 0;
function ok(v, m) { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } }
function finish(tag) {
  const line = tag + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项');
  console.log(line);
  process.exitCode = failN ? 1 : 0;
}
const call = async (fn, who, ev) => { as(who); try { return await fn.main(ev); } catch (e) { return { thrown: String(e && e.message) }; } };
module.exports = { L, S, as, H, J, FAM, NAME, SPEC, TOK, TRUCK, WHO, reset, leak, hasOwn, ok, finish, call };
