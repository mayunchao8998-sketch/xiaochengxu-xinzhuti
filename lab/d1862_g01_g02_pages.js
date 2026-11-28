// 2026-11-08 问770：详情页盈亏对照去掉保本价、最低能卖到，提计划页整张「价格底线」卡连同请求一并去掉；原 2／6／9～15 期望改为「不再出现」，判据只严不松。
// d1862 · 2026-10-15 G01/G02 页面层：详情页盈亏对照（g01Fill 派生文本、低于保本价提醒仍能批准）＋提计划页保本价卡（实时、低于只提醒、寄存货不可算、客户不请求）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
const SPEC = 'Φ20×12000';
const DAY = 86400000, ago = d => new Date(Date.now() - d * DAY + 8 * 3600000).toISOString().slice(0, 10);
function seed(plans, extraIn) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }
  ];
  const IN = (id, d, w, pr, x) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: ago(d), voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
  S.orders = [IN('A', 30, 40, 1000), IN('B', 20, 25, 900), IN('C', 10, 60, 1010)].concat(extraIn || []);
  S.prices = []; S.plans = plans; S.requests = []; S.counters = []; S.oplogs = [];
}
const plan = (id, pr) => ({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: ago(0), delivery: 'ship', freight: 12, payMode: 'prepay',
  rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 50, quotePrice: pr }], trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 50, quotePrice: pr }] }], totalWeight: 50, logs: [], createTime: new Date() });
