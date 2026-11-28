// 演练七十一 · 2026-09-17：页面上连着提交两次（真页面代码 + 真云函数）
// 起因：计划页提交成功后 submitting 一直是 true，按钮停在「提交中…」，
// 客户提第二张、业务经理在计划池「修改后提交」下一张都点不动。只测服务端的演练看不见这种前端卡死。
const { load, S, as } = require('./load');
const seedstock = require('./seedstock');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

let CUR = 'o-g';
const store = {};
Object.assign(globalThis.wx, {
  getStorageSync: k => (k in store ? store[k] : ''),
  setStorageSync: (k, v) => { store[k] = v; },
  removeStorageSync: k => { delete store[k]; },
  showModal: o => { o && o.success && o.success({ confirm: true, content: '改价' }); },
  requestSubscribeMessage: o => { o && o.success && o.success({}); },
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, boundingClientRect: () => q, exec: cb => cb && cb([]) }; return q; },
  pageScrollTo() {}, vibrateShort() {}, createAnimation: () => ({ opacity() { return this; }, step() { return this; }, export() { return {}; } })
});
const realCall = (a, d) => { as(CUR); return api.main(Object.assign({ action: a }, d || {})).then(r => r.ok ? r.data : Promise.reject(new Error(r.msg))); };

function seed() {
  // 问1081：load.js 给客户补的默认单位是「物资贸易总部」（寄存单位），问1004-74 起客户按所属寄存单位取账、落到本部账（本演练只种了自营库存）；显式写自营单位，测的仍是连提两张,（下面 users 第一行）
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '立昂采购', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司', orgUnit: '贸易分公司' },
    { _id: 's', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active' },
    { _id: 'b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' }];
  S.orders = [seedstock.order()]; S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.config = [];
  S.prices = [{ _id: 'pr', date: '2026-09-01', spread: 103, items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }] }];
}
function fill(pg, w, price) {
  pg.setData({
    mode: 'single', carCount: 1, salesManager: '杨晓锋', projectName: '立昂二期', addrRegion: ['山西省', '运城市', '闻喜县'],
    cars: [{ prov: '晋', plateBody: 'LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234',
      rows: [{ ok: true, cat: '螺纹钢', dia: 14, lengthM: 9, spec: 'Φ14×9000', pieces: 9, weight: w, quotePrice: price }] }]
  });
}

