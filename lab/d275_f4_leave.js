// d275 · F4 离开拦截动态核（2026-09-24 第 1-2 批，代码）：底栏切页签先问当前页 canLeave、页面选完再切；
// 提计划页有没存的改动 → 弹「保存草稿 / 放弃」，保存草稿真存了、放弃真删了；外壳页挂着模块时转给模块
const path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const ME = { _id: 'u-s', _openid: 'o-s', role: 'sales', status: 'active', name: '业务甲', company: '山西建投物资贸易有限公司', phoneVerified: true };
(async () => {
  console.log('\n【d275】F4 离开拦截');
  // ① 底栏：当前页 canLeave 返回 false → 先不切；回调里再切
  const tb = mkPage('custom-tab-bar/index.js', { call: async () => ({}) });
  const M = tb.methods || {};
  const navs = [];
  wx.switchTab = o => navs.push('switchTab:' + o.url); wx.reLaunch = o => navs.push('reLaunch:' + o.url);
  tb.data.list = [{ path: '/pages/plan/index' }, { path: '/pages/stock/index' }]; tb.data.selected = 0;
  let later = null;
  global.getCurrentPages = () => [{ route: 'pages/plan/index', canLeave: done => { later = done; return false; } }];
  Object.keys(M).forEach(k => { if (typeof M[k] === 'function' && !tb[k]) tb[k] = M[k]; });
  tb.onTap({ currentTarget: { dataset: { i: 1 } } });
  ok(navs.length === 0 && typeof later === 'function', '底栏：当前页 canLeave 回 false，先不切（等他选）');
  later(); await flush();
  ok(navs.length === 1, '底栏：页面选完调回调，才切过去（' + navs.join(' | ') + '）');
  navs.length = 0; global.getCurrentPages = () => [{ route: 'pages/plan/index', canLeave: () => true }];
  tb.onTap({ currentTarget: { dataset: { i: 1 } } });
  ok(navs.length === 1, '底栏：没改动（canLeave 回 true）照常切');

  // ② 提计划页：动手改了 → canLeave 弹「保存草稿 / 放弃」
  wx._store = {};
  let sheet = null; wx.showActionSheet = o => { sheet = o; };
  const pg = mkPage('pages/plan/index.js', { call: async () => ({}), me: ME });
  pg.onLoad({}); pg.onShow && pg.onShow(); await flush();
  pg.setData({ cars: [{ plate: '晋测A0009', rows: [{ spec: 'Φ12×12', pieces: 3 }] }], carCount: 1 });
  let went = 0;
  ok(pg.canLeave(() => went++) === false && sheet && sheet.itemList.join('/') === '保存草稿/放弃', '提计划：有没存的改动，canLeave 回 false 并弹「保存草稿 / 放弃」');
  sheet.success({ tapIndex: 0 }); await flush();
  ok(went === 1 && Object.keys(wx._store).some(k => /^draft_plan_/.test(k)), '选「保存草稿」：存了草稿再走');
  ok(pg.canLeave(() => went++) === true, '存好以后再切：不再问');
  pg.setData({ carCount: 2 });
  pg.canLeave(() => went++); sheet.success({ tapIndex: 1 }); await flush();
  ok(went === 2 && !Object.keys(wx._store).some(k => /^draft_plan_/.test(k)), '选「放弃」：草稿删掉再走');
  // ②b 切出去又回来（onShow 再跑一遍，程序会重写进页默认值）：不算动手改——条还在、切页签不问
  wx._store = {};
  const p1 = mkPage('pages/plan/index.js', { call: async () => ({}), me: ME });
  p1.onLoad({}); p1.onShow && p1.onShow(); await flush();
  p1.setData({ cars: [{ plate: '晋测A0010', rows: [{ spec: 'Φ12×12', pieces: 3 }] }], carCount: 1 }); p1.onHide && p1.onHide(); await flush();
  const p2 = mkPage('pages/plan/index.js', { call: async () => ({}), me: ME });
  p2.onLoad({}); p2.onShow && p2.onShow(); await flush();
  p2.onHide && p2.onHide(); p2.onShow && p2.onShow(); await flush();
  sheet = null;
  ok(!!p2.data.draftBar && p2.canLeave(() => {}) === true && !sheet, '恢复后切出去又回来：恢复条还在，切页签不问（进页默认值不算动手改）');
  // ③ 外壳页挂模块：canLeave 转给模块
  const slothost = require('../miniprogram/utils/slothost.js');
  const cfg = slothost({ data: {} }, '/pages/add/index', {});
  let asked = 0;
  const host = Object.assign({}, cfg, { _mod: 'pg-plan', selectComponent: () => ({ canLeave: done => { asked++; return false; } }) });
  ok(cfg.canLeave.call(host, () => {}) === false && asked === 1, '外壳页挂着模块：canLeave 转给模块');
  console.log(bad ? '\n❌ d275 有 ' + bad + ' 处不对' : '\n✅ d275 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
