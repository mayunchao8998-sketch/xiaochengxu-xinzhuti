// 演练六十九 · 2026-09-17 上线前：全流程每一步的微信提醒（马超：「客户录入业务经理能否顺利收到消息……包括微信提醒」）
//
// 每一步查三件：① 该收到的人收到了、不该收的没收到（一次性订阅按条扣，发错人等于替别人把额度用掉）
// ② 模板字段格式合规（新主体模板 35588：结果 ≤5 字、单号只许字母数字和横线、时间只到分、项目点 ≤20 字）
// ③ 点提醒落到的页面存在，而且这个人的岗位进得去（进不去会被页面守卫弹回首页）
const fs = require('fs'), path = require('path');
const { load, S, as, stub } = require('./load');
stub.__setAppid('wx120bc68c9dac2928');
const api = load('cloudfunctions/api/index.js');
const R = require('./mpreq').u('utils/role.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return await api.main(ev); };
const plan = id => S.plans.find(p => p._id === id);
const order = id => S.orders.find(o => o._id === id);
const MP = path.join(__dirname, '..', 'miniprogram');

const ROLE = {};
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__setAppid('wx120bc68c9dac2928');
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '立昂采购', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西立昂钢铁有限公司' },
    { _id: 's', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 's2', _openid: 'o-s2', name: '王二', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'p', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'b2', _openid: 'o-b2', name: '杨总', role: 'boss', status: 'active' },
    { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    // 运维兼库管（马超 09-17）：库管那几步的提醒运维也要收；旧库搬来的账号身份在 uid 上
    { _id: 'a', uid: 'o-a', name: '马芸超', role: 'admin', status: 'active' },
    { _id: 'x', _openid: 'o-x', name: '离职', role: 'sales', status: 'retired', orgUnit: '贸易分公司' }
  ];
  S.users.forEach(u => { ROLE[u._openid || u.uid] = u.role; });
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false,
    items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260.3 }], totalWeight: 260.3, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
  stub.__clearSent();
}
const truck = (p) => ({ truckNo: '晋LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234',
  rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: p }] });

