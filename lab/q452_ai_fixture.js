// 问452 AI 侧隔离演练（d5611～d5616）共用造数：三本账（自营、集采分公司、物资贸易总部）各一张入库、一张出库、一张计划，
// 每本账的单号、车牌、规格、客户名都带本账独有记号，回答里出现别家记号就算串账。
// fresh(rel, mods)：清掉云函数模块缓存，按 mods 把某些子模块换成「撤掉修复」的版本再加载，用来做反证。
const path = require('path');
const { load, S, as, ROOT } = require('./load');
const H = '物资贸易总部', J = '集采分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const SPEC = { '': 'HRB400E-12', [J]: 'HRB400E-25', [H]: 'HRB400E-28' };
const TOK = { '': 'ZZS', [J]: 'ZZJ', [H]: 'ZZH' };
const TRUCK = { '': '晋A12341', [J]: '晋A12342', [H]: '晋A12343' };
const NAME = { '': '自营', [J]: '集采', [H]: '本部' };
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('sb', 'sales', { orgUnit: '贸易分公司' }), U('pb', 'purchase', { orgUnit: '贸易分公司' }), U('kb', 'keeper', { orgUnit: '贸易分公司' }),
    U('bt', 'boss', { orgUnit: '天津分公司' }), U('bm', 'boss', { orgUnit: '贸易分公司' }),
    U('sh', 'sales', { orgUnit: H }), U('ph', 'purchase', { orgUnit: H }), U('kh', 'keeper', { orgUnit: H }), U('bh', 'boss', { orgUnit: H }),
    U('sj', 'sales', { orgUnit: J }), U('pj', 'purchase', { orgUnit: J }), U('kj', 'keeper', { orgUnit: J }), U('bj', 'boss', { orgUnit: J })];
  S.ext_consignors = [];
  const orders = [], plans = [];
  const own = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
  ['', J, H].forEach(ow => {
    const t = TOK[ow];
    const base = { date: '2026-10-20', createTime: new Date(2026, 9, 20), items: [{ spec: SPEC[ow], weight: 10, unitPrice: 3333, costPrice: 3111, price: 3333 }], totalWeight: 10, truck: TRUCK[ow], customer: 'CU' + t, customerName: 'CU' + t, supplier: 'SU' + t };
    if (ow) base.stockOwner = ow;
    orders.push(Object.assign({}, base, { _id: 'i' + t, mode: 'in', code: 'RK' + t, orgUnit: ow || '贸易分公司' }));
    orders.push(Object.assign({}, base, { _id: 'o' + t, mode: 'out', code: 'CK' + t, orgUnit: ow || '贸易分公司', _openid: own[ow], salesOpenid: own[ow], wxStatus: 'done', items: [{ spec: SPEC[ow], weight: 4, unitPrice: 3555, price: 3555, costPrice: 3111 }], totalWeight: 4 }));
    plans.push(Object.assign({}, base, { _id: 'p' + t, schemeCode: 'PL' + t, status: 'pending', orgUnit: ow || '贸易分公司', _openid: own[ow], salesOpenid: own[ow] }));
  });
  S.orders = orders; S.plans = plans; S.customer_stock_jobs = [];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = []; S.ai_memory = [];
}
const meOf = id => S.users.find(u => u._id === 'u-' + id);
// 回答里出现了哪几本账的记号（单号、规格、客户名）；车牌不算——回答会复述问的车牌
const books = r => { const s = JSON.stringify(r); return ['', J, H].filter(o => s.indexOf(TOK[o]) >= 0 || s.indexOf(SPEC[o]) >= 0).map(o => NAME[o]); };
function fresh(rel, mods) {
  const base = path.join(ROOT, 'cloudfunctions') + path.sep;
  Object.keys(require.cache).forEach(k => { if (k.indexOf(base) === 0) delete require.cache[k]; });
  Object.keys(mods || {}).forEach(f => {
    const p = path.join(ROOT, f);
    require.cache[p] = { id: p, filename: p, loaded: true, exports: load(f, mods[f]), children: [], paths: [] };
  });
  return mods && mods[rel] ? require.cache[path.join(ROOT, rel)].exports : load(rel);   // 被测模块本身换了就直接用换过的那份
}
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const fails = () => bad;
module.exports = { H, J, SPEC, TOK, TRUCK, NAME, U, reset, meOf, books, fresh, ok, fails, as, S };
