// d57 · 流水页「导出销售单」：没开的单带去计划单页开（2026-09-11 马超：「流水这个页面无法开销售单，但是在计划这个页面能开」）
// 用真本页面 + 桩走一遍屏上那条路（selfcheck §0.5：修好的标准是那块屏）
const path = require('path');
console.log('读的根路径：' + path.join(__dirname, '..'));
const { mkPage } = require('./mpload');

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const tick = () => new Promise(r => setTimeout(r, 0));

let ROLE = 'sales', modal = null, nav = '', scrolled = '', toast = '';
// 本地存储桩：角色照旧从这儿读，别的键各存各的（提货页定位单号 2026-09-18 起走这条）
const store = {};
wx.getStorageSync = function (k) { return k === 'planexportFocus' ? (store[k] || '') : ROLE; };
wx.setStorageSync = function (k, v) { store[k] = v; };
wx.removeStorageSync = function (k) { delete store[k]; };
wx.showModal = function (o) { modal = o; };
wx.navigateTo = function (o) { nav = o.url; };
wx.switchTab = function (o) { nav = o.url; };
wx.pageScrollTo = function (o) { scrolled = o.selector; };
wx.showToast = function (o) { toast = o.title; };

const outOrder = { _id: 'o22', mode: 'out', code: 'SJTH-202609-022', truck: '晋LC4355', date: '2026-09-11',
  party: '山西立昂钢铁有限公司', planCode: 'JH-202609-014', saleSettleStatus: 'none', payStatus: 'paid',
  items: [{ spec: 'Φ20×9000', weight: 7.668 }], totalWeight: 26.78 };
const directOrder = { _id: 'd1', mode: 'direct', code: 'SJTH-202609-099', truck: '', date: '2026-09-11',
  party: '某项目公司', saleSettleStatus: 'settled', saleCode: 'XS-202609-099', payStatus: 'paid',
  items: [{ spec: 'Φ12×9000', weight: 10 }], totalWeight: 10 };

function openSheet(page, o) {
  page.setData({ list: [{ _id: o._id, _raw: o }] });
  page.tapItem({ currentTarget: { dataset: { id: o._id } } });
  return page.data.sheet;
}

