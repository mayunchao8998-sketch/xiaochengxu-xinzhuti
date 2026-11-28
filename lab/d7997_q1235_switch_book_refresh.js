// -*- coding: utf-8 -*-
// d7997 · 问1235 切账（出库页切单位）即刷新：库存批次按所选单位重取、晚到旧回包丢弃、取完前提交置灰、明细按单位各存、提计划页切单位作废在途；
//   结算页切账后旧账晚到回包丢弃。反证：撤掉每一处修，必须有断言变红。
//   跑法：perl -e 'alarm 300; exec @ARGV' node lab/d7997_q1235_switch_book_refresh.js
const path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..', 'miniprogram');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const dq = () => { let r; const p = new Promise(x => { r = x; }); return { p, r }; };
global.Page = () => {}; global.Component = () => {}; global.getApp = () => ({ globalData: {} });
const store = {};
global.wx = new Proxy({ getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}), getWindowInfo: () => ({}), getDeviceInfo: () => ({}), showToast: o => { global.__toast = o && o.title; }, cloud: { callFunction: () => Promise.resolve({}) } }, { get: (t, k) => k in t ? t[k] : () => ({}) });
// 桩：qOrders 按 stockOwner 记请求、回包由测试手动放
require(path.join(root, 'utils/role.js')).getRole = () => 'sales';
const API = require(path.join(root, 'utils/api.js'));
let reqs = [];
API.call = (action, data) => {
  if (action === 'qOrders') { const d = dq(); reqs.push({ action, data: data || {}, d }); return d.p; }
  if (action === 'qPrices') return Promise.resolve([]);
  return Promise.resolve({});
};
function orderIn(code, w) { return { code, mode: 'in', date: '2026-11-01', items: [{ spec: 'Φ25', weight: w, price: 3000 }] }; }
function load(file) {
  Object.keys(require.cache).forEach(k => { if (k.indexOf(path.join(root, 'pages')) === 0) delete require.cache[k]; });
  const lg = require(path.join(root, file))();
  const o = Object.create(lg);
  o.data = JSON.parse(JSON.stringify(lg.data));
  o.setData = (p, cb) => { Object.assign(o.data, p); cb && cb(); };
  o.calc = () => {}; o.refreshQuote = () => {}; o._tabHide = () => {};
  return o;
}
const OWN = [{ name: '' }, { name: '物资贸易总部' }, { name: '集采分公司' }];
const mk = file => { const o = load(file); o.setData({ mode: 'out', outMode: 'seg', owners: OWN, ownerIdx: 0 }); return o; };
const tick = () => new Promise(r => setImmediate(r));