function detailAs(who, q) {
  const me = S.users.find(u => u._openid === who);
  const pg = mkPage('pages/detail/index.js', { me: Object.assign({}, me),
    call: async (action, data) => { as(who); const r = await api.main(Object.assign({ action }, data || {})); if (!r.ok) { const er = new Error(r.msg); ['needLossConfirm', 'lossChanged', 'loss'].forEach(k => { if (r[k] !== undefined) er[k] = r[k]; }); throw er; } return r.data; },
    modal: o => { if (o.success) o.success({ confirm: true, content: '' }); }, alert() {} });
  global.wx.navigateBack = () => {}; global.wx.navigateTo = () => {}; global.wx.reLaunch = () => {};
  pg.okSign = () => {};
  const oc = pg.openActConfirm.bind(pg);
  pg.openActConfirm = (opt, done) => { oc(opt, done); pg.submitActConfirm(); };
  pg._role = me.role; pg.onLoad(q); pg._guest = me.role === 'guest';
  return pg;
}
const g01lab = pg => ((pg.data.plan.review.pl4 || {}).label || '') === '账面成本层，不是实物批次';
(async () => {
  console.log('\n【d1862】G01/G02 页面层');
  console.log('\n① 详情页盈亏对照');
  seed([plan('P1', 910)]);
  let pg = detailAs('o-b', { plan: 'P1' }); await pg.load(); await flush();
  let g = pg.data.plan && pg.data.plan.review && pg.data.plan.review.g01;
  ok(g && g.grossT === '−3,500' && g.fundT === '630' && g.afterT === '−4,130', '1 页面派生数格：毛利 −3,500、利息 630、扣后 −4,130（' + (g && [g.grossT, g.fundT, g.afterT]) + '）');
  ok(g && g.low === true && /账面亏 3,500 元/.test(g.alertText) && /整体亏 4,130 元/.test(g.alertText) && !/至少卖到|保本价/.test(g.alertText), '2 售价偏低提醒文案只剩账面亏、整体亏两个数，不带保本价、至少卖到（' + (g && g.alertText) + '）');
  ok(pg.data.planPri && pg.data.planPri.label === '批准', '3 提醒出现时主按钮仍是「批准」（不拦截）：' + (pg.data.planPri && pg.data.planPri.label));
  await pg.doPlanPrimary(); await flush();
  ok(S.plans[0].status === 'approved' || S.plans[0].status === 'locked', '4 在页面里点批准，低于保本价：弹「知道亏，照出」确认后批过（G08）：' + S.plans[0].status);
  seed([plan('X', 910)]); S.orders = S.orders.slice(0, 1);
  S.plans[0].rows[0].weight = 130; S.plans[0].trucks[0].rows[0].weight = 130; S.plans[0].totalWeight = 130;
  pg = detailAs('o-b', { plan: 'X' }); await pg.load(); await flush();
  g = pg.data.plan.review.g01;
  ok(g && g.ok === false && g.alertText === undefined && g.grossT === undefined, '5 不可算：页面没有任何派生数、没有提醒文案');
  const w = fs.readFileSync(path.join(MP, 'pages/detail/index.wxml'), 'utf8');
  ok((/wx:else>暂不可算<\/view>|g01na2/.test(w) || /g01na/.test(w)) && !/g01\.beText|g01\.minText|最低能卖到|data-k="be"/.test(w), '6 wxml 有「暂不可算」整块，没有保本价格、最低能卖到行');
  ok(/class="card g01"/.test(w) && /class="fixerr g01al"/.test(w) && /plan\.review\.pl4\.label/.test(w) && /账面成本层，不是实物批次/.test(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/planpl.js'), 'utf8')) && g01lab(pg), '7 标注「账面成本层，不是实物批次」由 pl4.label 在出处里展示');
  const g8 = x => !/<text class="g01[a-z]*">口径(?!对照<)|教你|请填/.test(x);   // 问1135：「口径对照」是问162-01 定稿的卡标题（不是说明灰字），其余口径开头的灰字照禁
  ok(g8(w) && !g8(w.replace('<text class="g01t">口径对照<', '<text class="g01t">口径说明<')), '8 没有说明性灰字（口径对照标题除外；反证：改成「口径说明」即变红）');

  console.log('\n② 提计划页不再有价格底线卡（问770）');
  const PLAN = who => {
    const me = S.users.find(u => u._openid === who);
    global.wx.getStorageSync = k => (k === 'user_role' ? me.role : (k === 'user_unit' ? me.orgUnit : ''));
    const calls = [];
    const p = mkPage('pages/plan/index.js', { me: Object.assign({}, me),
      call: async (a, d) => { calls.push(a); as(who); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; }, alert() {}, modal() {} });
    p._calls = calls; return p;
  };
  const car = pr => [{ prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ cat: '螺纹钢', dia: '20', spec: SPEC, disp: 'Φ20×12米', weight: '50', quotePrice: String(pr) }] }];
  seed([]);
  let pl = PLAN('o-s');
  pl.setData({ cars: car(910), deliver: true, freight: '12' }); pl.calcSum(); await flush(); await flush();
  ok(pl._calls.indexOf('qPlanFloor') < 0 && pl.data.floorCards === undefined, '9 业务经理填 910：不请求 qPlanFloor、页面没有 floorCards（保本价卡已去）');
  ok(pl.data.cars[0].rows[0].qWarn !== true, '10 单价框不再打提醒标记 qWarn');
  pl.setData({ cars: car(1000), deliver: true, freight: '12' }); pl.calcSum(); await flush();
  ok(pl._calls.indexOf('qPlanFloor') < 0 && pl.data.floorCards === undefined, '12 填 1000：同样不请求、没有卡');
  pl = PLAN('o-g'); pl.setData({ cars: car(910) }); pl.calcSum(); await flush();
  ok(pl._calls.indexOf('qPlanFloor') < 0 && pl.data.floorCards === undefined, '13 客户：不请求、没有保本价卡');
  const pw = fs.readFileSync(path.join(MP, 'pages/plan/index.wxml'), 'utf8'), pj = fs.readFileSync(path.join(MP, 'pages/plan/index.js'), 'utf8');
  const pg2 = fs.readFileSync(path.join(MP, 'pages/add-tool/pg-plan/index.wxml'), 'utf8');
  ok(!/class="card g02"|floorCards|qwarn|价格底线|保本价/.test(pw) && !/class="card g02"|floorCards|qwarn|价格底线|保本价/.test(pg2) && !/floorCards|floorRefresh|qPlanFloor/.test(pj), '15 wxml 与 js 都没有价格底线卡、保本价、单价框提醒态');
  console.log(bad ? '\n❌ d1862 有 ' + bad + ' 处不对' : '\n✅ d1862 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
