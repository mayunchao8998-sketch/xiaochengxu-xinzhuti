// -*- coding: utf-8 -*-
'use strict';
// d7480 问1094-01～07／问1095-01：看板空白（主包页同步 require 分包文件，真机整页脚本加载失败）与底栏高亮。
//   ① mpload 照真机规矩：主包／分包同步 require 另一个分包的文件就抛错；require.async 不受限（反证：把修复各撤回一次必红）
//   ② 看板 stock 能在「严格装载」下加载，onShow 刷底栏；四个页签页互点（任意起点→任意落点）高亮与当前页一致，每个岗位都核
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { mkPage, ROOT } = require('./mpload');
let bad = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } };
const H = () => ({ call: async () => ({}), me: { _id: 'u1', role: 'boss' } });
const throwsGuard = fn => { try { fn(); return false; } catch (e) { return /真机规矩/.test(String(e && e.message)); } };

console.log('\n① 严格装载：同步跨分包 require 必抛，require.async 放行');
wx.setStorageSync('user_role', 'boss');
ok(!throwsGuard(() => mkPage('pages/stock/index.js', H())), '现行看板 stock 严格装载不抛（行情稿模块在主包 utils/marketbrief.js）');
ok(throwsGuard(() => mkPage('pages/stock/index.js', Object.assign(H(), { srcReplace: [{ from: "require('../../utils/marketbrief.js')", to: "require('../prices/brief.js')" }] }))), '反证 01：看板改回同步 require 分包的 brief.js → 抛「真机规矩」');
for (const [rel, from, to, call] of [
  ['pages/planexport/index.js', "require.async('../aiask/x088_carry.js')", "require('../aiask/x088_carry.js')", p => p.x88Ask()],
  ['pages/import/index.js', "require.async('../aiask/x088_carry.js')", "require('../aiask/x088_carry.js')", p => p.x88Ask()],
  ['pages/aimem/index.js', "require.async('../aiask/hist/x088_hist.js')", "require('../aiask/hist/x088_hist.js')", p => p.clearTap()],
]) {
  const good = mkPage(rel, H());
  ok(!throwsGuard(() => call(good)), rel + ' 现行写法（require.async）调用不抛');
  const rev = mkPage(rel, Object.assign(H(), { srcReplace: [{ from: from, to: to }] }));
  ok(throwsGuard(() => call(rev)), '反证：' + rel + ' 撤回成同步 require → 调用时抛「真机规矩」');
}
{ // 失败不许静默：异步加载失败要给提示、不抛未处理拒绝
  let toast = '', unhandled = 0; const onU = () => unhandled++; process.on('unhandledRejection', onU);
  const old = wx.showToast; wx.showToast = o => { toast = (o && o.title) || ''; };
  const p = mkPage('pages/planexport/index.js', Object.assign(H(), { requireAsync: () => Promise.reject(new Error('加载失败')) }));
  p.x88Ask();
  setTimeout(() => {
    wx.showToast = old; process.removeListener('unhandledRejection', onU);
    ok(/没能打开/.test(toast) && unhandled === 0, '异步加载失败：有提示（' + toast + '）、不抛未处理拒绝');
    part2();
  }, 50);
}

