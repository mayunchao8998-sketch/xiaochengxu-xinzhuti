// d163 · 统一详情页模板·提货/出库这一类（2026-09-23 待办 3.3；规格-统一详情页模板 D1～D7 + §六-1）
// 真本 pages/detail + 真服务端：② 状态行、⑨ 主按钮只给当前处理人（取自权限状态表）、做完留在本页、
// ⑧ 状态变更进操作记录、D3 去掉重复的 hint、D4 车辆块、?plan= 一笔业务一页走到底。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(res => setTimeout(res, 40));
const O = () => S.orders.find(o => o.mode === 'out');

function openAs(who, role, q, me) {
  const modals = [], navs = [];
  global.wx.setStorageSync('user_role', role);
  const pg = mkPage('pages/detail/index.js', { me: me, modal: o => modals.push(o), alert(t, e) { console.log('ALERT', t, e && e.message); },
    call: async (action, data) => { as(who); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._modals = modals;
  global.wx.switchTab = o => navs.push(o.url); global.wx.navigateTo = o => navs.push(o.url);
  pg._navs = navs;
  // peekMe 取本机缓存的「我」：演练里直接喂服务端认的身份
  require(path.join(__dirname, '..', 'miniprogram', 'utils', 'user.js'));
  return pg;
}
async function meOf(who) { as(who); return (await api.main({ action: 'me' })).data.user; }

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  console.log('\n【d163】统一详情页模板 · 提货/出库');

  // 走到「待库管确认」
  await call('o-s', { action: 'submitPlan', salesManager: '杨晓锋', customerName: '山西立昂钢铁有限公司', projectName: '项目', address: '山西省运城市闻喜县', planDate: '2026-09-22',
    trucks: [{ truckNo: '晋LA0446', driver: '袁艳', driverPhone: '13850000011', driverIdNo: '142522199001010011', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] }] });
  const planId = S.plans[0]._id;

  console.log('\n① ?plan= 还没出库单：看计划这一版');
  const U = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'user.js'));
  let pg = openAs('o-b', 'boss', {});
  pg.onLoad({ plan: planId }); pg.load(); await flush();
  ok(pg.data.plan && !pg.data.o && pg.data.plan.code === S.plans[0].schemeCode, '领导点计划：出计划这一版（提货计划 · 编号）');
  ok(pg.data.stRow && pg.data.stRow.label === '待审批' && pg.data.stRow.wait === '轮到你了' && pg.data.stRow.line2 === '下一步：库管导出提货单', '② 状态行：待审批 · 轮到你了；下一步是审批之后那一环（返修 F6）');
  ok(pg.data.chain.length === 7 && pg.data.chain[2].s === 'now', '③ 进度从计划起步，卡在「领导审批」');

  await call('o-b', { action: 'reviewPlan', id: planId, pass: true });
  await call('o-k', { action: 'markPlanExported', id: planId, truck: '晋LA0446', driver: '袁艳' });
  await call('o-w', { action: 'uploadWenxiBill', id: O()._id, bill: ['f1'], stamp: ['f2'], head: ['f3'], tail: ['f4'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });

  console.log('\n② ?plan= 已出一张出库单：直接看那张单（一页走到底）');
  pg = openAs('o-k', 'keeper', {});
  U.fetchMe && (await (async () => {})());
  pg.onLoad({ plan: planId }); pg.load(); await flush(); await flush();
  ok(pg.data.o && pg.data.id === O()._id, '同一个 ?plan= 入口，现在落到出库单');

  console.log('\n③ 库管：轮到他 → 主按钮「确认实发」→ 做完留在本页、状态行立即变');
  const meK = await meOf('o-k');
  pg._applyState(Object.assign({}, (await call('o-k', { action: 'qOrderDoc', id: O()._id })).data.order), meK);
  ok(pg.data.stRow.label === '待库管确认' && pg.data.stRow.wait === '轮到你了' && pg.data.stRow.dot === 'run', '② 待库管确认 · 轮到你了（琥珀点）');
  ok(pg.data.stPri && pg.data.stPri.label === '确认实发', '⑨ 主按钮「确认实发」（权限状态表给的）');
  const loadCalls = []; const _load = pg.load.bind(pg); pg.load = function () { loadCalls.push(1); return _load(); };
  pg.doPrimary();
  const m = pg._modals[pg._modals.length - 1];
  ok(m && /核对无误/.test(m.content || ''), '点主按钮先问一句');
  m.success({ confirm: true }); await flush(); await flush();
  ok(O().stCode === 'settle_pending' && loadCalls.length >= 1 && pg._navs.length === 0, '确认后：服务端到了待销售结算；本页重取，不跳走（D6）');
  pg._applyState(Object.assign({}, (await call('o-k', { action: 'qOrderDoc', id: O()._id })).data.order), meK);
  ok(pg.data.stRow.label === '待销售结算' && pg.data.stRow.wait === '等 业务经理 物资贸易总部 · 杨晓锋' && !pg.data.stPri, '库管再看：待销售结算 · 等 业务经理 物资贸易总部 · 杨晓锋，主按钮没了（不是他）');   // 2026-09-23 待办 1.10（D13）：人员一律「单位 · 姓名」（演练台 lab/load.js:73 给没填单位的内部账号默认补「物资贸易总部」（只是演练台，线上 api 不补））
  ok(pg.data.logs.some(l => /状态 待库管确认 → 待销售结算/.test(l.act)), '⑧ 操作记录里有状态变更条目');

  console.log('\n④ 业务经理：主按钮「开销售结算单」→ 本页半屏开单（不跳提货页）');
  const meS = await meOf('o-s');
  pg = openAs('o-s', 'sales', {});
  pg.onLoad({ id: O()._id });
  pg._applyState(Object.assign({}, (await call('o-s', { action: 'qOrderDoc', id: O()._id })).data.order), meS);
  ok(pg.data.stPri && pg.data.stPri.label === '开销售结算单' && pg.data.stRow.wait === '轮到你了', '业务经理：轮到你了、主按钮「开销售结算单」');
  pg._items = O().items.slice(); pg.data.o = { wbDone: true, code: O().code };
  const keepRows = [{ spec: 'X', w: 1, wText: '1.000' }]; pg.data.saleRows = keepRows; pg.data.saleBusy = false;
  pg.doPrimary();
  ok(pg.data.saleRows === keepRows && pg.data.saleBusy === false, '开单表不碰本页「回填结算价」那张表的 saleRows / saleBusy（tapfuzz 抓到的撞名）');
  ok(pg.data.sbOpen && pg._navs.length === 0, '点主按钮：本页半屏打开开单表，不跳走');
  ok(pg.data.sbRows.length === 1 && pg.data.sbRows[0].locked && pg.data.sbRows[0].wText === '23.427' && pg.data.sbRows[0].pText === '3200',
     '开单表：吨数锁实发 23.427、单价默认出库报价 3200');
  ok(pg.data.sbAmt === '74,966.40', '合计金额按提货页同一套算（74,966.40）');
  pg.closeSale();

  console.log('\n⑤ 领导：只看状态，没有主按钮');
  const meB = await meOf('o-b');
  pg = openAs('o-b', 'boss', {});
  pg._applyState(Object.assign({}, (await call('o-b', { action: 'qOrderDoc', id: O()._id })).data.order), meB);
  ok(!pg.data.stPri && pg.data.stRow.wait === '等 业务经理 物资贸易总部 · 杨晓锋', '领导：看到等谁（单位 · 姓名），没有主按钮');

  console.log('\n⑦ D5「更多」：例外动作收进半屏');
  async function openOrder(who, role, id) {
    const p2 = openAs(who, role, {}, await meOf(who));
    p2.onLoad({ id: id }); p2.load(); await flush(); await flush();
    return p2;
  }
  let pk = await openOrder('o-k', 'keeper', O()._id);
  ok(pk.data.moreBtn === '生成送货单' && pk.data.moreList.length === 1, '库管看已确认的出库单：没有例外动作，左钮照旧「生成送货单」');
  pk = await openOrder('o-k', 'keeper', 'in1');
  // 2026-09-23 第二类：核实到货成了库管的钉底主按钮（权限表 verifyOrder），「更多」里不再重复
  ok(pk.data.stPri && pk.data.stPri.action === 'verifyOrder' && !pk.data.moreList.some(x => x.key === 'verify'), '库管看未核实入库单：主按钮「核实到货」，「更多」里不重复');
  const pb = await openOrder('o-b', 'boss', O()._id);
  const si = pb.data.moreList.findIndex(x => x.key === 'seal');
  ok(pb.data.canSeal && si >= 0, '领导：「更多」里有封账关闭');
  {
    pb.tapMoreBtn(); pb.pickMore({ currentTarget: { dataset: { i: si } } });
    ok(pb.data.moreOpen && pb.data.moreKey === 'seal', '点封账关闭：半屏里就地展开原因框，不直接执行');
    pb.submitMore(); await flush();
    ok(!!pb.data.moreErr && O().todoSealed !== true, '原因空：拦下，不调服务端');
    pb.onMoreWhy({ detail: { value: '建龙不再出票，实物早已出清' } });
    pb.submitMore(); await flush(); await flush();
    ok(O().todoSealed === true && O().todoSealedWhy === '建龙不再出票，实物早已出清' && !pb.data.moreOpen, '填了原因：关闭成功、原因上单、半屏收起');
    await call('o-b', { action: 'unsealTodo', id: O()._id });
  }

  console.log('\n⑧ D4 车辆块与点车牌半屏');
  const pv = await openOrder('o-b', 'boss', O()._id);
  const c0 = pv.data.wbCars[0] || {};
  ok(pv.data.wbCars.length === 1 && c0.truck === '晋LA0446' && c0.driver === '袁艳' && c0.w === '23.427', '单车：块头 晋LA0446 袁艳 · 本车 23.427 吨');
  pv.openCar({ currentTarget: { dataset: { ci: 0 } } });
  ok(pv.data.carOpen && pv.data.carSheet.truck === '晋LA0446' && pv.data.carSheet.rows.length === 1 && pv.data.carSheet.done === true, '点车牌：本页半屏看这辆车（货、库房出库单已传），不跳页');
  ok(pv._navs.length === 0, '没有跳页');

  console.log('\n⑨ 列表卡「查看完整单据 ›」（§六之二，方案②）');
  for (const pgName of ['salesplan', 'planexport', 'planapprove']) {
    const navs2 = []; global.wx.navigateTo = o => navs2.push(o.url);
    const lp = mkPage('pages/' + pgName + '/index.js', { call: async () => ({}), modal() {}, alert() {} });
    lp.openFullDoc({ currentTarget: { dataset: { id: planId } } });
    ok(navs2[0] === '/pages/detail/index?plan=' + planId + '&from=' + pgName, pgName + '：navigateTo 详情（带 plan 和来源），不是 redirect/reLaunch');
  }
  const RW = n => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', n, 'index.wxml'), 'utf8');
  // 2026-09-23 待办 C1（规格-C1 §三）：客户计划卡改成「点卡身 = 进详情」+「看详情 ›」，不再展开
  ok(/data-id="\{\{item\._id\}\}" bindtap="openFullDoc"/.test(RW('salesplan')) && /catchtap="openFullDoc"/.test(RW('salesplan')) && !/bindtap="togglePool"/.test(RW('salesplan')), 'salesplan：点卡身 = 进详情，「看详情 ›」同一个 openFullDoc（C1）');
  ok(/class="fulldoc"/.test(RW('myplan')), 'myplan（客户）也放：审核定 A，客户只看计划版（细节见 d164）');
  // 业务经理从计划池点进一张还没认领的客户计划
  S.plans.push({ _id: 'pool1', _openid: 'o-g', customerOpenid: 'o-g', status: 'customer_submitted', schemeCode: 'JH-POOL-1', customerName: '山西立昂钢铁有限公司',
    companyKey: '山西立昂钢铁有限公司', planDate: '2026-09-24', rows: [{ spec: 'Φ14×9000', pieces: 3, weight: 7.809 }], createdAt: new Date(), logs: [] });
  const poolPlan = S.plans.find(x => x.status === 'customer_submitted');
  const pd = poolPlan && await call('o-s', { action: 'qPlanDoc', id: poolPlan._id });
  ok(!!poolPlan && pd && pd.ok, '业务经理能看计划池里还没认领的客户计划（' + (pd && pd.msg || '') + '）');
  const pl = await openOrder('o-b', 'boss', O()._id);
  ok(pl.data.logs.length > 0 && pl.data.logs.every(l => l.st || l.act), '操作记录每条都有「做了什么」（修 1.8 行尾注释吞字段）');

  console.log('\n⑩ 业务经理在详情页就地开单 → 留在本页、状态到已完成');
  const ps = await openOrder('o-s', 'sales', O()._id);
  ok(ps.data.stPri && ps.data.stPri.action === 'issueSaleBill', '业务经理打开详情：主按钮开销售结算单');
  ps.doPrimary();
  ps.onSaleP({ currentTarget: { dataset: { i: 0 } }, detail: { value: '3250' } });
  ok(ps.data.sbChg && ps.data.sbRows[0].pChg, '改了单价：标出改过（关半屏要问一句）');
  const nLoad = []; const _ld = ps.load.bind(ps); ps.load = function () { nLoad.push(1); return _ld(); };
  ps.doSale({ currentTarget: { dataset: { f: 'xlsx' } } });
  const mm = ps._modals[ps._modals.length - 1];
  ok(mm && /单价调整：.*3200 → 3250/.test(mm.content) && /开出即闭环/.test(mm.content), '确认文案与提货页同一份（带单价调整）');
  mm.success({ confirm: true }); await flush(); await flush(); await flush();
  const done = O();
  ok(done.saleSettleStatus === 'settled' && done.stCode === 'completed', '服务端：销售结算已开、统一状态已完成（' + done.saleSettleStatus + '/' + done.stCode + '）');
  ok(!ps.data.sbOpen && nLoad.length >= 1 && ps._navs.length === 0, '开完：半屏收起、本页重取、不跳走（§四-5）');

  console.log('\n⑪ 第二类·入库：② 等物采、⑥ 入库车、⑨ 库管核实到货就地做完');
  S.orders.find(o => o._id === 'in1').carTrucks = undefined;
  Object.assign(S.orders.find(o => o._id === 'in1'), { truck: '晋M05377', driver: '王师傅' });
  const pp = await openOrder('o-p', 'purchase', 'in1');
  ok(pp.data.stRow && pp.data.stRow.label === '待采购结算' && pp.data.stRow.wait === '轮到你了' && !pp.data.stPri, '物采：待采购结算 · 轮到你了；表里没有物采的主按钮（结算在结算页）');
  const pk2 = await openOrder('o-k', 'keeper', 'in1');
  ok(pk2.data.stRow.wait === '等 物采' && pk2.data.stPri && pk2.data.stPri.label === '核实到货', '库管：等 物采；但入库还没核实——主按钮「核实到货」');
  ok(pk2.data.inCars.length === 1 && pk2.data.inCars[0].truck === '晋M05377' && pk2.data.inCars[0].w === '72.884', '⑥ 入库车：晋M05377 本车 72.884 吨');
  pk2.openCar({ currentTarget: { dataset: { list: 'in', ci: 0 } } });
  ok(pk2.data.carOpen && pk2.data.carSheet.inMode && pk2.data.carSheet.verified === false, '点车牌：半屏里「核实到货 未核实」（入库车不出库房出库单那行）');
  global.wx.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: '/tmp/v.jpg' }] });
  global.wx.cloud.uploadFile = async () => ({ fileID: 'cloud://verify/in1.jpg' });
  const nL = []; const _l2 = pk2.load.bind(pk2); pk2.load = function () { nL.push(1); return _l2(); };
  pk2.doPrimary(); await flush(); await flush(); await flush();
  const in1 = S.orders.find(o => o._id === 'in1');
  ok(in1.verified === true && nL.length >= 1 && pk2._navs.length === 0, '主按钮拍凭证 → 服务端已核实、本页重取、不跳走');
  const pk3 = await openOrder('o-k', 'keeper', 'in1');
  ok(!pk3.data.stPri && pk3.data.inCars[0].verified === true, '核实过：主按钮消失，车辆半屏显示已核实');

  console.log('\n⑥ 页面结构');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  ok(/hint="\{\{stRow \? '' : chainHint\}\}"/.test(W), 'D3：有状态行就不传 hint');
  ok(W.indexOf('class="strow"') > 0 && W.indexOf('class="strow"') < W.indexOf('<docchain'), 'D1：状态行在进度链之上');
  ok(/<view class="sec-title" wx:if="\{\{wbCars\.length > 1\}\}">车辆<\/view>/.test(W) && /' 本车 ' \+ item\.w \+ ' 吨'/.test(W), 'D4：块名「车辆」（单车不出组标题）、块头「司机 · 本车 x 吨」');
  ok(!/这辆车的全部记录 ›/.test(W.replace(/<!--[\s\S]*?-->/g, '')), 'D4：时间线页没出来前，半屏里不放跳不走的「全部记录 ›」');
  ok(/bindtap="doPrimary">\{\{stPri\.label\}\}/.test(W), 'D5：钉底栏主按钮');

  console.log(bad ? ('\n❌ d163 有 ' + bad + ' 处不对') : '\n✅ d163 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
