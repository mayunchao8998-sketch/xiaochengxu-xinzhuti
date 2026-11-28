// 演练七十三 · 2026-09-17：客户锁货锁价全流程（马超：「锁价那个也要看看，之前从来没弄过」）
// 客户在页面上提锁价（不填司机）→ 业务经理确认 → 领导批 = 已锁待提（占库存、不建单）
// → 别人抢不走这批货 → 补司机 → 出提货单 → 库管导出 → 闻喜库上传 → 库管确认 → 按锁的价开结算
// 另查：越权、重复出单、改数被拒、撤锁放货、指导价涨了价不变、待办、提醒。
require('./clock_after_launch');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return api.main(ev); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const plan = id => S.plans.find(p => p._id === id);
const sentTo = n0 => stub.__sent().filter(x => x.api === 'subscribeMessage.send').slice(n0).map(x => x.arg.touser);

let CUR = 'o-g';
const store = {};
Object.assign(globalThis.wx, {
  getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  showModal: o => { o && o.success && o.success({ confirm: true, content: '演练' }); },
  showActionSheet: o => { o && o.success && o.success({ tapIndex: globalThis.__sheetPick || 0 }); },
  requestSubscribeMessage: o => { o && o.success && o.success({}); },
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, boundingClientRect: () => q, exec: cb => cb && cb([]) }; return q; },
  pageScrollTo() {}, vibrateShort() {}
});
const realCall = (a, d) => { as(CUR); return api.main(Object.assign({ action: a }, d || {})).then(r => r.ok ? r.data : Promise.reject(new Error(r.msg))); };
const alerts = [];
const H = { call: realCall, askNotice: async () => true, alert: (t, e) => alerts.push(t + '：' + (e && e.message)) };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西立昂钢铁有限公司' },
    { _id: 'g2', _openid: 'o-g2', name: '李小艳', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西超跃贸易有限公司' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 's2', _openid: 'o-s2', name: '姚旭升', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 'a', uid: 'o-a', name: '马芸超', role: 'admin', status: 'active' },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active' },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', orgUnit: '贸易分公司' }
  ];
  // 库里 Φ16×9000 只有 50 吨
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, settleStatus: 'none', party: '山西建龙实业',
    items: [{ spec: 'Φ16×9000', grade: 'HRB400E', pieces: 20, weight: 50 }], totalWeight: 50, logs: [] }];
  S.prices = [{ _id: 'D2026-09-19', date: '2026-09-19', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3100 }] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.config = [];
}
const left = async (o, spec) => { const r = await call(o, { action: 'qGuestStock' }); const x = ((r.data || {}).specs || []).find(s => s.spec === spec); return x ? x.left : 0; };

