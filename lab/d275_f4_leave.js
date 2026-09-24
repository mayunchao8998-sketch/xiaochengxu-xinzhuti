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
  let alertMsg = ''; wx.enableAlertBeforeUnload = o => { alertMsg = o.message; };
  pg.setData({ cars: [{ plate: '晋测A0009', rows: [{ spec: 'Φ12×12', pieces: 3 }] }], carCount: 1 });
  let went = 0;
  // 2026-09-24 返修 7（审核 5a-7）：字照规格原文
  ok(alertMsg === '这张申请还没提交，草稿会保存', '原生返回提醒照规格原文（' + alertMsg + '）');
  ok(pg.canLeave(() => went++) === false && sheet && sheet.itemList.join('/') === '保存草稿/继续编辑/放弃', '提计划：有没存的改动，canLeave 回 false 并弹「保存草稿 / 继续编辑 / 放弃」');
  sheet.success({ tapIndex: 1 }); await flush();
  ok(went === 0 && pg.canLeave(() => went++) === false, '选「继续编辑」：留在本页、不走、改动还算没存（再切照样问）');
  sheet.success({ tapIndex: 0 }); await flush();
  ok(went === 1 && Object.keys(wx._store).some(k => /^draft_plan_/.test(k)), '选「保存草稿」：存了草稿再走');
  ok(pg.canLeave(() => went++) === true, '存好以后再切：不再问');
  pg.setData({ carCount: 2 });
  pg.canLeave(() => went++); sheet.success({ tapIndex: 2 }); await flush();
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
  // ②c 返修 4（审核 5a-4）：从锁货入口进来 → 清掉 → 仍是锁货、日期仍是默认
  wx._store = {};
  getApp().globalData.planEdit = { lock: true };
  const p3 = mkPage('pages/plan/index.js', { call: async () => ({}), me: ME });
  p3.onLoad({}); p3.onShow && p3.onShow(); await flush();
  const d0 = p3.data.planDate;
  p3.setData({ planDate: '2030-01-01', cars: [{ plate: '晋测A0011', rows: [{ spec: 'Φ12×12', pieces: 3 }] }] });
  p3.draftClear(); await flush();
  ok(p3.data.lockMode === true && p3.data.planDate === d0 && !!d0, '锁货入口进来、清掉以后：仍是锁货、日期回默认（' + p3.data.lockMode + ' / ' + p3.data.planDate + '）');
  // ②d 返修 5（审核 5a-5）：改单申请草稿带 rev——单子被改过（rev 变了）就不恢复、不出恢复条
  wx._store = {};
  const docOf = rev => ({ _id: 'O9', rev: rev, mode: 'out', code: 'SJTH-T-9', date: '2026-09-20', party: '测试客户', items: [{ spec: 'Φ12×12', pieces: 3, weight: 1.2, salePrice: 3300 }] });
  let docRev = 3;
  const r1 = mkPage('pages/request/index.js', { call: async (a) => (a === 'qOrderDoc' ? { order: docOf(docRev) } : {}), me: ME });
  r1.onLoad({ id: 'O9', type: 'edit' }); await flush(); await flush();
  r1.setData({ reason: '吨数写错了要改' }); r1.saveDraft && r1.saveDraft(); await flush();
  const r2 = mkPage('pages/request/index.js', { call: async (a) => (a === 'qOrderDoc' ? { order: docOf(docRev) } : {}), me: ME });
  r2.onLoad({ id: 'O9', type: 'edit' }); await flush(); await flush();
  ok(!!r2.data.draftBar && r2.data.reason === '吨数写错了要改', '同一版的单：草稿照样恢复（' + r2.data.draftBar + '）');
  docRev = 4;
  const r3 = mkPage('pages/request/index.js', { call: async (a) => (a === 'qOrderDoc' ? { order: docOf(docRev) } : {}), me: ME });
  r3.onLoad({ id: 'O9', type: 'edit' }); await flush(); await flush();
  ok(!r3.data.draftBar && r3.data.reason !== '吨数写错了要改' && !Object.keys(wx._store).some(k => /req_edit_O9/.test(k)), '单子已被改过（rev 3 → 4）：不恢复旧底稿、恢复条不出、旧草稿删掉');
  // ②e 返修 6（审核 5a-6）：提货申请页草稿不存服务端下发的司机电话、证件号（打码值、全号）；手输的照存
  wx._store = {};
  const KM = { _id: 'u-k', _openid: 'o-k', role: 'keeper', status: 'active', name: '库管甲', phoneVerified: true };
  const plan = { _id: 'P1', rev: 2, status: 'approved', schemeCode: 'FA-T-1', customerName: '测试客户', items: [{ spec: 'Φ12×12', pieces: 3, weight: 1.2 }],
    carInfo: { truck: '晋测A0012', driver: '司机甲', driverPhone: '139****5678', driverIdNo: '140101199001011234' } };
  const pe = mkPage('pages/planexport/index.js', { call: async (a, d) => (a === 'qPlans' ? (d && d.status === 'approved' ? [plan] : []) : {}), me: KM });
  pe.onLoad && pe.onLoad({}); pe.onShow && pe.onShow(); await flush(); await flush();
  const li = pe.data.list || [];
  ok(li.length === 1 && (li[0].cars || [])[0] && li[0].cars[0].driverIdNo === '140101199001011234', '提货申请卡拿到服务端下发的车（证件号全号、电话打码）');
  const cars = JSON.parse(JSON.stringify(li[0].cars)); cars.push({ truck: '晋测A0013', driver: '司机乙', driverPhone: '13700001111', driverIdNo: '' });
  pe.setData({ 'list[0].cars': cars }); pe._markDirty('E', 0); pe.saveDraft();
  const pkd = JSON.stringify(Object.keys(wx._store).filter(k => /pickup/.test(k)).map(k => wx._store[k]));
  ok(/13700001111/.test(pkd) && !/140101199001011234/.test(pkd) && !/139\*\*\*\*5678/.test(pkd), '草稿里：手输的电话照存，服务端给的证件号全号、打码电话都没进本地');
  const pe2 = mkPage('pages/planexport/index.js', { call: async (a, d) => (a === 'qPlans' ? (d && d.status === 'approved' ? [plan] : []) : {}), me: KM });
  pe2.onLoad && pe2.onLoad({}); pe2.onShow && pe2.onShow(); await flush(); await flush();
  const c2 = ((pe2.data.list || [])[0] || {}).cars || [];
  ok(c2.length === 2 && c2[0].driverIdNo === '140101199001011234' && c2[1].driverPhone === '13700001111', '恢复：没存的格按服务端当前值补回，手输的接回来');
  // ②f 返修 8（审核 5a-8）：客户存货「改了重提」这一支不存草稿——也不开原生返回提醒、不标有改动
  wx._store = {};
  const GM = { _id: 'u-g', _openid: 'o-g', role: 'guest', status: 'active', name: '客户甲', company: '测试甲', phoneVerified: true };
  wx.setStorageSync('role', 'guest'); try { getApp().globalData.role = 'guest'; } catch (e) {}
  const cs = mkPage('pages/custstock/index.js', { call: async () => ({ jobs: [] }), me: GM, role: 'guest' });
  cs.onLoad({}); await flush();
  cs.setData({ jobs: [{ _id: 'J1', code: 'KH-T-1', status: 'rejected', direction: 'in', truck: '晋测A0014', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }] }] });
  alertMsg = ''; wx.pageScrollTo = () => {};
  cs.redo({ currentTarget: { dataset: { i: 0 } } }); await flush();
  cs.setData({ truck: '晋测A0015' }); await flush();
  ok(cs.data.redoOf === 'J1' && alertMsg === '' && cs.canLeave(() => {}) === true, '改了重提：填回来、再改一格——不开原生返回提醒、切页签不问（这一支不存草稿）');
  // ③ 外壳页挂模块：canLeave 转给模块
  const slothost = require('../miniprogram/utils/slothost.js');
  const cfg = slothost({ data: {} }, '/pages/add/index', {});
  let asked = 0;
  const host = Object.assign({}, cfg, { _mod: 'pg-plan', selectComponent: () => ({ canLeave: done => { asked++; return false; } }) });
  ok(cfg.canLeave.call(host, () => {}) === false && asked === 1, '外壳页挂着模块：canLeave 转给模块');
  console.log(bad ? '\n❌ d275 有 ' + bad + ' 处不对' : '\n✅ d275 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