(async () => {
  console.log('\n【d57】流水页导出销售单 → 去开单');
  const handlers = { call: async () => [], loadPriced: async () => ({ orders: [], prices: [] }) };

  console.log('\n══ ① 业务经理点没开的单：弹「去开单」，确认后带 oid 去计划单页 ══');
  const list = mkPage('pages/list/index.js', handlers);
  try { list.onShow && list.onShow(); } catch (e) { /* 桩缺的 wx 能力不管 */ }

  // 2026-09-18 x_tapfuzz 抓到：加载失败时错误处理器里读的是 this.data.rows（不存在），
  // 结果任何一次网络失败错误处理器自己崩、用户永远看不到「加载失败」。守一道。
  {
    const failList = mkPage('pages/list/index.js', { call: async () => { throw new Error('网络不通'); }, loadPriced: async () => { throw new Error('x'); } });
    failList.setData({ view: 'flow' });
    let crashed = false;
    try { await new Promise(r => failList.loadMore(r)); } catch (e) { crashed = true; }
    ok(!crashed && /加载失败/.test(String(failList.data.error || '')), '流水加载失败时给出错提示、不崩（错误处理器不再读不存在的 rows）');
  }
  const sh = openSheet(list, outOrder);
  ok(sh && !sh.isBuy && !sh.saleSettled, '弹层按销售单、未开');
  modal = null; nav = '';
  list.exportSaleBill();
  ok(modal && modal.confirmText === '去开单', '弹窗按钮「去开单」　得 ' + (modal && modal.confirmText));
  ok(modal && String(modal.confirmText).length <= 4 && String(modal.cancelText || '').length <= 4, '弹窗按钮不超 4 字（真机限制）');
  modal && modal.success && modal.success({ confirm: true });
  // 2026-09-18 提货页成了 tabBar 页：switchTab 带不了参数，定位单号改走本地钥匙 planexportFocus
  // 2026-09-24 C2 口径审核 2（R12）：业务经理的「提货」不是页签——进非页签工具页 pickup-tool（带 from=list，返回落回流水），不 switchTab 别人的页签
  ok(nav === '/pages/pickup-tool/index?from=list', '跳到提货开单工具页（非页签，带 from=list）　得 ' + nav);
  ok(store.planexportFocus === 'o22', '要定位的单号落在本地　得 ' + store.planexportFocus);

  console.log('\n══ ② 库管点：只提示，不跳 ══');
  ROLE = 'keeper'; modal = null; nav = '';
  list.exportSaleBill();
  ok(modal && modal.showCancel === false && !nav, '只给「知道了」、不跳页');

  console.log('\n══ ③ 直发单：按销售单显示，可导销售单，无提货申请单 ══');
  ROLE = 'sales';
  const ds = openSheet(list, directOrder);
  ok(ds && ds.isBuy === false, '直发不再被当成入库');
  ok(ds && ds.saleSettled === true, '直发落地即已结算，可导');
  ok(ds && !(ds.chain || []).some(c => /提货单/.test(c.t)), '直发链路里没有「提货单·未导出」');
  ok(ds && (ds.chain || []).some(c => /^直发/.test(c.t)), '直发链路第一环写「直发 单号」');
  modal = null;
  let sheetShown = false;
  const oldSheet = wx.showActionSheet;
  wx.showActionSheet = function () { sheetShown = true; };
  list.exportSaleBill();
  ok(sheetShown && !modal, '直发点导出销售单直接出格式选单');
  wx.showActionSheet = oldSheet;

  console.log('\n══ ④ 计划单页收到 oid：加载完滚到那张卡 ══');
  const peHandlers = {
    call: async (act, p) => (act === 'qPlans' && p && p.status === 'approved')
      ? [{ _id: 'p14', orderId: 'o22', schemeCode: 'JH-202609-014', code: 'SJTH-202609-022', cars: [], rows: [] }]
      : [],
    loadPriced: async () => ({ orders: [], prices: [] })
  };
  // 2026-09-24 C2 R12：业务经理的提货开单进非页签工具页 pickup-tool（同一份 planexport 逻辑）；planexport 槽对业务经理挂的是「计划」模块
  const pe = mkPage('pages/pickup-tool/index.js', peHandlers);
  pe.selectComponent = pe.selectComponent || function () { return null; };
  scrolled = ''; toast = '';
  pe.onLoad({ oid: 'o22' });
  try { pe.onShow(); } catch (e) { /* live.start 等桩缺的不管 */ }
  for (let i = 0; i < 5; i++) await tick();
  ok(scrolled === '#pc-o22', '滚到 #pc-o22　得 ' + (scrolled || '（没滚）'));
  const pe2 = mkPage('pages/pickup-tool/index.js', peHandlers);
  pe2.selectComponent = pe2.selectComponent || function () { return null; };
  scrolled = ''; toast = '';
  pe2.onLoad({ oid: 'nope' });
  try { pe2.onShow(); } catch (e) { /* 同上 */ }
  for (let i = 0; i < 5; i++) await tick();
  ok(!scrolled && /不在待开/.test(toast), '找不到那张：提示、不乱滚　得 ' + toast);

  const fs = require('fs');
  const w = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'planexport', 'index.wxml'), 'utf8');
  // 2026-09-19：待办卡定位把命中卡外层包了一层 .todofocus-wrap（避开卡自带 ::after 撞车），
  // 锚点 id 随之移到包裹层，与 wx:for="{{list}}" 同标签；滚 #pc-<oid> 仍命中（focusCard 不变）。
  ok(/id="pc-\{\{p\.orderId\}\}" wx:for="\{\{list\}\}"/.test(w), '计划单卡片带锚点 id（在 .todofocus-wrap 包裹层上）');

  console.log(FAIL ? `\nd57 不通过：${FAIL} 项` : '\nd57 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