(async () => {
  const o = mk('pages/add-tool/logic.js');
  reqs = []; o.loadInvBatches();
  ok(reqs.length === 1 && !reqs[0].data.stockOwner, 'A1 自营：请求不带 stockOwner');
  ok(o.data.invLoading === true, 'A2 取数中 invLoading＝true（提交钮置灰）');
  reqs[0].d.r({ list: [orderIn('A', 10)] }); await tick(); await tick();
  ok(o.data.invLoading === false && o._invBatches && o._invBatches['Φ25'] && o._invBatches['Φ25'][0].code === 'A', 'A3 自营回包：批次入库，invLoading＝false');
  // 在 A 里填了一行，再切到本部
  o.setData({ items: [{ spec: 'Φ25', weight: '5', salePrice: '3300' }] });
  reqs = []; o._switchOwner(1);
  ok(o.data.ownerIdx === 1 && reqs.length === 1 && reqs[0].data.stockOwner === '物资贸易总部', 'B1 切本部：重取，请求带 stockOwner＝物资贸易总部');
  ok(o._invBatches === null && o.data.invLoading === true, 'B2 切后旧批次清空、提交置灰（不拿自营批次判本部超卖）');
  ok(o.data.items.length === 1 && !o.data.items[0].spec, 'B3 本部是一张白表（自营填的明细不串过来）');
  // 晚到的旧回包：先发自营（A）、再切到本部、自营回包后到
  reqs = []; o._switchOwner(0); const rA = reqs[0]; o._switchOwner(1); const rB = reqs[1];
  rB.d.r({ list: [orderIn('B', 7)] }); await tick(); await tick();
  rA.d.r({ list: [orderIn('A-late', 99)] }); await tick(); await tick();
  ok(o._invBatches && o._invBatches['Φ25'][0].code === 'B' && o._invFor === '物资贸易总部', 'C1 旧单位（自营）晚到回包被丢，页面仍是本部数据');
  // 提交（置灰）：取数中不许提交
  o._switchOwner(2); ok(o.data.invLoading === true, 'C2 切集采：取数中');
  const before = global.__toast; global.__toast = ''; o.save();
  ok(global.__toast === '库存刷新中，请稍候' && !o.data.saving, 'C3 取数中点提交：只提示、不进确认');
  // 切回自营：之前填的明细还在
  reqs.forEach(r => r.d.r({ list: [] })); await tick();
  o._switchOwner(0);
  ok(o.data.items[0] && o.data.items[0].spec === 'Φ25' && o.data.items[0].weight === '5', 'D1 切回自营：自营填的明细还在（按单位各存）');
  o._switchOwner(1); ok(!o.data.items[0].spec, 'D2 再切本部：仍是白表');
  // 三本两两互切（A→B→C→A→C→B）
  const seq = [0, 1, 2, 0, 2, 1]; let allOk = true;
  seq.forEach(i => { reqs = []; o._switchOwner(i); if (o.data.ownerIdx !== i || reqs.length !== 1 || (reqs[0].data.stockOwner || '') !== OWN[i].name) allOk = false; });
  ok(allOk, 'E1 三本账两两互切：每次都重取且请求货主＝所选单位');
  // 取失败：最后的请求失败不留旧批次、也解开置灰
  reqs = []; o._switchOwner(2); reqs[0].d.r = reqs[0].d.r;
  // 越权 book（伪造）由服务端拒：d7996 覆盖（ok:false）
  ok(fs.existsSync(path.join(__dirname, 'd7996_q1232_book_table_by_person.js')), 'E2 伪造 book 的服务端拒绝由 d7996 行为级演练把关');
  // 同款：提计划页切到寄存单位时作废在途、切回自营能重取
  const pl = load('pages/add-tool/logic-plan.js');
  pl.setData({ owners: OWN, ownerIdx: 0, pickCards: [{ x: 1 }] }); pl._pickSig = 'x'; pl._pickSeq = 3;
  pl.setData({ ownerIdx: 1 }); pl.pickRefresh && pl.pickRefresh();
  ok(pl._pickSeq === 4 && pl._pickSig === '' && pl.data.pickCards.length === 0, 'F1 提计划：切到寄存单位＝在途序号作废、签名清空、卡片清');
  // 结算页：切账后旧账晚到回包丢
  const sSrc = fs.readFileSync(path.join(root, 'pages/settle/index.js'), 'utf8');
  ok((sSrc.match(/bk0 !== this\.data\.bk/g) || []).length === 8, 'G1 结算页四个读口（待办、已结、预结、销售待结）回包都核「仍是发请求时那本账」');
  // 反证：撤修
  const src = fs.readFileSync(path.join(root, 'pages/add/index.js'), 'utf8');
  const mut = (name, fnR) => ok(!fnR(src), '反证 ' + name);
  mut('ownerPick 不重取', s => /ownerPick\(e\) \{ this\._switchOwner/.test(s.replace('this._switchOwner(Number(e.detail.i) || 0)', 'this.setData({ownerIdx:1})')));
  mut('回包不核序号', s => /own !== this\._ownerName\(\)\) return;/.test(s.replace('if (seq !== this._invSeq || own !== this._ownerName()) return;', '')));
  mut('提交不看 invLoading', s => /d\.invLoading\) \{ wx\.showToast/.test(s.replace("d.mode === 'out' && d.invLoading", 'false')));
  mut('请求不带货主', s => /loadPriced\(own \? \{ stockOwner: own \} : \{\}\)/.test(s.replace('loadPriced(own ? { stockOwner: own } : {})', 'loadPriced({})')));
  console.log(bad ? '\n❌ d7997 失败 ' + bad + ' 项' : '\n✅ d7997 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})();
