// -*- coding: utf-8 -*-
'use strict';
// 问1095-03：真加载核法（审核每次发码前跑；不拉起开发者工具界面、不碰桌面，纯 node）。
// 用法：node lab/realload.js [--base <提交>] [页面路径 ...]
//   不带页面路径＝四个页签页（所有岗位的页签落点）＋「对 base 有改动」的 pages/*/index.js（默认 base 取 HEAD，即只看未提交的改动；交付前用 --base <上一个已交提交>）。
// 每个页面：严格装载（照真机规矩，主包／分包同步 require 别的分包文件即抛）→ onLoad → onShow，不许抛错；
// 页签页再核：每个岗位下，该页 onShow 后真 custom-tab-bar 的高亮落在它自己的页签上。
const path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { mkPage, ROOT } = require('./mpload');
let bad = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } };
const args = process.argv.slice(2); let base = 'HEAD'; const given = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--base') base = args[++i]; else given.push(args[i].replace(/^\/?(miniprogram\/)?/, '')); }
const H = role => ({ call: async () => ({}), me: { _id: 'u1', role } });
const ROLE = require(path.join(ROOT, 'utils/role.js'));
const roles = ['boss', 'admin', 'keeper', 'sales', 'purchase'];
const tabPages = new Set(); roles.forEach(r => ROLE.tabsOf(r).forEach(t => tabPages.add(t.path.replace(/^\//, '') + '.js')));
let pages = given.slice();
if (!pages.length) {
  tabPages.forEach(p => pages.push(p));
  try {
    cp.execSync('git diff --name-only ' + base + ' -- miniprogram/pages', { cwd: path.join(ROOT, '..'), encoding: 'utf8' }).split('\n').filter(f => /^miniprogram\/pages\/[^/]+\/index\.js$/.test(f)).forEach(f => pages.push(f.replace(/^miniprogram\//, '')));
  } catch (e) {}
}
pages = Array.from(new Set(pages.map(p => (/\.js$/.test(p) ? p : p + '.js'))));
console.log('\n【realload】真加载 ' + pages.length + ' 个页面（base=' + base + '）');
process.on('unhandledRejection', e => { ok(false, '未处理的异步拒绝：' + (e && e.message)); });
for (const rel of pages) {
  wx.setStorageSync('user_role', 'boss');
  let p;
  try { p = mkPage(rel, H('boss')); } catch (e) { ok(false, rel + ' 装载失败：' + String(e && e.message).slice(0, 160)); continue; }
  let err = '';
  p.getTabBar = () => ({ refresh() {}, setData() {} });
  try { p.onLoad && p.onLoad({}); } catch (e) { err = 'onLoad ' + e.message; }
  try { p.onShow && p.onShow(); } catch (e) { err = err || ('onShow ' + e.message); }
  ok(!err, rel + ' 装载并跑 onLoad／onShow' + (err ? '：' + err.slice(0, 160) : ''));
}
console.log('\n【realload】页签高亮（每个岗位、每个页签页，onShow 刷过后高亮在自己身上）');
for (const role of roles) {
  wx.setStorageSync('user_role', role);
  const tabs = ROLE.tabsOf(role).map(t => t.path.replace(/^\//, ''));
  let route = ''; globalThis.getCurrentPages = () => [{ route }];
  const cache = {}; const bar = mkPage('custom-tab-bar/index.js', { call: async () => ({}), cache }); bar.loadTodo = () => {};
  const SL = Object.values(cache).map(m => m.exports).find(x => x && x.SLOT_OF && x.resolve); SL.resolve(role);
  let wrong = [];
  tabs.forEach((t, i) => {
    route = SL.slotOf('/' + t, role).replace(/^\//, ''); bar.methods.refresh.call(bar);
    if (bar.data.selected !== i) wrong.push(t + '→' + bar.data.selected);
  });
  ok(!wrong.length, role + '：' + tabs.length + ' 个页签高亮各落自己' + (wrong.length ? '（错：' + wrong.join('，') + '）' : ''));
}
console.log(bad ? '\n❌ realload ' + bad + ' 处不对' : '\n✅ realload 全部通过');
setTimeout(() => process.exit(bad ? 1 : 0), 100);
