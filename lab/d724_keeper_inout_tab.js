// -*- coding: utf-8 -*-
// d724 · 库管页签 5→4：提货＋入库合成「出入库」一个页签，页内分段 提货｜入库（10-04 用户定 A，按 abc）
// 页面真本（mkPage 载 custom-tab-bar / planexport / add）；变异：MUT=1..5 用 readFileSync 钩子拆对应改动，本演练必须变红（末尾自己 spawn 五次核）。
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const MUTS = {
  1: [/custom-tab-bar[\\/]index\.js$/, "t.path === lcur || (t.alt && t.alt === lcur)", "t.path === lcur"],                     // 入库页不亮「出入库」
  2: [/pages[\\/]planexport[\\/]index\.js$/, "segK: require('../../utils/role.js').getRole() === 'keeper',", "segK: true,"],  // 运维也出分段
  3: [/pages[\\/]add[\\/]index\.js$/, "segK: require('../../utils/role.js').getRole() === 'keeper' && !this.data.fromSettle", "segK: true"],
  4: [/pages[\\/]planexport[\\/]index\.js$/, "goTab('/pages/add/index')", "goTab('/pages/planexport/index')"],                 // 提货→入库跳错
  5: [/pages[\\/]add[\\/]index\.js$/, "if (this.canLeave(to) !== false) to();", "to();"]                                        // 入库→提货不问没存的改动
};
const MUT = process.env.MUT && MUTS[process.env.MUT];
const rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  if (!MUT[0].test(String(f))) return s;
  const t = String(s); if (t.indexOf(MUT[1]) < 0) throw new Error('变异钩子找不到原文：' + MUT[1]);
  return t.split(MUT[1]).join(MUT[2]);
};
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { if (!MUT || !c) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const root = path.join(__dirname, '..', 'miniprogram');
const role = r => { globalThis.wx._store = { user_role: r }; };
const nav = [];
['switchTab', 'reLaunch', 'navigateTo'].forEach(k => { globalThis.wx[k] = o => nav.push([k, o.url]); });
globalThis.getApp = () => ({ globalData: {} });
const at = r => { globalThis.getCurrentPages = () => [{ route: r }]; };
const mkTb = () => { const tb = mkPage('custom-tab-bar/index.js', { me: { _id: 'u1' }, call: async () => ({}) }); const M = tb.methods || {}; Object.keys(M).forEach(k => { tb[k] = M[k].bind(tb); }); return tb; };

(async () => {
  // 一、页签表：库管 4 格，顺序 看板｜出入库｜流水｜我的；别的岗位不变
  const R = require(path.join(root, 'utils/role.js'));
  const txt = r => R.tabsOf(r).map(t => t.text).join('|');
  ok(txt('keeper') === '看板|出入库|流水|我的', '一 库管 4 格：' + txt('keeper'));
  ok(R.tabsOf('keeper')[1].icon === 'inout' && R.tabsOf('keeper')[1].path === '/pages/planexport/index', '一 「出入库」图标 inout、主落点 planexport');
  ok(txt('admin') === '看板|入库|流水|我的', '一 运维不变：' + txt('admin'));
  ok(txt('boss') === '审批|看板|流水|我的' && txt('purchase') === '看板|结算|流水|我的', '一 领导、物采不变');
  ok(['inout', 'inout-on'].every(n => fs.existsSync(path.join(root, 'images/tab', n + '.png'))), '一 inout 图标两张在');
  ok(!fs.existsSync(path.join(root, 'images/tab/pickup.png')), '一 pickup 图标已删（没人用）');
  // 二、底栏高亮：提货页、入库页都亮「出入库」(第 2 格)；流水页亮第 3 格
  role('keeper');
  for (const [r, want] of [['pages/planexport/index', 1], ['pages/add/index', 1], ['pages/list/index', 2], ['pages/stock/index', 0]]) {
    at(r); const tb = mkTb(); tb.refresh();
    ok(tb.data.selected === want, '二 库管在 ' + r + ' 亮第 ' + (want + 1) + ' 格（' + tb.data.selected + '）');
  }
  role('admin'); at('pages/add/index'); { const tb = mkTb(); tb.refresh(); ok(tb.data.selected === 1, '二 运维在入库页仍亮「入库」（' + tb.data.selected + '）'); }
  // 三、分段条：只库管有；点另一段落对页
  role('keeper'); at('pages/planexport/index');
  const call = async () => ({});
  const pe = mkPage('pages/planexport/index.js', { me: { _id: 'u1', role: 'keeper' }, call });
  try { pe.onLoad({}); pe.onShow(); } catch (e) { console.log('ERR', e.message); } await flush();
  ok(pe.data.segK === true, '三 库管在提货页：分段条开');
  nav.length = 0; pe.goSeg(); ok(nav.length === 1 && nav[0][0] === 'switchTab' && nav[0][1] === '/pages/add/index', '三 提货→入库：switchTab 到入库页（' + JSON.stringify(nav) + '）');
  role('admin'); at('pages/planexport/index');
  const pe2 = mkPage('pages/planexport/index.js', { me: { _id: 'u2', role: 'admin' }, call });
  try { pe2.onLoad({}); pe2.onShow(); } catch (e) { console.log('ERR', e.message); } await flush();
  ok(pe2.data.segK === false, '三 运维在提货页：分段条不开');
  role('keeper'); at('pages/add/index');
  const ad = mkPage('pages/add/index.js', { me: { _id: 'u1', role: 'keeper' }, call });
  try { ad.onLoad({}); ad.onShow(); } catch (e) { console.log('ERR', e.message); } await flush();
  ok(ad.data.segK === true, '三 库管在入库页：分段条开');
  nav.length = 0; ad.goSeg(); ok(nav.length === 1 && nav[0][1] === '/pages/planexport/index', '三 入库→提货：干净时直接走（' + JSON.stringify(nav) + '）');
  // 有没存的改动：先问，不直接跳
  let asked = 0; globalThis.wx.showActionSheet = () => { asked++; };
  ad.__db = ad.__db || { dirty: true, key: 'add' }; ad.__db.dirty = true;
  nav.length = 0; ad.goSeg(); ok(nav.length === 0 && asked === 1, '三 入库页有没存的改动：先弹窗，不直接跳（跳 ' + nav.length + '、弹 ' + asked + '）');
  role('admin'); at('pages/add/index');
  const ad2 = mkPage('pages/add/index.js', { me: { _id: 'u2', role: 'admin' }, call });
  try { ad2.onLoad({}); ad2.onShow(); } catch (e) { console.log('ERR', e.message); } await flush();
  ok(ad2.data.segK === false, '三 运维在入库页：分段条不开');
  // 四、模板：两页都挂了分段条，提货在前、入库在后
  const pw = fs.readFileSync(path.join(root, 'pages/planexport/index.wxml'), 'utf8'), aw = fs.readFileSync(path.join(root, 'pages/add/index.wxml'), 'utf8');
  // 2026-10-25 合入问112：todaycard 多了 greet 属性（问候行），正则允许其在 wx:if 与 seg 之间，其余判定不变
  // 提货页分段条已改为 todaycard 组件：seg=['提货','入库']、on=0（提货亮）、bind:seg=goSeg（入库可点）
  ok(/<todaycard wx:if="\{\{segK\}\}"(?: greet="\{\{greet\}\}")? seg="\{\{\['提货', '入库'\]\}\}" on="\{\{0\}\}"[^>]*bind:seg="goSeg"/.test(pw), '四 提货页分段条：提货亮、入库可点');
  // 10-09 照定稿 送用户-库管出入库A：入库页分段条同提货页改为 todaycard 组件，on=1（入库亮）
  ok(/<todaycard wx:if="\{\{segK\}\}"(?: greet="\{\{greet\}\}")? seg="\{\{\['提货', '入库'\]\}\}" on="\{\{1\}\}"[^>]*bind:seg="goSeg"/.test(aw), '四 入库页分段条：入库亮、提货可点（todaycard）');
  // 五、落点：提货申请单待导出／出库单待确认→提货页；到货通知单待导出→入库页当场开
  const TN = fs.readFileSync(path.join(root, 'utils/todonav.js'), 'utf8');
  ok(/planexport:\s*'\/pages\/planexport\/index'/.test(TN), '五 待办 planexport 组仍落提货页');
  ok(/ds\.go === 'arrival'\) \{ this\.goArrival/.test(fs.readFileSync(path.join(root, 'pages/add/index.js'), 'utf8')), '五 到货通知单待导出由入库页当场接');
  if (MUT) process.exit(bad ? 1 : 0);
  // 自己 spawn 五次变异
  let red = 0;
  for (const k of Object.keys(MUTS)) { const r = spawnSync('node', [__filename], { env: Object.assign({}, process.env, { MUT: k }) }); const r2 = r.status; ok(r2 !== 0, '变异 ' + k + (r2 !== 0 ? ' 变红' : ' 没红（演练拦不住）')); if (r2 !== 0) red++; }
  console.log(bad ? '【d724】❌ 有红' : '【d724】✅ 全过');
  process.exit(bad ? 1 : 0);
})();