// 取出上一步之后新发的提醒，并逐条查格式与落地页
function sentSince(n0) {
  const all = stub.__sent().filter(x => x.api === 'subscribeMessage.send').slice(n0);
  all.forEach(x => {
    const d = x.arg.data || {};
    const who = ROLE[x.arg.touser] || '?';
    const res = (d.phrase2 || {}).value, code = (d.character_string14 || {}).value,
      tm = (d.time8 || {}).value, title = (d.thing10 || {}).value;
    const fmt = x.arg.templateId === 'PM1slg6kDSTVihewKuP8sxD4rfkSFkS5RyA_dboF7Ew'
      && res && res.length <= 5 && /^[A-Za-z0-9-]+$/.test(code || '') && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(tm || '')
      && title && title.length <= 20;
    const page = x.arg.page || '';
    // 2026-09-23 待办 2.3：能定位的页面后面带 ?locate=单号，查页面在不在按问号前那段
    const exists = fs.existsSync(path.join(MP, String(page).split('?')[0] + '.js'));
    const tabs = R.tabsOf(who).map(t => t.path.replace(/^\//, ''));
    const allTabs = R.allTabPaths();
    const SUB = { guest: ['pages/market/index', 'pages/detail/index'], wenxi: ['pages/detail/index'] }[who];
    const page0 = String(page).split('?')[0];
    const reach = SUB ? (tabs.indexOf(page0) >= 0 || SUB.indexOf(page0) >= 0) : true;
    if (!fmt || !exists || !reach) {
      ok(false, '提醒不合规 → ' + who + ' ' + JSON.stringify({ res, code, tm, title, page, exists, reach }));
    }
  });
  return all;
}
const toWho = list => list.map(x => ROLE[x.arg.touser] + ':' + x.arg.touser).sort();
const expect = (list, want, m) => {
  const got = [...new Set(list.map(x => x.arg.touser))].sort();
  const w = want.slice().sort();
  ok(JSON.stringify(got) === JSON.stringify(w), m + '　收件人 ' + (got.map(o => ROLE[o] + '(' + o + ')').join('、') || '无')
    + (JSON.stringify(got) === JSON.stringify(w) ? '' : '　应为 ' + w.join('、')));
};
// 2026-09-23 待办 2.3：能定位的页面带 ?locate=单号，比落到哪一页按问号前那段
const pageOf = (list, oid) => String((list.find(x => x.arg.touser === oid) || { arg: {} }).arg.page || '').split('?')[0];

(async () => {
  console.log('\n【d69】全流程微信提醒');
  seed();
  let n = 0, r, got;

  console.log('\n══ 客户提交计划 → 所有在职业务经理 ══');
  r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期', address: '山西省运城市闻喜县', trucks: [truck(3250)] });
  const pid = r.data.id;
  got = sentSince(n); n += got.length;
  expect(got, ['o-s', 'o-s2'], '客户提交');
  ok(!got.some(x => x.arg.touser === 'o-x'), '已停用的业务经理不发');

  console.log('\n══ 业务经理确认 → 所有在职领导 ══');
  r = await call('o-s', { action: 'confirmPlan', planId: pid, projectName: '立昂二期', address: '山西省运城市闻喜县', salesManager: '杨晓锋', trucks: [truck(3250)] });
  got = sentSince(n); n += got.length;
  expect(got, ['o-b', 'o-b2'], '业务经理确认');
  ok(got.every(x => String(x.arg.page).split('?')[0] === 'pages/planapprove/index' && /locate=/.test(x.arg.page)), '领导点开落到审批页，并带 ?locate= 定位到那一张');

  console.log('\n══ 领导批准 → 客户 + 业务经理 + 库管 ══');
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  const oid = r.data.orderId || (r.data.orderIds || [])[0];
  got = sentSince(n); n += got.length;
  expect(got, ['o-g', 'o-s', 'o-k', 'o-a'], '领导批准');
  ok(pageOf(got, 'o-a') === 'pages/planexport/index', '运维（兼库管）点开也落到提货页');
  ok(pageOf(got, 'o-g') === 'pages/myplan/index', '客户点开落到「我的计划」（实得 ' + pageOf(got, 'o-g') + '）');
  ok(pageOf(got, 'o-k') === 'pages/planexport/index', '库管点开落到提货页');

  console.log('\n══ 库管导出提货申请单 → 闻喜库 ══');
  r = await call('o-k', { action: 'markPlanExported', id: oid });
  got = sentSince(n); n += got.length;
  expect(got, ['o-w'], '库管导出');
  ok(pageOf(got, 'o-w') === 'pages/wxtask/index', '闻喜库点开落到提货任务页');

  console.log('\n══ 闻喜库传齐 → 库管（+ 本单业务经理）══');
  r = await call('o-w', { action: 'uploadWenxiBill', id: oid, truck: '晋LC4355', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  ok(r.ok, '闻喜库上传成功' + (r.ok ? '' : '：' + r.msg));
  got = sentSince(n); n += got.length;
  ok(got.some(x => x.arg.touser === 'o-k'), '库管收到「待确认」：' + toWho(got).join('、'));
  ok(got.some(x => x.arg.touser === 'o-a'), '运维（兼库管）也收到「待确认」');
  ok(!got.some(x => x.arg.touser === 'o-s2'), '别的业务经理不收');

  console.log('\n══ 库管确认 → 只发本单业务经理 ══');
  r = await call('o-k', { action: 'keeperConfirmBill', id: oid });
  got = sentSince(n); n += got.length;
  expect(got, ['o-s'], '库管确认「可开结算」');

  console.log('\n══ 业务经理开结算、标发票：不再打扰别人 ══');
  r = await call('o-s', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3250 }] });
  ok(r.ok, '开销售结算' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-s', { action: 'markSaleInvoice', id: oid, no: 'FP1' });
  got = sentSince(n); n += got.length;
  ok(got.length === 0, '开结算、标发票不发提醒（实发 ' + got.length + ' 条）');

  console.log('\n══ 退回 / 驳回 → 客户知道 ══');
  r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期', address: '山西省运城市闻喜县', trucks: [truck(3100)] });
  if (r && r.nearDup) r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期', address: '山西省运城市闻喜县', trucks: [truck(3100)], dupOk: true });   // 2026-09-27 64（§5）：同公司 30 分钟内同内容先回近似，造数用的这张照「仍要新建」再交，断言不动
  const pid2 = r.data.id; got = sentSince(n); n += got.length;
  r = await call('o-s', { action: 'rejectCustomerPlan', planId: pid2, note: '单价不对' });
  got = sentSince(n); n += got.length;
  expect(got, ['o-g'], '业务经理退回');
  ok(pageOf(got, 'o-g') === 'pages/myplan/index', '客户点开落到「我的计划」');
  r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期', address: '山西省运城市闻喜县', trucks: [truck(3150)] });
  if (r && r.nearDup) r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期', address: '山西省运城市闻喜县', trucks: [truck(3150)], dupOk: true });   // 2026-09-27 64（§5）：同公司 30 分钟内同内容先回近似，造数用的这张照「仍要新建」再交，断言不动
  const pid3 = r.data.id; got = sentSince(n); n += got.length;
  await call('o-s', { action: 'confirmPlan', planId: pid3, projectName: '立昂二期', address: '山西省运城市闻喜县', salesManager: '杨晓锋', trucks: [truck(3150)] });
  got = sentSince(n); n += got.length;
  r = await call('o-b', { action: 'reviewPlan', id: pid3, pass: false, note: '额度不够' });
  got = sentSince(n); n += got.length;
  expect(got, ['o-g', 'o-s'], '领导驳回');

  console.log('\n══ 业务经理自己录的计划 ══');
  r = await call('o-s', { action: 'submitPlan', salesManager: '杨晓锋', customerName: '山西立昂钢铁有限公司', projectName: 'X', address: 'Y', trucks: [truck(3300)] });
  if (r && r.nearDup) r = await call('o-s', { action: 'submitPlan', salesManager: '杨晓锋', customerName: '山西立昂钢铁有限公司', projectName: 'X', address: 'Y', trucks: [truck(3300)], dupOk: true });   // 2026-09-27 64（§5）：同上
  got = sentSince(n); n += got.length;
  expect(got, ['o-b', 'o-b2'], '业务经理直接提交 → 领导');
  r = await call('o-b', { action: 'reviewPlan', id: r.data.id, pass: false, note: '先不提' });
  got = sentSince(n); n += got.length;
  expect(got, ['o-s'], '驳回业务经理自己的计划');
  ok(pageOf(got, 'o-s') === 'pages/salesplan/index', '业务经理点开落到计划页');

  console.log('\n══ 改单 / 作废申请 → 领导（申请人自己不收）══');
  r = await call('o-s', { action: 'applyRequest', orderId: oid, type: 'void', reason: '演练' });
  got = sentSince(n); n += got.length;
  ok(!r.ok || got.every(x => ROLE[x.arg.touser] === 'boss'), '申请只推领导：' + (r.ok ? toWho(got).join('、') : '（被拦：' + r.msg + '）'));

  console.log('\n══ 推送失败不能拖垮主流程 ══');
  const orig = stub.openapi;
  stub.openapi = { subscribeMessage: { send: async () => { throw { errMsg: 'user refuse to accept the msg', errCode: 43101 }; } } };
  r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: 'Z', address: 'Q', trucks: [truck(3200)] });
  if (r && r.nearDup) r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: 'Z', address: 'Q', trucks: [truck(3200)], dupOk: true });   // 2026-09-27 64（§5）：同上
  stub.openapi = orig;
  ok(r.ok, '业务经理没订阅（43101），客户照样提交成功');

  console.log(bad === 0 ? '\n✅ d69 全部通过' : ('\n❌ d69 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