function part2() {
  console.log('\n② 底栏高亮：四个页签页互点');
  const Module = require('module');
  const ROLE = require(path.join(ROOT, 'utils/role.js'));
  const roles = ['boss', 'admin', 'keeper', 'sales', 'purchase'];
  for (const role of roles) {
    wx.setStorageSync('user_role', role);
    const tabs = ROLE.tabsOf(role).map(t => t.path);
    if (tabs.length < 2) { ok(false, role + ' 页签不足两个'); continue; }
    let route = '';
    globalThis.getCurrentPages = () => [{ route }];
    const cache = {}; const bar = mkPage('custom-tab-bar/index.js', { call: async () => ({}), cache });
    bar.loadTodo = () => {};
    const SL = Object.values(cache).map(m => m.exports).find(x => x && x.SLOT_OF && x.resolve); SL.resolve(role);   // 身份核准后：领导审批／业务计划／物采结算落在物理槽里，真机当前页是物理页
    let allRight = true, n = 0;
    for (const a of tabs) for (const b of tabs) {
      if (a === b) continue;
      route = SL.slotOf(a, role).replace(/^\//, ''); bar.methods.refresh.call(bar);
      const sa = bar.data.selected; route = SL.slotOf(b, role).replace(/^\//, ''); bar.methods.refresh.call(bar);
      const sb = bar.data.selected; n++;
      if (tabs[sa] !== a || tabs[sb] !== b) { allRight = false; console.log('    ' + role + ' ' + a + '→' + b + ' 高亮 ' + sa + '／' + sb); }
    }
    ok(allRight, role + '：' + tabs.length + ' 个页签、' + n + ' 组互点，落点页高亮都对');
  }
  console.log('\n③ 每个页签页的 onShow 都会刷底栏（看板 stock 在严格装载下也跑到这一句）');
  for (const role of ['boss', 'sales']) {
    wx.setStorageSync('user_role', role);
    for (const rel of ['pages/stock/index.js', 'pages/list/index.js', 'pages/add/index.js', 'pages/planexport/index.js', 'pages/mine/index.js']) {
      let n = 0, p;
      try { p = mkPage(rel, H()); } catch (e) { ok(false, role + ' ' + rel + ' 严格装载失败：' + e.message); continue; }
      p.getTabBar = () => ({ refresh() { n++; }, setData() {} });
      try { p.onLoad && p.onLoad({}); } catch (e) {}
      try { p.onShow && p.onShow(); } catch (e) {}
      ok(n >= 1, role + ' ' + rel + ' onShow 刷底栏 ' + n + ' 次');
    }
  }
  console.log('\n④ 问1096：高亮在 onShow 第一句（try 包住），后面抛错／提前 return 也要对；撤修必红');
  const MK = '// 问1096：底栏高亮放 onShow 第一句，后面任何一句抛错或提前 return 都不影响\n';
  const FIRST = "try { if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh(); } catch (e) {}   ";
  const run = (rel, srcReplace, setup) => {
    let n = 0; const p = mkPage(rel, Object.assign(H(), srcReplace ? { srcReplace } : {}));
    p.getTabBar = () => ({ refresh() { n++; }, setData() {} }); if (setup) setup(p);
    try { p.onLoad && p.onLoad({}); } catch (e) {}
    n = 0;   // 只数 onShow 这一趟
    try { p.onShow && p.onShow(); } catch (e) {}
    return n;
  };
  for (const role of ['boss', 'sales']) {
    wx.setStorageSync('user_role', role);
    for (const rel of ['pages/stock/index.js', 'pages/list/index.js', 'pages/add/index.js', 'pages/planexport/index.js', 'pages/mine/index.js']) {
      const throwAfter = [{ from: MK, to: MK + "    throw new Error('反证：后面抛错');\n" }];
      { const k = run(rel, throwAfter); ok(k === 1, role + ' ' + rel + ' 第一句后紧跟抛错，高亮仍刷了（' + k + ' 次）'); }
      const reverted = [{ from: FIRST + MK, to: MK + "    throw new Error('反证：后面抛错');\n" }];
      if (rel === 'pages/planexport/index.js') continue;   // 计划导出是 slothost 宿主页：宿主 onShow 自己先刷一次（utils/slothost.js:51），撤掉页内那句仍有一次，没有「撤修必红」可验；页内那句照旧要加（正向已核）
      ok(run(rel, reverted) === 0, '反证：' + role + ' ' + rel + ' 撤掉第一句刷新 + 抛错 → 一次都没刷（演练能红）');
    }
    // 看板身份未核准先 return 的那一支、客户支：都要刷
    ok(run('pages/stock/index.js', null, p => { p._mode = 'preready'; }) >= 1, role + ' 看板身份未核准（preready）提前 return，高亮已刷');
    ok(run('pages/stock/index.js', null, p => { p._spot = true; }) >= 1, role + ' 看板客户视角分支，高亮已刷');
  }
  console.log(bad ? '\n❌ d7480 有 ' + bad + ' 处不对' : '\n✅ d7480 全部通过');
  setTimeout(() => process.exit(bad ? 1 : 0), 100);
}
