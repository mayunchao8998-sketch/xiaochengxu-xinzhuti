// d294 · 2026-09-24 云会话代码：第 7 批 F3 提计划页核对摘要（演练断言第 7 批 F3：客户提计划点主按钮先出摘要；其余节点不出）
require('./clock_after_launch');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
let CUR = 'o-g';
const store = {};
Object.assign(globalThis.wx, {
  getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  showModal: o => { o && o.success && o.success({ confirm: true, content: '演练' }); },
  requestSubscribeMessage: o => { o && o.success && o.success({}); },
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, boundingClientRect: () => q, exec: cb => cb && cb([]) }; return q; },
  pageScrollTo() {}, vibrateShort() {}
});
const calls = [];
const realCall = (a, d) => { calls.push(a); as(CUR); return api.main(Object.assign({ action: a }, d || {})).then(r => r.ok ? r.data : Promise.reject(new Error(r.msg))); };
const H = { call: realCall, askNotice: async () => true, alert: () => {} };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [{ _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: '山西测试甲钢铁有限公司', orgUnit: '贸易分公司' },   // 问1081：load.js 给客户补的默认单位是「物资贸易总部」（寄存单位），问1004-74 起客户提计划落本部账、本演练只种了自营库存；显式写自营单位
   
    { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active' }];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, settleStatus: 'none', party: '山西建龙实业', items: [{ spec: 'Φ16×9000', grade: 'HRB400E', pieces: 40, weight: 100 }], totalWeight: 100, logs: [] }];
  S.prices = [{ _id: 'D2026-09-19', date: '2026-09-19', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3100 }] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.config = [];
}
const row = (p, w) => ({ ok: true, cat: '螺纹钢', dia: 16, lengthM: 9, spec: 'Φ16×9000', pieces: p, weight: w, quotePrice: 3350 });

(async () => {
  console.log('\n【d294】提计划 · 核对摘要');
  seed();
  store.user_role = 'guest'; CUR = 'o-g';
  as('o-g'); store.me = (await api.main({ action: 'me' })).data.user;
  const pg = mkPage('pages/plan/index.js', Object.assign({ me: store.me }, H));
  pg.onLoad({}); pg.onShow(); await wait(30);
  pg.setData({ mode: 'single', carCount: 1, salesManager: '业务甲', projectName: '测试三期', planDate: '2026-09-26', addrRegion: ['山西省', '运城市', '闻喜县'],
    cars: [{ prov: '晋', plateBody: 'M12345', driver: '新司机', driverPhone: '13800001234', driverIdNo: '000000199001010011', rows: [row(4, 10), row(2, 5)] }] });
  calls.length = 0;
  pg.submit(); await wait(60);
  const sm = pg.data.summary || {};
  const js = JSON.stringify(sm);
  ok(pg.data.summaryShow && calls.indexOf('submitPlan') < 0, '点「提交计划」：先出摘要，0 次调 submitPlan');
  ok(sm.owner === '山西测试甲钢铁有限公司' && sm.planDate === '2026-09-26' && sm.project === '测试三期' && sm.total === '15.000', '摘要：货主全称、计划时间、项目、合计 15 吨');
  ok(sm.trucks[0].truck === '晋M12345' && /138\*+1234/.test(js) && !/13800001234|000000199001010011/.test(js), '车卡：车牌，电话、证件号打码（客户侧）');
  ok(sm.trucks[0].rows.length === 1 && sm.trucks[0].rows[0].merged === '2 行合并' && sm.trucks[0].rows[0].pieces === 6, '同规格同价两行合成一行「2 行合并」');
  ok(sm.trucks[0].tags.join() === '新车' && !/请核对|请仔细|请确认以下/.test(js), '本公司没用过的车「新车」；没有说明句');
  pg.backToEdit(); await wait(10);
  ok(!pg.data.summaryShow && pg.data.cars[0].rows.length === 2 && pg.data.projectName === '测试三期', '「返回修改」：内容都在');
  pg.submit(); await wait(60);
  pg.confirmSummary(); pg.confirmSummary(); await wait(80);
  ok(calls.filter(a => a === 'submitPlan').length === 1 && S.plans.length === 1, '「确认提交」：只交一次');

  console.log('\n其余节点不出摘要');
  const p0 = S.plans[0];
  as('o-s'); await api.main({ action: 'claimPlan', id: p0._id }).catch(() => {});
  pg.setData({ okDone: false, editPlanId: p0._id, editMode: 'mine', editCode: p0.schemeCode, salesManager: '业务甲', projectName: '测试三期', addrRegion: ['山西省', '运城市', '闻喜县'], cars: [{ prov: '晋', plateBody: 'M12345', driver: '新司机', driverPhone: '13800001234', driverIdNo: '000000199001010011', rows: [row(4, 10)] }] });
  calls.length = 0; pg.submit(); await wait(80);
  ok(!pg.data.summaryShow && calls.indexOf('updateMyPlan') >= 0, '改自己的计划（保存修改）：不出摘要，直接交');

  console.log(bad ? '\n❌ d294 有 ' + bad + ' 处不对' : '\n✅ d294 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
