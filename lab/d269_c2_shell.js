// d269 · C2 外壳页按行为验收（审核 09-24 派；设计草稿，代码回 C2 后抄进 lab/）
// 审核已同意代码的做法：本岗保留原页，别岗挂模块。所以这份**不认任何模块文件名**（原施工单 3-2 / 3-4 / 3-6 写死的 pg-add / pg-flow / pg-pickup 作废），
// 只认行为——每个岗位底栏每一格点进去：
//   A 挂的是谁：槽位按 utils/slot.js SLOT_OF；槽里挂的模块按它自己声明的逻辑页认（pagecomp(…, '<逻辑页>')），逻辑一份（引 pages/<逻辑页>/logic.js）；
//   B 标题：外壳页 json 标题为空，逻辑页加载时自己 setNavigationBarTitle 成导航地图定稿的标题；
//   C 主要按钮：导航地图 / 现在页面上的那颗在；
//   D 返回落点：从这一格进详情带 from=<逻辑页>（不是物理槽的名字），返回落回这一格（导航地图 §4.1 规范父级表）；
//   E 数据范围：按本岗身份取数；不调看板接口；客户不调任何内部接口；请求里不自带别的岗位；
//   F 同槽几岗：每个模块各自 wx:if、条件互不相同（同一身份只挂一个）；
//   G 两个工具页（物采入库、业务经理提货开单）：进的是非页签页，标题、按钮同对应原页，返回落来源页。
// 依据：docs/规格-全站导航地图-20260923.md 第三节各岗树、§4.1；docs/方案-C2-真页签槽位、路由表-C2-v2；utils/role.js ROLE_TABS（冻结）。
// 先红后绿：09-24 当前树只有客户现货挂了模块，其余格按下表多半红——代码回 C2 做完应全绿。
// 跑法：和别的 C2 草稿一样，拷进临时 lab 目录（旁边有 mpload.js、../miniprogram）跑：node d269_c2_shell.js
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const rd = f => { try { return fs.readFileSync(path.join(MP, f), 'utf8'); } catch (e) { return ''; } };
const json = f => { try { return JSON.parse(rd(f)); } catch (e) { return {}; } };
const short = p => String(p).replace(/^\/?pages\//, '').replace(/\/index$/, '');
const pageJs = lg => {   // 逻辑页的全部 js（index.js + logic.js）
  const d = path.join(MP, 'pages', short(lg));
  try { return fs.readdirSync(d).filter(f => /\.js$/.test(f)).map(f => fs.readFileSync(path.join(d, f), 'utf8')).join('\n'); } catch (e) { return ''; }
};

const SLOT = require('../miniprogram/utils/slot.js');
const APP = json('app.json');
const TABS = ((APP.tabBar && APP.tabBar.list) || []).map(t => '/' + t.pagePath);

// 看板接口：除看板那一格，谁都不许调（S-4）；客户的格不许调任何内部接口
const BOARD = /^(qStock|qBoot)$/;
const INTERNAL = /^(qFlow|qPlans|qPageBoot|qTodo|qOrders|qSettled|qPrices|listRequests|qStock|qBoot)$/;

// 岗位 · 页签 · 逻辑页 · 定稿标题 · 主要按钮 · 至少调到的数 · 禁调
// 标题照导航地图第三节「→ 定稿」；看板、我的、客户现货不在本单（冻结 / 已落地），不列
const CASES = [
  ['boss', '审批', '/pages/planapprove/index', '审批', /批准/, /^qPlans$/, BOARD],
  ['boss', '流水', '/pages/list/index', '流水', /导出 Excel/, /^qFlow$/, BOARD],
  ['keeper', '提货', '/pages/planexport/index', '提货', /导出/, /^qPlans$/, BOARD],
  ['keeper', '入库', '/pages/add/index', '入库', /导入建龙发货表/, /^qPageBoot$/, BOARD],
  ['keeper', '流水', '/pages/list/index', '流水', /导出 Excel/, /^qFlow$/, BOARD],
  ['purchase', '结算', '/pages/settle/index', '结算', /销项发票导入/, /^(qSettled|qOrders)$/, BOARD],
  ['purchase', '流水', '/pages/list/index', '流水', /导出 Excel/, /^qFlow$/, BOARD],
  ['sales', '计划', '/pages/salesplan/index', '计划', /录入计划/, /^qPlans$/, BOARD],
  ['sales', '流水', '/pages/list/index', '流水', /导出 Excel/, /^qFlow$/, BOARD],
  ['admin', '入库', '/pages/add/index', '入库', /导入建龙发货表/, /^qPageBoot$/, BOARD],
  ['admin', '流水', '/pages/list/index', '流水', /导出 Excel/, /^qFlow$/, BOARD],
  ['guest', '提计划', '/pages/plan/index', '提计划', /提交/, /^(myPlans|qPlanSuggest)$/, INTERNAL],
  ['guest', '我的计划', '/pages/myplan/index', '我的计划', /去修改|补司机/, /^myPlans$/, INTERNAL]
];

// 物理槽里挂着的模块：{ tag, cond, file, route, logicShared }
function modulesOf(phys) {
  const s = short(phys), wxml = rd('pages/' + s + '/index.wxml'), uc = json('pages/' + s + '/index.json').usingComponents || {};
  return Object.keys(uc).map(tag => {
    const file = uc[tag].replace(/^\//, '') + '.js', src = rd(file);
    const m = src.match(/pagecomp\([\s\S]*?,\s*['"]([^'"]+)['"]\s*\)/);
    if (!m) return null;
    const cm = wxml.match(new RegExp('<' + tag + '\\b[^>]*wx:if="([^"]*)"'));
    return { tag, file, route: m[1], cond: cm ? cm[1] : '', mounted: new RegExp('<' + tag + '\\b').test(wxml), src };
  }).filter(Boolean);
}

async function runAs(role, logical) {   // 逻辑页按本岗身份跑一遍（模块和原页同一份 logic，行为以它为准）
  const calls = [], titles = [], navs = [];
  const U = { _id: 'u-' + role, _openid: 'o-' + role, role, status: 'active', name: role, orgUnit: '公司领导', phoneVerified: true, company: '运城中铁', companyKey: '运城中铁', companyRole: 'owner' };
  let err = '';
  try {
    const logicRel = 'pages/' + short(logical) + '/logic.js';   // 壳化页（b8bacb849 问1009）：逻辑在 logic.js，index.js 只剩壳；有 logic.js 就跑真本
    const pg = mkPage(fs.existsSync(path.join(MP, logicRel)) ? logicRel : 'pages/' + short(logical) + '/index.js', { me: U, call: (a, d) => { calls.push({ a, d: d || {} }); return Promise.resolve({}); } });
    wx.setStorageSync('user_role', role);
    wx.setNavigationBarTitle = o => titles.push(o.title);
    wx.navigateTo = o => navs.push(o.url); wx.redirectTo = o => navs.push(o.url); wx.reLaunch = o => navs.push('reLaunch:' + o.url); wx.switchTab = o => navs.push('switchTab:' + o.url);
    pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await flush(); await flush();
  } catch (e) { err = e.message; }
  return { calls, titles, navs, err };
}

(async () => {
  console.log('\n【d269】C2 外壳页 · 按行为');
  const origLog = console.log; console.log = function () { if (typeof arguments[0] === 'string' && /^(  [✅❌]|\n|【)/.test(arguments[0])) origLog.apply(console, arguments); };   // 页面自己的日志不打

  for (const [role, tab, logical, title, btn, need, deny] of CASES) {
    origLog('\n' + role + ' · ' + tab + '（逻辑页 ' + short(logical) + '）');
    const phys = (SLOT.SLOT_OF[role] || {})[logical] || logical;
    const hosted = phys !== logical;

    // A 挂的是谁
    ok(TABS.indexOf(phys) >= 0, 'A-1 这一格落在真页签槽 ' + short(phys) + '（S-1：槽间只用 switchTab）');
    if (hosted) {
      const mods = modulesOf(phys).filter(m => m.route === logical);
      ok(mods.length === 1 && mods[0].mounted, 'A-2 槽 ' + short(phys) + ' 里挂着正好一个声明为「' + logical + '」的模块（按声明认，不按文件名；现在 ' + mods.length + ' 个）');
      ok(mods.length === 1 && new RegExp("pages/" + short(logical) + "/logic|pages/(add|pickup|list)-tool/logic-" + short(logical) + "\\.js").test(mods[0].src), 'A-3 模块引的是 pages/' + short(logical) + '/logic.js（逻辑一份，原页和模块同一份）');
      ok(SLOT.isLive(logical), 'A-4 slot.js LIVE 打开了「' + short(logical) + '」（施工单 3-7）');
    } else {
      ok(true, 'A-2 本岗保留原页（' + short(phys) + ' 就是逻辑页本身）');
    }

    // B 标题
    const physTitle = json('pages/' + short(phys) + '/index.json').navigationBarTitleText;
    if (['/pages/add/index', '/pages/list/index', '/pages/planexport/index'].indexOf(phys) >= 0)
      ok(physTitle === '', 'B-1 外壳页 ' + short(phys) + '.json 标题为空，不让冷启动先闪别岗的标题（现在「' + physTitle + '」；施工单 3-1 / 3-3 / 3-5）');
    const r = await runAs(role, logical);
    ok(r.titles.indexOf(title) >= 0, 'B-2 加载后标题是「' + title + '」（导航地图定稿；现在 setNavigationBarTitle：' + (r.titles.join(' / ') || '没调') + (r.err ? '；报错 ' + r.err.slice(0, 60) : '') + '）');

    // C 主要按钮
    const wxmlAll = rd('pages/' + short(logical) + '/index.wxml') + (hosted ? modulesOf(phys).filter(m => m.route === logical).map(m => rd(m.file.replace(/\.js$/, '.wxml'))).join('') : '');
    ok(btn.test(wxmlAll), 'C-1 主要按钮在：' + btn.source);

    // D 返回落点
    const js = pageJs(logical);
    // 按整行认（URL 常是 '/pages/detail/index?id=' + id + '&from=list' 拼出来的，只看引号里那段会误报）
    const toDetail = js.split('\n').filter(l => /\/pages\/detail\/index\?/.test(l) && !/^\s*\/\//.test(l));
    if (toDetail.length) {
      const bad1 = toDetail.filter(l => !new RegExp('from=' + short(logical) + '\\b').test(l)).map(l => l.trim());
      ok(bad1.length === 0, 'D-1 进详情一律带 from=' + short(logical) + '，返回落回「' + tab + '」（' + toDetail.length + ' 处，不带或带错的 ' + bad1.length + ' 处' + (bad1[0] ? '，如 ' + bad1[0].slice(0, 50) : '') + '）');
      if (hosted) ok(!new RegExp('from=' + short(phys) + '\\b').test(js), 'D-2 挂在 ' + short(phys) + ' 槽里也不写 from=' + short(phys) + '（写了返回会落到别岗的页）');
    } else ok(true, 'D-1 这一格没有直接进详情的入口（不适用）');

    // E 数据范围
    const names = r.calls.map(c => c.a);
    ok(names.some(n => need.test(n)), 'E-1 按本岗取到本格的数：调到 ' + need.source + '（现在：' + ([...new Set(names)].join('、') || '一个没调') + '）');
    const denied = [...new Set(names.filter(n => deny.test(n)))];
    ok(denied.length === 0, 'E-2 不调' + (deny === INTERNAL ? '任何内部接口（客户）' : '看板接口') + (denied.length ? '（调了：' + denied.join('、') + '）' : ''));
    const foreign = r.calls.filter(c => ['role', 'asRole', 'viewAs'].some(k => c.d[k] && c.d[k] !== role));
    ok(foreign.length === 0, 'E-3 请求里不自带别的岗位（身份以服务端认的为准）' + (foreign.length ? '（' + foreign[0].a + '）' : ''));
    ok(!r.navs.some(u => /^reLaunch:/.test(u)), 'E-4 本岗进得去，不被守卫弹走（现在：' + (r.navs.filter(u => /^reLaunch:/.test(u)).join('、') || '没弹') + '）');
  }

  // F 同槽几岗：各自 wx:if、条件互不相同
  origLog('\nF · 同一个槽挂几个岗位的模块（S-2：同一身份只挂一个）');
  ['/pages/add/index', '/pages/list/index', '/pages/planexport/index'].forEach(phys => {
    const mods = modulesOf(phys).filter(m => m.mounted);
    const expect = Object.keys(SLOT.SLOT_OF).filter(r => Object.keys(SLOT.SLOT_OF[r]).some(l => SLOT.SLOT_OF[r][l] === phys)).length;
    const conds = mods.map(m => m.cond);
    ok(mods.length >= expect && conds.every(c => !!c) && new Set(conds).size === conds.length,
      'F-1 ' + short(phys) + '：别岗模块 ' + mods.length + ' 个（应 ' + expect + ' 个），每个有 wx:if、条件互不相同（' + (conds.join(' ｜ ') || '无') + '）');
  });

  // G 工具页
  origLog('\nG · 两个工具页（非页签，返回落来源页）');
  const tool = (fromLogical, label, title, btn) => {
    const js = pageJs(fromLogical);
    const us = (js.match(new RegExp("['\"`](/pages/[a-z-]+/index)\\?[^'\"`]*from=" + short(fromLogical) + "\\b", 'g')) || []).map(u => u.slice(1).split('?')[0]).filter(u => !/\/detail\//.test(u));
    const hit = us.find(u => { const j = json(u.slice(1) + '.json'); const s = rd(u.slice(1) + '.js'); return j.navigationBarTitleText === title || new RegExp("title:\\s*'" + title + "'").test(s); });
    ok(!!hit, 'G-1 ' + label + '：从「' + short(fromLogical) + '」进的是标题「' + title + '」的页，带 from=' + short(fromLogical) + '（现在找到：' + (us.join('、') || '无') + '）');
    if (!hit) return;
    ok(TABS.indexOf(hit) < 0 && require('./apppages.js')(APP).indexOf(hit.slice(1)) >= 0, 'G-2 ' + label + '：进的是非页签页、已在 app.json 注册（' + hit + '；navigateTo 进页签槽会被微信拒）');
    const w = rd(hit.slice(1) + '.wxml') + (json(hit.slice(1) + '.json').usingComponents ? Object.values(json(hit.slice(1) + '.json').usingComponents).map(c => rd(c.replace(/^\//, '') + '.wxml')).join('') : '');
    ok(btn.test(w), 'G-3 ' + label + '：主要按钮在（' + btn.source + '）');
  };
  // 2026-09-28 0929 定版候选 5（P1，用户 09-28 定）：结算页「补录登记」撤掉，结算页不再跳入库工具页
  ok(!/add-tool\/index\?[^'"`]*from=settle/.test(pageJs('/pages/settle/index')), 'G-1 物采结算页：不再有跳入库工具页的入口（补录登记已撤）');
  tool('/pages/mine/index', '业务经理「提货开单」', '提货', /导出|开单/);

  console.log = origLog;
  // 2026-09-24 C2 口径审核第二轮：add（同一份逻辑跑在 add-tool）里「提货」「提计划」按实际所在页带 from；审批对运维 navigateTo
  {
    const navs2 = [];
    wx.navigateTo = o => navs2.push(o.url); wx.redirectTo = o => navs2.push('redirect:' + o.url); wx.reLaunch = o => navs2.push('reLaunch:' + o.url); wx.switchTab = o => navs2.push('switchTab:' + o.url);
    const run = (rel, route, role, fn) => { navs2.length = 0; global.wx.setStorageSync('user_role', role); const pg = mkPage(rel, { call: () => Promise.resolve({}) }); pg.route = route; pg[fn](); return navs2.slice(); };
    const t1 = run('pages/add-tool/index.js', 'pages/add-tool/index', 'sales', 'goPlanExport');
    const t2 = run('pages/add/index.js', 'pages/add/index', 'keeper', 'goPlanExport');
    const t3 = run('pages/add-tool/index.js', 'pages/add-tool/index', 'sales', 'goPlanSubmit');
    const t4 = run('pages/add-tool/index.js', 'pages/add-tool/index', 'sales', 'goPlanPool');
    const t5 = run('pages/add/index.js', 'pages/add/index', 'purchase', 'goPlanSubmit');
    ok(t1[0] === '/pages/pickup-tool/index?from=add-tool' && t2[0] === 'switchTab:/pages/planexport/index', '口径二轮【拦】业务经理在 add-tool 点「提货」进 pickup-tool?from=add-tool；库管照旧 switchTab（' + t1.concat(t2).join(' | ') + '）');
    ok(t3[0] === '/pages/plan/index?from=add-tool' && t4[0] === '/pages/plan/index?pool=1&from=add-tool' && t5[0] === '/pages/plan/index?from=add', '口径二轮 add-tool 里进提计划 from=add-tool，原页照旧 from=add（' + t3.concat(t4, t5).join(' | ') + '）');
    const a1 = run('pages/approve/index.js', 'pages/approve/index', 'admin', 'goPlanApprove');
    ok(a1[0] === '/pages/planapprove/index?from=approve', '口径二轮 运维点审批：navigateTo 审批页，不 reLaunch 清栈（' + a1.join(' | ') + '）');
  }
  // 2026-09-24 C2 口径审核补（审核：aiask:475、todonav:10 还不带）：进提计划页的每一处都带 from=
  {
    const fs0 = require('fs'), p0 = require('path'), MP0 = p0.join(__dirname, '..', 'miniprogram'), hits = [];
    const walk = d => fs0.readdirSync(d).forEach(n => { const f = p0.join(d, n); if (fs0.statSync(f).isDirectory()) { if (!/^pg-/.test(n)) walk(f); } else if (/\.js$/.test(n) && n !== 'logic.js') fs0.readFileSync(f, 'utf8').split('\n').forEach(l => { { const c = l.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/.*$/, ''); if (/['"]\/pages\/plan\/index\?/.test(c)) hits.push(p0.relative(MP0, f) + '：' + c.trim()); }   /* 去掉注释再看（注释里写的 from= 不算；URL 常是拼出来的，按整行） */ }); });
    ['pages', 'utils', 'components'].forEach(d => walk(p0.join(MP0, d)));
    const nof = hits.filter(l => !/from=/.test(l));
    ok(hits.length > 0 && nof.length === 0, '进提计划页一律带 from=（' + hits.length + ' 处，不带的 ' + nof.length + ' 处' + (nof[0] ? '，如 ' + nof[0].slice(0, 70) : '') + '）');
  }
  console.log(bad ? '\n❌ d269 有 ' + bad + ' 处不对' : '\n✅ d269 全部通过');
  process.exit(bad ? 1 : 0);
})();
