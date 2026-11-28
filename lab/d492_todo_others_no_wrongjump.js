// d492 · 「其他环节待办」不许乱跳（2026-10-05 夜 wfc，审核定）
// 用户原话：「有的点进去能办，有的明明已经办了…有的点进去，跳到待审批页面。乱跳」。
// 病根：领导的 planapprove 挂在物理槽 /pages/planexport/index（utils/slot.js），go='planexport' 的卡一点就落「待审批」；
//       go='plan' 对非业务经理 / 运维落到提计划表单；mine 卡和 others 卡同一个 goTodo、不区分。
// 依据：Codex 操作逻辑路径表-20260927:8「待办卡 → 详情页」；完整操作逻辑与人为容错方案-20260923 :42、:65、:118。
// 守：① 别人那一环 / 本岗办不了的卡：单张进详情（?id= / ?plan=），多张去流水页；② 本人卡、业务经理 pickup-tool、arrival/settle 不变；
//     ③ 服务端计划类待办 items 带计划 _id 和 plan 标记；④ mine 页 others 卡带 data-other。
const fs = require('fs'), path = require('path');
const Module = require('module'), vm = require('vm');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');

function loadMod(file, req) {
  const src = fs.readFileSync(file, 'utf8'), m = { exports: {} };
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const TABS_OF = {   // ROLE_TABS 只取这里用得到的逻辑页
  boss: ['/pages/stock/index', '/pages/planapprove/index', '/pages/list/index', '/pages/mine/index'],
  keeper: ['/pages/stock/index', '/pages/add/index', '/pages/list/index', '/pages/planexport/index', '/pages/mine/index'],
  sales: ['/pages/stock/index', '/pages/salesplan/index', '/pages/list/index', '/pages/mine/index'],
  admin: ['/pages/stock/index', '/pages/add/index', '/pages/list/index', '/pages/planexport/index', '/pages/mine/index']
};
function run(role, go, ds, cur) {
  const calls = [], store = {};
  const slot = loadMod(path.join(MP, 'utils', 'slot.js'), () => ({}));
  const req = (id) => {
    if (/role/.test(id)) return {
      isTabBarPage: p => ['/pages/stock/index', '/pages/add/index', '/pages/list/index', '/pages/planexport/index', '/pages/mine/index'].indexOf(p) >= 0,
      getRole: () => role, tabsOf: r => (TABS_OF[r] || []).map(p => ({ path: p }))
    };
    if (/slot/.test(id)) return slot;
    if (/todolocate/.test(id)) return { dropLocate: (g, items, n) => { if (Array.isArray(items) && items.some(x => x && x.code)) store.todoLocate = { go: g, n: n }; } };
    if (/go(\.js)?$/.test(id)) return { goTab: p => calls.push(['goTab', p]), go: (fn, url) => calls.push([fn, url]), reuseInStack: () => false };
    return {};
  };
  const oldWx = global.wx, oldGcp = global.getCurrentPages;
  global.wx = { showToast: () => {}, setStorageSync: (k, v) => { store[k] = v; }, getStorageSync: k => store[k] || '', removeStorageSync: k => { delete store[k]; } };
  global.getCurrentPages = () => [{ route: cur || 'pages/mine/index' }];
  try { loadMod(path.join(MP, 'utils', 'todonav.js'), req).goTodo(go, ds); }
  finally { global.wx = oldWx; global.getCurrentPages = oldGcp; }
  return { calls: calls, store: store };
}
const S = JSON.stringify;
const one = (id, plan) => [Object.assign({ _id: id, code: 'C-' + id, date: '2026-10-01', party: '客户甲' }, plan ? { plan: 1 } : {})];
const many = (k, plan) => Array.from({ length: k }, (_, i) => one('x' + i, plan)[0]);

console.log('【d492】其他环节待办不乱跳');
console.log('\n① 领导点 others 的 planexport 卡：不落「待审批」');
let r = run('boss', 'planexport', { other: '1', items: one('o1'), n: 1 });
ok(r.calls.length === 1 && r.calls[0][0] === 'navigateTo' && r.calls[0][1] === '/pages/detail/index?id=o1', '单张出库单 → 那一张详情　' + S(r.calls));
r = run('boss', 'planexport', { other: '1', items: many(3), n: 3 });
ok(r.calls.length === 1 && r.calls[0][0] === 'navigateTo' && r.calls[0][1] === '/pages/list-tool/index', '多张出库单 → 流水页　' + S(r.calls));
ok(r.store.todoLocate && r.store.todoLocate.go === 'list', '多张时落 list 定位钥匙　' + S(r.store.todoLocate));
r = run('boss', 'planexport', { other: '1', items: one('p1', 1), n: 1 });
ok(r.calls.length === 1 && r.calls[0][1] === '/pages/detail/index?plan=p1', '单张计划 → 计划详情 ?plan=　' + S(r.calls));
r = run('boss', 'planexport', { items: many(2), n: 2 });
ok(!r.calls.some(c => /planexport|planapprove/.test(c[1])), '没带 data-other 也不落待审批（物理槽换算成领导逻辑页≠本页）　' + S(r.calls));

console.log('\n② 库管点 plan 卡：不落提计划表单');
r = run('keeper', 'plan', { other: '1', items: many(2, 1), n: 2 });
ok(r.calls.length === 1 && r.calls[0][0] === 'navigateTo' && r.calls[0][1] === '/pages/list-tool/index', '多张计划 → 流水页　' + S(r.calls));
ok(!r.store.todoLocate || r.store.todoLocate.go !== 'list', '计划号不落流水页定位钥匙（流水页里没有计划号）');
r = run('keeper', 'plan', { items: one('p9', 1), n: 1 });
ok(r.calls.length === 1 && r.calls[0][1] === '/pages/detail/index?plan=p9', '没带 data-other、单张 → 计划详情　' + S(r.calls));

console.log('\n③ 本人卡和点名不变的几条，行为不变');
r = run('keeper', 'planexport', { items: one('o2'), n: 1 });
ok(r.calls.length === 1 && r.calls[0][0] === 'switchTab' && r.calls[0][1] === '/pages/planexport/index', '库管本人 planexport → 提货页签　' + S(r.calls));
r = run('boss', 'planapprove', { items: [], n: 2 });
ok(r.calls.length === 1 && r.calls[0][0] === 'goTab' && r.calls[0][1] === '/pages/planapprove/index', '领导本人 planapprove → 审批页签　' + S(r.calls));
r = run('sales', 'plan', { items: many(2, 1), n: 2 });
ok(r.calls.length === 1 && r.calls[0][0] === 'navigateTo' && /^\/pages\/plan\/index\?pool=1/.test(r.calls[0][1]), '业务经理本人 plan → 认领池　' + S(r.calls));
r = run('sales', 'planexport', { other: '1', items: one('o3'), n: 1 });
ok(r.calls.length === 1 && /^\/pages\/pickup-tool\/index/.test(r.calls[0][1]), '业务经理看库管 / 闻喜库的 planexport 卡 → pickup-tool　' + S(r.calls));
r = run('boss', 'arrival', { other: '1', items: one('i1'), n: 1, from: '2026-10-01', to: '2026-10-02' });
ok(r.calls.length === 1 && r.calls[0][0] === 'navigateTo' && r.calls[0][1] === '/pages/list-tool/index' && r.store.openDocRange, 'arrival 兜底不变（问837：落流水二级页）　' + S(r.calls));
r = run('boss', 'settle', { other: '1', items: one('i2'), n: 1 });
ok(r.calls.length === 1 && r.calls[0][1] === '/pages/settle/index', 'settle 不变　' + S(r.calls));

console.log('\n④ mine 页 others 卡带 data-other、本人卡不带');
const wx = fs.readFileSync(path.join(MP, 'pages/mine/index.wxml'), 'utf8');
const oth = wx.slice(wx.indexOf('wx:for="{{tdOthers}}"'), wx.indexOf('bindtap="goTodo"', wx.indexOf('wx:for="{{tdOthers}}"')));
const mn = wx.slice(wx.indexOf('wx:for="{{tdMine}}"'), wx.indexOf('bindtap="goTodo"', wx.indexOf('wx:for="{{tdMine}}"')));
ok(/data-other="1"/.test(oth), 'others 卡 data-other="1"');
ok(!/data-other/.test(mn), 'mine 卡不带 data-other');

console.log('\n⑤ 服务端：计划类待办 items 带计划 _id 和 plan 标记');
(async () => {
  try {
    const { load, S: DB, as } = require('./load');
    const api = load('cloudfunctions/api/index.js');
    Object.keys(DB).forEach(k => { if (!/^__/.test(k)) delete DB[k]; });
    DB.users = [{ _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active' }];
    DB.orders = []; DB.requests = []; DB.counters = []; DB.oplogs = [];
    DB.plans = [{ _id: 'PL1', code: 'JH1', status: 'approved', exported: false, customerName: '客户甲', totalWeight: 3, date: '2026-10-01' },
                { _id: 'PL2', schemeCode: 'JH2', status: 'customer_submitted', customerName: '客户乙', totalWeight: 2, date: '2026-10-01' },
                { _id: 'PL3', schemeCode: 'JH3', status: 'locked', customerName: '客户丙', totalWeight: 1, date: '2026-10-01' }];
    as('o-b');
    const res = await api.main({ action: 'qTodo' });
    const d = (res && res.data) || {}, all = [].concat(d.mine || [], d.others || []);
    const its = all.filter(x => x.go === 'plan' || x.go === 'planexport').reduce((a, x) => a.concat(x.items || []), []);
    const byId = {}; its.forEach(x => { byId[x._id] = x; });
    ok(['PL1', 'PL2', 'PL3'].every(id => byId[id] && byId[id].plan === 1), '三类计划待办都带 _id + plan:1　' + S(its.map(x => [x._id, x.plan])));
  } catch (e) { ok(false, '服务端跑不起来：' + e.message); }
  console.log(bad ? `\n❌ d492 有 ${bad} 处不对` : '\n✅ d492 全部通过');
  process.exit(bad ? 1 : 0);
})();
