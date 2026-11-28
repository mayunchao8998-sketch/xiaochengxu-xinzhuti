// -*- coding: utf-8 -*-
// d3851 · 2026-10-28 隔离审查：salesOpenid 不下前端；ownsSale 缺 salesOpenid 不再按名字回退
// 修前：qOrderDoc／qPlanDoc／列表对领导、运维、库管、业务经理都带 salesOpenid（字段登记 only 含 admin／boss／keeper／sales；计划无 only）
// 修后：下发出口（piiScrub 外层 stripInternal）一律剥掉；业务经理认出口算好的 mine（同 ownsSales，含换绑旧微信）；计划另带 hasSales（不带 openid，驳回后下一步是谁用）
// 前端 utils/user.js ownsSale：缺 salesOpenid 返回 false（不再按 salesManager 名字认、不再兜底 true）
const path = require('path');
const L = require('./lib_d313x');
const { ok } = L;
const FR = 'cloudfunctions/api/fieldreg.js', IDX = 'cloudfunctions/api/index.js', UJ = 'miniprogram/utils/user.js', ST = 'miniprogram/utils/state12.js';
const MUTS = {
  scrubOff: [FR, "INTERNAL_KEYS.push('salesOpenid');", "INTERNAL_KEYS.push('__off');"],
  mineOff: [IDX, "if (sales) res.mine = ownsSales(me, doc);", ""],
  hasOff: [IDX, "if (has) res.hasSales = true;", ""],
  nameFallback: [UJ, "  if (!oid) return false;\n", "  if (!oid) return true;\n"],
  noIdsOff: [IDX, "if (!ids.length) return done(list.map(function (p) { return PII.piiScrub(me, keeperPlanCut(me, p), { fk: 'plan' }); }));", "if (!ids.length) return done(list.map(function (p) { return keeperPlanCut(me, p); }));"],
  stateOff: [ST, "(p.salesOpenid || p.hasSales) ? 'sales' : 'guest'", "p.salesOpenid ? 'sales' : 'guest'"]
};
L.mutate(MUTS);
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const LD = require('./load');
const { load, S, as } = LD;
const OWN = 'OID_OWNER_SALES_X', OTHER = 'OID_OTHER_SALES_Y';
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  a: { _id: 'a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
  s: { _id: 's', _openid: OWN, name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s2: { _id: 's2', _openid: OTHER, name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s3: { _id: 's3', _openid: 'OID_NEW_WX', oldOpenid: OWN, name: '业务甲换绑', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const SPEC = 'Φ16×9000';
function seed() {
  const T0 = new Date(Date.now() - 3600000), T1 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [{ _id: 'o1', code: 'TH-S1', mode: 'out', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: OWN, salesManager: '业务甲', orgUnit: '公司领导',
    createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 4321, saleAmount: 4321 }], wenxiBills: [], logs: [] }];
  const rows = [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 4321 }];
  S.plans = [
    { _id: 'pl1', code: 'JH-S1', schemeCode: 'JH-S1', status: 'approved', salesOpenid: OWN, salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2), rows: rows, orderIds: ['o1'], createTime: T0 },
    { _id: 'pl2', code: 'JH-S2', schemeCode: 'JH-S2', status: 'pending', salesOpenid: OWN, salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2), rows: rows, createTime: T0 },
    { _id: 'pl3', code: 'JH-S3', schemeCode: 'JH-S3', status: 'rejected', salesOpenid: OWN, salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2), rows: rows, createTime: T0 }];
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const vm = require('vm'), Module = require('module'), stub = require('wx-server-sdk');
function loadInner() {   // 按 L.src 读源码（反证改 index.js 时在这里生效）
  const file = path.join(L.ROOT, IDX);
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(L.src(IDX)), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const api = loadInner();
// 递归找 salesOpenid 键；值里出现 openid 样例也算
function leaks(v, p, out) {
  if (!v || typeof v !== 'object') return out;
  Object.keys(v).forEach(k => { if (k === 'salesOpenid') out.push(p + '.' + k); leaks(v[k], p + '.' + k, out); });
  return out;
}
const PROBES = [
  ['qOrderDoc 出库', 'qOrderDoc', { id: 'o1' }],
  ['qPlanDoc 已批', 'qPlanDoc', { id: 'pl1' }], ['qPlanDoc 待批', 'qPlanDoc', { id: 'pl2' }], ['qPlanDoc 驳回', 'qPlanDoc', { id: 'pl3' }],
  ['qOrders', 'qOrders', {}],
  ['qFlow 老翻页', 'qFlow', { start: sh(-30), end: today, page: 0 }], ['qFlow 游标', 'qFlow', { start: sh(-30), end: today, cur: null }], ['qFlow ids', 'qFlow', { ids: ['o1'] }],
  ['qPlans 已批', 'qPlans', { status: 'approved' }], ['qPlans 待批', 'qPlans', { status: 'pending' }], ['qPlans 驳回', 'qPlans', { status: 'rejected' }],
  ['qSearch 出库', 'qSearch', { q: 'TH-S1' }], ['qSearch 计划', 'qSearch', { q: 'JH-S1' }],
  ['qTodo', 'qTodo', {}], ['qBoot', 'qBoot', { today: today }], ['qPageBoot', 'qPageBoot', { today: today }]
];
async function raw(who, a, d) { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); }
const find = (v, id) => { let r = null; (function w(x) { if (!x || typeof x !== 'object' || r) return; if (x._id === id) { r = x; return; } Object.keys(x).forEach(k => w(x[k])); })(v); return r; };