(async () => {
  console.log('\n【d73】客户锁货锁价全流程');
  seed();

  console.log('\n══ ① 客户在页面上提锁价：不填司机也能交 ══');
  store.user_role = 'guest'; CUR = 'o-g';
  const pg = mkPage('pages/plan/index.js', H);
  pg.onLoad({ lock: '1' }); pg.onShow(); await wait(30);
  ok(pg.data.lockMode === true, '从「锁货锁价」入口进来，锁价开关已打开');
  pg.setData({ mode: 'single', carCount: 1, salesManager: '李杰', projectName: '立昂三期', addrRegion: ['山西省', '运城市', '闻喜县'],
    cars: [{ prov: '', plateBody: '', driver: '', driverPhone: '', driverIdNo: '',
      rows: [{ ok: true, cat: '螺纹钢', dia: 16, lengthM: 9, spec: 'Φ16×9000', pieces: 12, weight: 30, quotePrice: 3350 }] }] });
  pg.submit(); await wait(60); if (pg.data.summaryShow) { pg.confirmSummary(); await wait(60); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
  const pid = (S.plans[0] || {})._id;
  ok(!!pid && plan(pid).lockMode === true && plan(pid).status === 'customer_submitted', '提交成功：锁价、待业务经理确认' + (alerts.length ? '（弹窗 ' + alerts.join('；') + '）' : ''));
  ok(pg.data.submitting === false, '按钮恢复');
  // 2026-09-23 返修 B4（用户定·改口径）：提了计划不占货，领导批锁货那一刻才占——别的客户这时还看到 50
  ok(await left('o-g2', 'Φ16×9000') === 50, '客户刚提交：还不占货（别的客户仍看到 50；领导批了锁货才扣）：' + await left('o-g2', 'Φ16×9000'));

  console.log('\n══ ② 业务经理确认 → 领导批 = 已锁待提 ══');
  let r = await call('o-s', { action: 'confirmPlan', planId: pid, projectName: '立昂三期', address: '山西省运城市闻喜县', salesManager: '李杰',
    lockMode: true, trucks: plan(pid).trucks });
  ok(r.ok && plan(pid).status === 'pending', '业务经理确认（不要求司机）' + (r.ok ? '' : '：' + r.msg));
  let n0 = stub.__sent().length;
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok && r.data.locked && plan(pid).status === 'locked', '领导批准 → 已锁待提' + (r.ok ? '' : '：' + r.msg));
  ok(!plan(pid).orderId && S.orders.filter(o => o.mode === 'out').length === 0, '锁货不建出库单、不动台账');
  const to = sentTo(n0);
  ok(to.includes('o-g') && to.includes('o-s'), '客户、业务经理收到「已锁货」提醒：' + to.join('、'));
  ok(await left('o-g2', 'Φ16×9000') === 20, '锁住后对外仍只剩 20 吨');

  console.log('\n══ ③ 别的客户抢不走 ══');
  r = await call('o-g2', { action: 'submitPlan', salesManager: '姚旭升', projectName: 'X', address: 'Y',
    trucks: [{ truckNo: '晋A12345', driver: '王', driverPhone: '13500000000', driverIdNo: '142522199001011234',
      rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 10, weight: 25, quotePrice: 3300 }] }] });
  ok(!r.ok && /库存|现货/.test(r.msg), '超跃要 25 吨被拦（只剩 20）：' + r.msg);

  console.log('\n══ ④ 待办与页面 ══');
  r = await call('o-s', { action: 'qTodo' });
  ok(r.ok && r.data.mine.some(x => /锁货待提/.test(x.label)), '业务经理待办里有「锁货待提」');
  r = await call('o-g', { action: 'myPlans' });
  ok(r.ok && r.data.find(p => p._id === pid).status === 'locked', '客户「我的计划」里是已锁待提');
  await pg.loadPlans(); await wait(20);
  // 2026-09-20：「点这里」是教界面（它本来就长得可点），删；措辞与 plan:319 的 actionsheet
  // 和 myplan 新补的两颗按钮**三处一个字不差**——同一个动作在三个地方出现，名字不一样他会以为是三件事。
  // 2026-09-24 C6（清单 A2）：计划卡上的状态词读 st.label——锁货是「已批准（锁货待提）」；「可补司机车牌、去提货」这句说明删掉（1.16），按钮本身就是「去提货」
  ok((pg.data.plans.find(p => p._id === pid) || {}).meta === '已批准（锁货待提）', '计划页那一条：「已批准（锁货待提）」（C6 读 st；得「' + (pg.data.plans.find(p => p._id === pid) || {}).meta + '」）');

  console.log('\n══ ⑤ 越权与防呆 ══');
  r = await call('o-g', { action: 'issuePickup', id: pid });
  ok(!r.ok && /补齐司机/.test(r.msg), '没补司机不能出单：' + r.msg);
  r = await call('o-s2', { action: 'fillLockTrucks', planId: pid, trucks: [{ truckNo: '晋A1' }] });
  ok(!r.ok, '别的业务经理不能补：' + r.msg);
  r = await call('o-g2', { action: 'issuePickup', id: pid });
  ok(!r.ok, '别的客户不能出单：' + r.msg);
  r = await call('o-w', { action: 'issuePickup', id: pid });
  ok(!r.ok, '闻喜库不能出单：' + r.msg);
  r = await call('o-g', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '改数', changes: {} });
  ok(!r.ok, '客户不能自己申请改锁货单（要找业务经理）：' + r.msg);
  r = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '改数', changes: {} });
  ok(!r.ok && /锁货单不支持改数/.test(r.msg), '业务经理也不能改锁货单的数：' + r.msg);

  console.log('\n══ ⑥ 指导价涨了，锁的价不变 ══');
  S.prices.push({ _id: 'D2026-09-20', date: '2026-09-20', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3400 }] });

  console.log('\n══ ⑦ 客户在页面上补司机 → 出提货单 ══');
  CUR = 'o-g';
  globalThis.__sheetPick = 0; pg.onPlanTap({ currentTarget: { dataset: { id: pid } } }); await wait(20);
  ok(pg.data.editMode === 'lockfill' && pg.data.editPlanId === pid, '点「补司机车牌」进入补司机');
  const cars = pg.data.cars.map(c => Object.assign({}, c, { prov: '晋', plateBody: 'LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234' }));
  pg.setData({ cars });
  pg.submit(); await wait(60); if (pg.data.summaryShow) { pg.confirmSummary(); await wait(60); }   // 2026-09-24 第 7 批 F3：新提计划先出核对摘要
  ok((plan(pid).trucks || [])[0] && plan(pid).trucks[0].truckNo === '晋LC4355' && plan(pid).trucks[0].driverIdNo, '司机四项已存' + (alerts.length ? '（' + alerts.join('；') + '）' : ''));
  ok(pg.data.submitting === false && !pg.data.editPlanId, '补完按钮恢复、退出编辑');
  n0 = stub.__sent().length;
  globalThis.__sheetPick = 1; pg.onPlanTap({ currentTarget: { dataset: { id: pid } } }); await wait(80);
  const oid = plan(pid).orderId;
  const o = S.orders.find(x => x._id === oid);
  ok(!!o && o.mode === 'out' && plan(pid).status === 'approved', '出提货单成功：' + (o && o.code) + (alerts.length ? '（' + alerts.join('；') + '）' : ''));
  ok(o && o.items[0].salePrice === 3350, '售价是锁的 3350，没跟着指导价变：' + (o && o.items[0].salePrice));
  console.log('     出库单车辆字段：' + JSON.stringify({ truck: o && o.truck, driver: o && o.driver, item0: o && o.items[0] && { truck: o.items[0].truck, driver: o.items[0].driver, driverIdNo: o.items[0].driverIdNo } }));
  ok(o && JSON.stringify(o).indexOf('晋LC4355') >= 0 && JSON.stringify(o).indexOf('142522199001011234') >= 0, '车牌、司机证件号带进出库单');
  ok(o && o.salesOpenid === 'o-s', '归属业务经理是李杰');
  ok(sentTo(n0).includes('o-a') || sentTo(n0).length > 0, '出单后提醒已发：' + sentTo(n0).join('、'));
  r = await call('o-g', { action: 'issuePickup', id: pid });
  ok(!r.ok, '重复出单被拒：' + r.msg);
  ok(await left('o-g2', 'Φ16×9000') === 20, '出单后库存口径不变（锁的 30 吨转成出库 30 吨）：' + await left('o-g2', 'Φ16×9000'));
  console.log('     出库单日期：' + (o && o.date) + '（计划日期 ' + plan(pid).planDate + '）');

  console.log('\n══ ⑧ 后续正常流程 ══');
  r = await call('o-a', { action: 'markPlanExported', id: oid });
  ok(r.ok, '库管（运维兼）导出提货申请单' + (r.ok ? '' : '：' + r.msg));
  as('o-a'); r = await exp.main({ type: 'outbill', orderId: oid });
  ok(r.ok, '提货申请单能导出' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-w', { action: 'uploadWenxiBill', id: oid, truck: '晋LC4355', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×9000', pieces: 12 }] });
  ok(r.ok, '闻喜库上传' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-a', { action: 'keeperConfirmBill', id: oid });
  ok(r.ok, '库管确认' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-s', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ16×9000', weight: 30, price: 3350 }] });
  ok(r.ok && S.orders.find(x => x._id === oid).saleSettleStatus === 'settled', '按锁价开销售结算' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-s', { action: 'markSaleInvoice', id: oid, no: 'FP-L1' });
  ok(r.ok, '标销项票');

  console.log('\n══ ⑨ 不提了：撤锁放货 ══');
  r = await call('o-s', { action: 'submitPlan', salesManager: '李杰', customerName: '山西立昂钢铁有限公司', projectName: 'Z', address: 'Q', lockMode: true,
    trucks: [{ truckNo: '', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 8, weight: 20, quotePrice: 3360 }] }] });
  ok(r.ok, '业务经理自己录一张锁价（锁满剩下 20 吨）' + (r.ok ? '' : '：' + r.msg));
  const pid2 = r.data && r.data.id;
  r = await call('o-b', { action: 'reviewPlan', id: pid2, pass: true });
  ok(r.ok && plan(pid2).status === 'locked', '领导批准锁货');
  ok(await left('o-g2', 'Φ16×9000') === 0, '现货只剩 0');
  r = await call('o-s', { action: 'applyPlanChange', planId: pid2, type: 'void', reason: '客户不要了' });
  ok(r.ok, '申请撤锁' + (r.ok ? '' : '：' + r.msg));
  const rq = S.requests[S.requests.length - 1];
  r = await call('o-b', { action: 'reviewRequest', id: rq && rq._id, pass: true });
  ok(r.ok && plan(pid2).status === 'canceled', '领导批准撤锁' + (r.ok ? '' : '：' + r.msg));
  ok(await left('o-g2', 'Φ16×9000') === 20, '货放回，现货恢复 20 吨：' + await left('o-g2', 'Φ16×9000'));

  // 2026-09-26 用户令（审核 5cs 第 72 条）：「锁价锁货不需要非得 3 天，取消这个限制条件」——原 ⑩「锁满 3 天自动退回（马超 09-17）」翻成「不退回」
  console.log('\n══ ⑩ 锁货锁价不再满 3 天自动退回（用户 09-26 令）══');
  seed();
  r = await call('o-g', { action: 'submitPlan', salesManager: '李杰', projectName: 'L', address: 'M', lockMode: true,
    trucks: [{ truckNo: '', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 16, weight: 40, quotePrice: 3350 }] }] });
  const pid3 = r.data.id;
  await call('o-s', { action: 'confirmPlan', planId: pid3, projectName: 'L', address: 'M', salesManager: '李杰', lockMode: true, trucks: plan(pid3).trucks });
  await call('o-b', { action: 'reviewPlan', id: pid3, pass: true });
  ok(plan(pid3).status === 'locked' && await left('o-g2', 'Φ16×9000') === 10, '锁 40 吨，现货剩 10');
  r = await call('o-g2', { Type: 'Timer', TriggerName: 'lockSweep' });
  ok(!(r.ok && r.data && r.data.overdue !== undefined), '小程序端带 OPENID 冒充定时器 → 不走定时清扫');
  plan(pid3).lockedTime = new Date(Date.now() - 73 * 3600 * 1000);
  n0 = stub.__sent().length;
  as(''); r = await api.main({ Type: 'Timer', TriggerName: 'lockSweep' });
  ok(r.ok && plan(pid3).status === 'locked' && !plan(pid3).lockExpired, '★ 锁满 73 小时：定时任务照跑，锁价单还锁着（不退回）');
  ok(await left('o-g2', 'Φ16×9000') === 10, '货照旧占着，现货仍 10 吨：' + await left('o-g2', 'Φ16×9000'));
  ok(!sentTo(n0).length, '不发「锁货超 3 天，货已放回」的通知');
  plan(pid3).lockedTime = new Date(Date.now() - 30 * 86400000);
  await new Promise(res => setTimeout(res, 10));
  const realNow = Date.now; Date.now = () => realNow() + 61000;
  await call('o-p', { action: 'qTodo' });
  Date.now = realNow;
  r = await call('o-g', { action: 'myPlans' });
  const mp = r.data.find(p => p._id === pid3);
  ok(plan(pid3).status === 'locked' && mp && mp.status === 'locked', '★ 锁满 30 天、有人用着小程序：也不顺手退回，客户「我的计划」里还是已锁');
  {
    const fs = require('fs'), pth = require('path');
    const files = ['pages/plan/index.wxml', 'pages/planexport/index.wxml', 'pages/planexport/index.js', 'pages/pickup-tool/index.wxml', 'pages/detail/index.js', 'pages/detail/index.wxml', 'pages/myplan/index.js', 'pages/add-tool/pg-plan/index.wxml'];
    const hit = files.filter(f => /已满 3 天|满 3 天未提货自动退回|满 3 天未出提货申请单自动退回|overdue: days >= 3/.test(fs.readFileSync(pth.join(__dirname, '../miniprogram', f), 'utf8').replace(/<!--[\s\S]*?-->|\/\/[^\n]*/g, '')));
    const api0 = fs.readFileSync(pth.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
    ok(!hit.length && !/async function expireLocks|LOCK_TTL_MS =/.test(api0), '页面不再写「满 3 天」期限、服务端没有到期退回的代码（' + hit.join('、') + '）');
  }

  // 2026-09-27 72b（审核 5de ②③、5dg ④⑤）：E8 止血包底版不再到期退回；历史到期单 AI 照实答、客户详情也显示「锁价已到期」；锁单的下一步是客户补司机、去提货
  console.log('\n══ 72b 取消 3 天期限的尾巴 ══');
  {
    const fs = require('fs'), pth = require('path');
    const e8 = fs.readFileSync(pth.join(__dirname, 'e8/_base/api/index.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
    ok(!/expireLocks\s*\(\s*(true|false)?\s*\)/.test(e8.replace(/async function expireLocks\s*\(force\)/, '')), '★ 72b② E8 止血包底版不再调 expireLocks（定时器、请求路径都不到期退回）');
    process.env.NODE_PATH = [pth.join(__dirname, 'node_modules'), pth.join(__dirname, 'vendor/node_modules')].join(pth.delimiter); require('module').Module._initPaths();   // ai 里 require wx-server-sdk 走 lab 的桩
    const asst = require('../cloudfunctions/ai/assistant.js');
    const hist = [{ _openid: 'o-k', schemeCode: 'JH-OLD-1', status: 'canceled', lockMode: true, lockExpired: true, totalWeight: 5, planDate: '2026-09-10', createTime: new Date('2026-09-10') },
      { _openid: 'o-k', schemeCode: 'JH-OLD-2', status: 'canceled', totalWeight: 3, planDate: '2026-09-11', createTime: new Date('2026-09-09') }];
    const ai1 = await asst.answer({ role: 'keeper', _openid: 'o-k', status: 'active', orgUnit: '贸易分公司' }, 'myPlans', {}, '2026-09-27', { plans: async () => hist });
    const row = code => ((ai1 && ai1.table) || []).find(x => x.编号 === code) || {};
    ok(row('JH-OLD-1').进度 === '锁价已到期' && row('JH-OLD-2').进度 === '已作废', '★ 72b③ AI「我的计划」：历史到期退回的锁价单答「锁价已到期」，别的作废单照旧「已作废」（' + row('JH-OLD-1').进度 + ' / ' + row('JH-OLD-2').进度 + '）');
    const ai2 = await asst.answer({ role: 'guest', _openid: 'o-g', status: 'active' }, 'myPlans', {}, '2026-09-27', { plans: async () => hist.map(x => Object.assign({}, x, { _openid: 'o-g', byRole: 'guest' })) });
    ok(((ai2 && ai2.table) || []).some(x => x.编号 === 'JH-OLD-1' && x.进度 === '锁价已到期'), '72b③ 客户问 AI 同样答「锁价已到期」');
    seed();
    S.plans = [{ _id: 'pOld', _openid: 'o-g', byRole: 'guest', customerName: '山西立昂钢铁有限公司', schemeCode: 'JH-OLD-9', status: 'canceled', lockMode: true, lockExpired: true, totalWeight: 5, rows: [{ spec: 'Φ16×9000', weight: 5 }], planDate: '2026-09-10', createTime: new Date(), logs: [] }];
    r = await call('o-g', { action: 'qPlanDoc', id: 'pOld' });
    ok(r.ok && r.data.plan && r.data.plan.lockExpired === true, '★ 72b④ 客户 qPlanDoc 白名单带 lockExpired（' + (r.ok ? r.data.plan.lockExpired : r.msg) + '）');
    CUR = 'o-g';
    const dp = mkPage('pages/detail/index.js', { call: realCall });
    global.wx.setStorageSync('user_role', 'guest'); global.wx.setStorageSync('view_role', 'guest');
    dp.onLoad({ plan: 'pOld' }); if (dp.onShow) dp.onShow(); await wait(120);
    const lbl = JSON.stringify(dp.data).match(/已取消　锁价已到期/);
    ok(!!lbl, '★ 72b④ 客户详情页状态字「已取消　锁价已到期」，和「我的计划」列表一致');
    const ST = require('../cloudfunctions/api/state12.js');
    const lk = ST.of('plan', { status: 'locked' });
    ok(lk.next === '补司机、去提货' && !/库管导出/.test(lk.next), '★ 72b⑤ 锁单的下一步：补司机、去提货（' + lk.next + '）');
  }

  console.log('\n══ ⑪ 锁货出库日期以闻喜库上传那天为准（马超 09-17）══');
  seed();
  r = await call('o-s', { action: 'submitPlan', salesManager: '李杰', customerName: '山西立昂钢铁有限公司', projectName: 'D', address: 'E', lockMode: true, planDate: '2026-09-18',
    trucks: [{ truckNo: '晋LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 8, weight: 20, quotePrice: 3300 }] }] });
  const pid5 = r.data.id;
  await call('o-b', { action: 'reviewPlan', id: pid5, pass: true });
  r = await call('o-s', { action: 'issuePickup', id: pid5 });
  const o5 = S.orders.find(x => x._id === plan(pid5).orderId);
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  ok(o5 && o5.date === today && o5.fromLock === true && o5.lockPlanDate === '2026-09-18', '出单时出库日期先记出单当天 ' + today + '（锁价那天 2026-09-18 留档）：' + (o5 && o5.date));
  await call('o-a', { action: 'markPlanExported', id: o5._id });
  const realNow2 = Date.now; Date.now = () => realNow2() + 2 * 86400000;   // 两天后闻喜库装车上传
  r = await call('o-w', { action: 'uploadWenxiBill', id: o5._id, truck: '晋LC4355', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×9000', pieces: 8 }] });
  const up = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  Date.now = realNow2;
  ok(r.ok && S.orders.find(x => x._id === o5._id).date === up, '闻喜库上传当天 ' + up + ' 成为出库日期：' + S.orders.find(x => x._id === o5._id).date);
  ok(S.orders.find(x => x._id === o5._id).items[0].salePrice === 3300, '价格仍是锁的 3300');
  // 普通（非锁货）单不受影响：仍按计划日期
  r = await call('o-s', { action: 'submitPlan', salesManager: '李杰', customerName: '甲', projectName: 'N', address: 'E', planDate: '2026-09-19',
    trucks: [{ truckNo: '晋A11111', driver: '李', driverPhone: '13500000001', driverIdNo: '142522199001011235', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 4, weight: 10, quotePrice: 3300 }] }] });
  await call('o-b', { action: 'reviewPlan', id: r.data.id, pass: true });
  const o6 = S.orders.find(x => x._id === plan(r.data.id).orderId);
  await call('o-a', { action: 'markPlanExported', id: o6._id });
  await call('o-w', { action: 'uploadWenxiBill', id: o6._id, truck: '晋A11111', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×9000', pieces: 4 }] });
  ok(S.orders.find(x => x._id === o6._id).date === '2026-09-19', '普通单仍按计划日期（09-05 硬规则不变）');

  console.log(bad === 0 ? '\n✅ d73 全部通过' : ('\n❌ d73 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