(async () => {
  console.log('\n【d71】页面上连着提交两次');
  seed();
  console.log('\n══ 客户：提完一张，接着再提一张 ══');
  CUR = 'o-g'; store.user_role = 'guest';
  const pg = mkPage('pages/plan/index.js', { call: realCall, askNotice: async () => true, alert: (t, e) => console.log('    弹窗：' + t + ' ' + (e && e.message)) });
  pg.onLoad({}); pg.onShow(); await wait(30);
  fill(pg, 23.427, 3250); pg.submit(); await wait(50); if (pg.data.summaryShow) { pg.confirmSummary(); await wait(50); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
  ok(S.plans.length === 1, '第一张提交成功');
  ok(pg.data.submitting === false, '提交完按钮恢复（submitting=' + pg.data.submitting + '）');
  fill(pg, 25.1, 3260); pg.submit(); await wait(50); if (pg.data.summaryShow) { pg.confirmSummary(); await wait(50); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
  ok(S.plans.length === 2, '第二张也能提交（现有 ' + S.plans.length + ' 张）');
  ok(pg.data.submitting === false, '第二张提交完按钮也恢复');

  console.log('\n══ 业务经理：计划池里「修改后提交」连着处理两张 ══');
  CUR = 'o-s'; store.user_role = 'sales';
  const sp = mkPage('pages/plan/index.js', { call: realCall, askNotice: async () => true, alert: (t, e) => console.log('    弹窗：' + t + ' ' + (e && e.message)) });
  sp.onLoad({ pool: '1' }); sp.onShow(); await wait(30);
  for (const p of S.plans.slice()) {
    sp.setData({ editPlanId: p._id, editMode: 'confirm', editCode: p.schemeCode || '', customerName: p.customerName || '山西立昂钢铁有限公司' });
    fill(sp, p.totalWeight, 3300);
    sp.submit(); await wait(50); if (sp.data.summaryShow) { sp.confirmSummary(); await wait(50); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
    ok(S.plans.find(x => x._id === p._id).status === 'pending', '确认 ' + p.totalWeight + ' 吨那张 → 已送领导（按钮 submitting=' + sp.data.submitting + '）');
  }

  console.log('\n══ 业务经理：计划页「认领」连着认两张 ══');
  CUR = 'o-g'; store.user_role = 'guest';
  fill(pg, 26.2, 3270); pg.submit(); await wait(50); if (pg.data.summaryShow) { pg.confirmSummary(); await wait(50); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
  fill(pg, 27.3, 3280); pg.submit(); await wait(50); if (pg.data.summaryShow) { pg.confirmSummary(); await wait(50); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
  const pool = S.plans.filter(p => p.status === 'customer_submitted').map(p => p._id);
  ok(pool.length === 2, '客户又提了两张待认领');
  CUR = 'o-s'; store.user_role = 'sales';
  const sl = mkPage('pages/salesplan/index.js', { call: realCall, askNotice: async () => true, alert: (t, e) => console.log('    弹窗：' + t + ' ' + (e && e.message)) });
  sl.onLoad({}); sl.onShow(); await wait(80);
  for (const id of pool) {
    sl.claim({ currentTarget: { dataset: { id } } }); await wait(80);
    ok(S.plans.find(x => x._id === id).status === 'pending', '认领 → 已送领导（busyId=' + JSON.stringify(sl.data.busyId) + '）');
  }

  console.log('\n══ 领导：审批页连着批两张 ══');
  CUR = 'o-b'; store.user_role = 'boss';
  const ap = mkPage('pages/planapprove/logic.js', { call: realCall, askNotice: async () => true, alert: (t, e) => console.log('    弹窗：' + t + ' ' + (e && e.message)) });
  if (ap.onLoad) ap.onLoad({}); ap.onShow(); await wait(120);
  const n0 = S.plans.filter(p => p.status === 'pending').length;
  for (let k = 0; k < 2; k++) {
    ap.approve({ currentTarget: { dataset: { p: 0 } } }); await wait(150);
  }
  const n1 = S.plans.filter(p => p.status === 'pending').length;
  ok(n0 - n1 === 2, '连批两张都落地（待审 ' + n0 + ' → ' + n1 + '，busyId=' + JSON.stringify(ap.data.busyId) + '）');

  // 2026-09-18 x_tapfuzz 抓到：改单页在单据还没 load 回来时有人动输入框，buildChanges 里
  // o=this._origin 为 undefined、o['truck'] 直接崩。守一道——数据没到、先操作也不许崩。
  console.log('\n══ 改单页：单据还没 load 就动输入 / 提交，不许崩 ══');
  CUR = 'o-g'; store.user_role = 'sales';
  const rq = mkPage('pages/request/index.js', { call: realCall, alert: () => {}, modal: () => {} });
  let crashed = false;
  try {
    rq.setData({ id: 'X', type: 'edit', ready: true, isIn: false,
      f: { truck: '晋A1', ticketNo: '', party: '', driver: '', warehouse: '', date: '', opTime: '', remark: '' },
      items: [], m: null });
    // _origin 故意不设（模拟 load 还没回来）
    if (rq.refreshSum) rq.refreshSum();
    if (rq.onField) rq.onField({ currentTarget: { dataset: { field: 'truck' } }, detail: { value: '晋B2' } });
    if (rq.submit) rq.submit();
  } catch (e) { crashed = true; console.log('    崩了：' + e.message); }
  await wait(20);
  ok(!crashed, '单据未加载时动输入/提交，页面不崩');

  console.log(bad === 0 ? '\n✅ d71 全部通过' : ('\n❌ d71 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