(async () => {
  console.log('\n【d3851】salesOpenid 不下前端；ownsSale 只认 salesOpenid');
  let nOk = 0;
  for (const who of ['b', 'a', 'k', 'p', 's', 's2', 's3']) {
    const bad = [], got = [];
    for (const [name, a, d] of PROBES) {
      seed();
      let x; try { x = await raw(who, a, d); } catch (e) { x = { ok: false }; }
      if (!x || !x.ok) continue;
      got.push(name); nOk++;
      const l = leaks(x.data, name, []);
      if (l.length) bad.push(l.join());
      if (JSON.stringify(x.data).indexOf(OWN) >= 0 && who !== 's' && who !== 's3') bad.push(name + ' 值里带业务经理 openid');
    }
    ok(!bad.length, who + ' 各读口递归无 salesOpenid（可读 ' + got.length + ' 个口：' + got.join('、') + '）' + (bad.length ? ' 漏：' + bad.join('；') : ''));
  }
  ok(nOk > 40, '读口确实有返回（共 ' + nOk + ' 次可读），不是全被拒');
  // 必读核验：领导、运维、库管至少读到出库单和计划，且字段里没有 salesOpenid
  for (const who of ['b', 'a', 'k']) {
    seed();
    const od = await raw(who, 'qOrderDoc', { id: 'o1' }), pd = await raw(who, 'qPlanDoc', { id: 'pl1' });
    ok(od && od.ok && !('salesOpenid' in (od.data.order || od.data)), who + ' qOrderDoc 能读且无 salesOpenid');
    ok(pd && pd.ok && !('salesOpenid' in (pd.data.plan || pd.data)), who + ' qPlanDoc 能读且无 salesOpenid');
  }
  // 业务经理：本人单带 mine:true，别人（另一位业务经理）单读不到或 mine:false；换绑旧微信仍认本人
  for (const who of ['s', 's3']) {
    seed();
    const od = await raw(who, 'qOrderDoc', { id: 'o1' }), pd = await raw(who, 'qPlanDoc', { id: 'pl1' });
    const o = od && od.ok && (od.data.order || od.data), p = pd && pd.ok && (pd.data.plan || pd.data);
    ok(!!o && o.mine === true && !('salesOpenid' in o), who + ' 本人出库单 mine:true、无 salesOpenid（' + JSON.stringify(o && o.mine) + '）');
    ok(!!p && p.mine === true && p.hasSales === true && !('salesOpenid' in p), who + ' 本人计划 mine:true、hasSales、无 salesOpenid（' + JSON.stringify(p && p.mine) + '）');
    const fl = await raw(who, 'qFlow', { ids: ['o1'] });
    const fo = fl && fl.ok && find(fl.data, 'o1');
    ok(!!fo && fo.mine === true, who + ' 流水里本人单 mine:true');
  }
  seed();
  { const od = await raw('s2', 'qOrderDoc', { id: 'o1' }), pd = await raw('s2', 'qPlanDoc', { id: 'pl1' });
    ok(!(od && od.ok) || (!('salesOpenid' in (od.data.order || od.data)) && (od.data.order || od.data).mine !== true), '别人（业务乙）读本人单：被拒或 mine 非真、无 salesOpenid');
    ok(!(pd && pd.ok) || (!('salesOpenid' in (pd.data.plan || pd.data)) && (pd.data.plan || pd.data).mine !== true), '别人（业务乙）读计划：被拒或 mine 非真、无 salesOpenid');
    const fl = await raw('s2', 'qFlow', { ids: ['o1'] }); const fo = fl && fl.ok && find(fl.data, 'o1');
    ok(!fo || (fo.mine === false && !('salesOpenid' in fo)), '别人流水里看到该单时 mine:false、无 salesOpenid'); }
  // 驳回后下一步：领导看到的计划不带 openid，状态里「等谁」仍是业务经理
  seed();
  { const pd = await raw('b', 'qPlanDoc', { id: 'pl3' }); const p = pd && pd.ok && (pd.data.plan || pd.data);
    const S12 = require(path.join(L.ROOT, ST));
    const st = p && S12.of('plan', p);
    ok(!!p && p.hasSales === true && st && st.role === 'sales', '领导读驳回计划：无 openid、有 hasSales，前端状态下一步仍是业务经理（' + JSON.stringify(st && st.role) + '）'); }
  // 已批但还没出库单（无 orderIds／orderId）的计划：qPlans approved 走「没有出库单 id」那支，也不得下发 salesOpenid；业务经理本人仍有 mine、hasSales
  for (const who of ['b', 'a', 'k', 'p', 's', 's2', 's3']) {
    seed();
    S.plans = [{ _id: 'pl4', code: 'JH-S4', schemeCode: 'JH-S4', status: 'approved', salesOpenid: OWN, salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2), rows: [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 4321 }], createTime: new Date() }];
    const x = await raw(who, 'qPlans', { status: 'approved' });
    const arr = x && x.ok ? (Array.isArray(x.data) ? x.data : (x.data.list || x.data.plans || [])) : [];
    const p4 = find(x && x.data, 'pl4');
    if (who === 'p') { ok(!p4 || leaks(x.data, 'p', []).length === 0, '无出库单已批计划：物采读不到或无 salesOpenid'); continue; }
    if (who === 's2') { ok(!p4 || (!('salesOpenid' in p4) && p4.mine !== true), '无出库单已批计划：业务乙看不到或 mine 非真、无 salesOpenid'); continue; }
    ok(!!p4, who + ' 无出库单的已批计划读得到（共 ' + arr.length + ' 条）');
    ok(!!p4 && leaks(x.data, 'p', []).length === 0, who + ' 无出库单的已批计划：无 salesOpenid 键');
    if (who === 's' || who === 's3') ok(!!p4 && p4.mine === true && p4.hasSales === true, who + ' 本人在无出库单的已批计划上 mine:true、hasSales:true（' + JSON.stringify(p4 && [p4.mine, p4.hasSales]) + '）');
  }
  // 前端 ownsSale
  global.wx = { cloud: { callFunction: async () => ({ result: { ok: true, data: { user: { _openid: OWN, role: 'sales', name: '业务甲', status: 'active', oldOpenid: 'OID_OLD' } } } }) },
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getAccountInfoSync: () => ({ miniProgram: {} }) };
  const UM = require(path.join(L.ROOT, UJ));
  await UM.fetchMe(true);
  ok(UM.ownsSale({ salesOpenid: OWN }) === true && UM.ownsSale({ salesOpenid: 'OID_OLD' }) === true, 'ownsSale：有 salesOpenid 且是自己（含 oldOpenid）为真');
  ok(UM.ownsSale({ salesOpenid: OTHER }) === false, 'ownsSale：别人的为假');
  ok(UM.ownsSale({ salesManager: '业务甲' }) === false, 'ownsSale：缺 salesOpenid、只有同名 salesManager 为假（不按名字认）');
  ok(UM.ownsSale({ code: 'X' }) === false, 'ownsSale：缺 salesOpenid 也无名字，为假（不兜底真）');
  ok(UM.ownsSale(null) === true, 'ownsSale：没有单据对象维持原行为（真，服务端兜底）');
  L.done(__filename, MUTS);
})();
