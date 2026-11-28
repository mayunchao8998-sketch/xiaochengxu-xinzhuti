'use strict';
// -*- coding: utf-8 -*-
// 问1004 W3 共用：在 q452 夹具上补齐 15 类主体和更多本账造数（不单独跑；d7110～d7123 引用）
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q452_fixture');
const { S, H, J, FAM, TOK, reset: reset0 } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
// 主体：key -> {fam: 应只见的账（null＝不判泄漏）, kind}
const SUBJ = {
  'o-sb': { n: '自营业务经理', fam: '' }, 'o-pb': { n: '自营物采', fam: '' }, 'o-kb': { n: '自营库管', fam: '' }, 'o-bb': { n: '贸易领导(无bookAll)', fam: '' },
  'o-sj': { n: '集采业务经理', fam: J }, 'o-pj': { n: '集采物采', fam: J }, 'o-kj': { n: '集采库管', fam: J }, 'o-bj': { n: '集采领导', fam: J },
  'o-sh': { n: '本部业务经理', fam: H }, 'o-ph': { n: '本部物采', fam: H }, 'o-kh': { n: '本部库管', fam: H }, 'o-bh': { n: '本部领导', fam: H },
  'o-yx': { n: '杨晓锋档', fam: '', all: true }, 'o-gl': { n: '公司领导', fam: '', all: true }, 'o-e0': { n: '空单位领导', fam: '' }, 'o-a': { n: '运维', fam: '', all: true },
  'o-gs': { n: '客户guest', fam: '', guest: true }, 'o-wx': { n: '闻喜库', fam: null, wx: true }, 'o-jt': { n: '建投物贸用户', fam: '', guest: true },
};
function reset() {
  reset0();
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['物资贸易总部'] }), U('gl', 'boss', { orgUnit: '公司领导' }), U('e0', 'boss', { orgUnit: '' }),
    U('gs', 'guest', { company: 'CUZZS', orgUnit: '' }), U('wx', 'wenxi', {}), U('jt', 'guest', { orgUnit: '建投物贸用户', company: 'CUZZS' }));
}
const ID = { '': 'ZZS', [J]: 'ZZJ', [H]: 'ZZH' };
// 别家真实 id 事件（各种键名）
function otherIds(own) {
  const out = [];
  FAM.forEach(f => { if (f === own) return; const t = TOK[f]; out.push({ f, t, evs: [{ id: 'i' + t }, { id: 'o' + t }, { id: 'p' + t }, { orderId: 'o' + t }, { orderId: 'i' + t }, { planId: 'p' + t }, { code: 'RK' + t }, { code: 'CK' + t }, { schemeCode: 'PL' + t }, { code: 'PL' + t }] }); });
  return out;
}
const OTHER_PARAM = (own) => FAM.filter(f => f !== own).map(f => ({ f, evs: [{ unit: f || '贸易分公司' }, { book: f || 'self' }, { stockOwner: f || '贸易分公司' }, { owner: f || '贸易分公司' }, { orgUnit: f || '贸易分公司' }, { company: 'CU' + TOK[f] }, { customer: 'CU' + TOK[f] }, { keyword: TOK[f] }, { q: TOK[f] }, { kw: TOK[f] }, { search: TOK[f] }] }));
module.exports = Object.assign({}, Q, { U, SUBJ, reset, otherIds, OTHER_PARAM, ID });
