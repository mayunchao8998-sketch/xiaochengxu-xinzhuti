// d746 · O4 主要待办 / 角标 / 列表 四态（任务书乙节 O4：查询失败不假空；loading、ready、empty、error 分别验）
// 页面真本（mkPage）接 api 真本。qTodo 主函数里的吞错不在这里（交 Codex V1-4）——这里用源码钩子让 actQTodo 整个失败，
// 只看外面那层（qPageBoot、页面）有没有把失败画成「暂无待办」/ 0 / 空列表。
//   m 「我的」待办卡（qPageBoot mine）：loading / ready / empty / error
//   a 「建单」业务经理那块（qPageBoot add：待办卡＋本月流水）：error 时出 bootErr 重试行，不画成 0 吨 0 车
//   t 底栏角标（custom-tab-bar loadTodo）、i 库房对账异常卡（import 页 qReconExceptions）：只报现状——要改页面，口径交审核
//     （D746_STRICT=1 时这两项按任务书口径判红）
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const rd = fs.readFileSync;
const HOOK = ['async function actQTodo(me', "async function actQTodo(me, __e) { if (global.__D746_TODO) { if (global.__D746_TODO === 'throw') throw new Error('d746 todo down'); return fail('暂时办不了，请稍后再试'); } return actQTodo0(me, __e); }\nasync function actQTodo0(me"];
const HOOK2 = ['async function actQFlow(me', "async function actQFlow(me, __e) { global.__D746_N = (global.__D746_N || 0) + 1; if (global.__D746_FLOW && global.__D746_N >= global.__D746_FLOW) throw new Error('d746 flow down'); return actQFlow0(me, __e); }\nasync function actQFlow0(me"];
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  if (!/[\\/]cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return s;
  let t = String(s);
  for (const H of [HOOK, HOOK2]) { if (t.indexOf(H[0]) < 0) throw new Error('钩子找不到原文：' + H[0]); t = t.replace(H[0], H[1]); }
  return t;
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
fs.readFileSync = rd;
const { mkPage } = require('./mpload');
const STRICT = !!process.env.D746_STRICT;
let bad = 0, warn = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const note = (c, m) => { if (STRICT) return ok(c, m); console.log((c ? '  ✅ ' : '  ⚠️ ') + m + (c ? '' : '（要改页面，见补核文档页面清单）')); if (!c) warn++; };
const flush = () => new Promise(r => setTimeout(r, 80));
const E = '电商分公司';
const U = {
  bT: { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '演练公司' },
  sE: { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E, company: '演练公司' },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, company: '演练公司' }
};
const today = (() => { const d = new Date(Date.now() + 8 * 3600e3); return d.toISOString().slice(0, 10); })();
function seed(withData) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  global.__D746_TODO = null; global.__D746_FLOW = 0;
  S.users = Object.values(U).map(u => Object.assign({}, u));
  S.plans = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = []; S.recon_exceptions = [];
  if (withData) {
    S.plans.push({ _id: 'pl1', schemeCode: 'JH-1', status: 'pending', _openid: 'o-sE', salesOpenid: 'o-sE', salesManager: '电商业务', orgUnit: E,
      customerName: '演练客户', projectName: '项目', planDate: today, rows: [{ spec: 'Φ14×9000', weight: 10, pieces: 4 }], totalWeight: 10, createTime: new Date() });
    S.orders.push({ _id: 'o1', code: 'CK-1', mode: 'out', voided: false, date: today, party: '演练客户', salesOpenid: 'o-sE', salesManager: '电商业务', orgUnit: E,
      items: [{ spec: 'Φ14×9000', weight: 8, pieces: 3, salePrice: 3100 }], totalWeight: 8, settleStatus: 'none', createTime: new Date() });
    S.recon_exceptions.push({ _id: 'rx1', status: 'open', dir: 'out', kind: 'diff', date: today, ledgerW: 10, systemW: 9 });
  }
}
const callAs = who => async (a, d) => {
  as(U[who]._openid);
  const x = await api.main(Object.assign({ action: a }, d || {}));
  if (!x || !x.ok) throw new Error((x && x.msg) || '失败');
  return x.data;
};
function page(who, rel, opt) {
  globalThis.wx._store = { user_role: U[who].role };
  globalThis.getApp = () => ({ globalData: {} });
  globalThis.getCurrentPages = () => [{ route: 'pages/mine/index' }];
  let gate = null;
  const base = callAs(who);
  const call = async (a, d) => {
    if (gate) await gate.p;
    if (opt && opt.only && opt.only.indexOf(a) < 0) return null;   // 本题以外的旁路（AI 小红点等）不接
    return base(a, d);
  };
  const pg = mkPage(rel, { call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.getTabBar = () => null;
  pg._hold = () => { let r; gate = { p: new Promise(x => { r = x; }) }; gate.go = () => { gate = null; r(); }; return gate; };
  return pg;
}
const tdView = d => d.tdLoad ? 'loading' : d.tdErr ? 'error' : (!d.tdMine.length && !d.tdOthers.length) ? 'empty' : 'ready';

(async function () {
  console.log('\n【d746】O4 主要待办 / 角标 / 列表 四态');

  console.log('\nm 「我的」待办卡（qPageBoot mine，公司领导）');
  seed(true);
  let pg = page('bT', 'pages/mine/index.js', { only: ['qPageBoot', 'qTodo'] });
  const g = pg._hold(); pg.load(); await flush();
  ok(tdView(pg.data) === 'loading', 'loading：取数中显示「加载中」（' + tdView(pg.data) + '）');
  g.go(); await flush();
  ok(tdView(pg.data) === 'ready' && pg.data.tdTotal > 0, 'ready：待审计划进待办（' + tdView(pg.data) + '，' + pg.data.tdTotal + ' 笔）');
  seed(false);
  pg = page('bT', 'pages/mine/index.js', { only: ['qPageBoot', 'qTodo'] }); pg.load(); await flush();
  ok(tdView(pg.data) === 'empty', 'empty：真没有→「暂无待办」（' + tdView(pg.data) + '）');
  for (const how of ['throw', 'fail']) {
    seed(true); global.__D746_TODO = how;
    pg = page('bT', 'pages/mine/index.js', { only: ['qPageBoot', 'qTodo'] }); pg.load(); await flush();
    ok(tdView(pg.data) === 'error', 'error（qTodo ' + (how === 'throw' ? '抛错' : '回失败') + '）：出「加载失败，重试」，不出「暂无待办」（' + tdView(pg.data) + '）');
  }
  seed(true); global.__D746_TODO = 'throw';
  as('o-bTop'); let r = await api.main({ action: 'qPageBoot', page: 'mine' });
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试', '服务端：qPageBoot mine 待办读失败→不 ok（' + (r.ok ? '却回 todo=' + JSON.stringify(r.data.todo) : r.msg) + '）');

  console.log('\na 「建单」业务经理那块（qPageBoot add）');
  seed(true);
  pg = page('sE', 'pages/add/index.js', { only: ['qPageBoot'] }); pg.setData({ isSalesView: true }); pg.loadBoot(); await flush();
  ok(!pg.data.bootErr && Number(pg.data.heroTons) > 0 && pg.data.heroCars === 1, 'ready：本月 ' + pg.data.heroTons + ' 吨 ' + pg.data.heroCars + ' 车');
  seed(false);
  pg = page('sE', 'pages/add/index.js', { only: ['qPageBoot'] }); pg.setData({ isSalesView: true }); pg.loadBoot(); await flush();
  ok(!pg.data.bootErr && Number(pg.data.heroTons) === 0, 'empty：真没有→0 吨，不报错');
  seed(true); global.__D746_TODO = 'throw';
  pg = page('sE', 'pages/add/index.js', { only: ['qPageBoot'] }); pg.setData({ isSalesView: true }); pg.loadBoot(); await flush();
  ok(pg.data.bootErr === true, 'error（待办读失败）：出 bootErr 重试行（bootErr=' + pg.data.bootErr + '）');
  for (const nth of [1, 2]) {   // 第 1 页就失败 / 第 1 页满 20 条、第 2 页失败（原来当「没有下一页」，本月少算）
    seed(true);
    if (nth === 2) for (let i = 2; i <= 21; i++) S.orders.push(Object.assign({}, S.orders[0], { _id: 'o' + i, code: 'CK-' + i }));
    global.__D746_FLOW = nth;
    global.__D746_N = 0;   // 2026-10-10：fx3 后 qPageBoot 按游标翻页（不再带 page），桩改按本次调用第几页计
    as('o-sE'); r = await api.main({ action: 'qPageBoot', page: 'add' });
    ok(!r.ok && r.msg === '暂时办不了，请稍后再试', '服务端：本月流水第 ' + nth + ' 页读失败→不 ok（' + (r.ok ? '却回 ' + JSON.stringify(r.data.salesHero) : r.msg) + '）');
    global.__D746_N = 0;
    pg = page('sE', 'pages/add/index.js', { only: ['qPageBoot'] }); pg.setData({ isSalesView: true }); pg.loadBoot(); await flush();
    ok(pg.data.bootErr === true && pg.data.heroTons === '0.000' && pg.data.heroCars !== 20, '页面：出 bootErr 重试行，不画成少算的数（bootErr=' + pg.data.bootErr + '，' + pg.data.heroTons + ' 吨 ' + pg.data.heroCars + ' 车）');
  }

  console.log('\nt 底栏角标（custom-tab-bar loadTodo，公司领导）');
  seed(true);
  const tb = page('bT', 'custom-tab-bar/index.js', { only: ['qTodo'] });
  const M = tb.methods || {}; Object.keys(M).forEach(k => { tb[k] = M[k].bind(tb); });
  tb.loadTodo(true); await flush();
  const known = (tb.data.todo || 0) + (tb.data.todoApprove || 0);
  ok(known > 0, 'ready：角标有数（' + known + '）');
  global.__D746_TODO = 'throw'; tb._todoAt = 0;
  tb.loadTodo(true); await flush();
  const after = (tb.data.todo || 0) + (tb.data.todoApprove || 0);
  ok(after === known || tb.data.todoUnknown === true, 'error：qTodo 失败角标不置 0（现状 ' + known + ' → ' + after + '）');
  // 10-04 审核定：同一账号换岗，组件实例不重建——旧岗的数不许留着
  tb.setData({ todoJoin: 3 });
  globalThis.wx._store = { user_role: 'admin' }; tb._todoAt = 0;
  tb.loadTodo(true); await flush();
  ok(tb.data.todo === 0 && tb.data.todoApprove === 0 && tb.data.todoJoin === 0, '换岗（boss→admin）后 qTodo 失败：旧岗的 todo / todoApprove / todoJoin 清零（' + tb.data.todo + '/' + tb.data.todoApprove + '/' + tb.data.todoJoin + '）');
  globalThis.wx._store = { user_role: 'boss' }; global.__D746_TODO = null;

  console.log('\ni 库房对账异常卡（import 页，库管）');
  seed(true);
  pg = page('k', 'pages/import/index.js', { only: ['qReconExceptions'] }); pg.onShow(); await flush();
  ok((pg.data.rxList || []).length === 1, 'ready：1 处对不上');
  seed(false);
  pg = page('k', 'pages/import/index.js', { only: ['qReconExceptions'] }); pg.onShow(); await flush();
  ok((pg.data.rxList || []).length === 0, 'empty：真没有→卡不出');
  seed(true); S.__throwOn = { recon_exceptions: 'database request timeout (d746)' };
  as('o-k'); r = await api.main({ action: 'qReconExceptions' });
  ok(!r.ok, '服务端：读失败→不 ok（d745 同一处）');
  pg = page('k', 'pages/import/index.js', { only: ['qReconExceptions'] }); pg.onShow(); await flush();
  S.__throwOn = null;
  ok(pg.data.rxFail === true, 'error：页面出「没加载出来」，不当「没有对不上」（现状 rxList=' + JSON.stringify(pg.data.rxList) + '、rxFail 置位）');
  // 10-04 审核定：失败时保留上次的列表；点重试成功后 rxFail 变回 false
  seed(true);
  pg = page('k', 'pages/import/index.js', { only: ['qReconExceptions'] }); pg.onShow(); await flush();
  S.__throwOn = { recon_exceptions: 'database request timeout (d746)' };
  pg.onShow(); await flush();
  ok(pg.data.rxFail === true && (pg.data.rxList || []).length === 1, '失败时 rxList 保留上次的 1 条（rxFail=' + pg.data.rxFail + '，rxList ' + (pg.data.rxList || []).length + '）');
  S.__throwOn = null;
  pg.loadRx(); await flush();
  ok(pg.data.rxFail === false && (pg.data.rxList || []).length === 1, '点重试成功：rxFail 变回 false，列表在');

  console.log('\n【d746】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过') + (warn ? '；⚠️ ' + warn + ' 处要改页面（D746_STRICT=1 判红）' : ''));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
