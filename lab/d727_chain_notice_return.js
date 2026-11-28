'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：自营账主线链路，客户与本单位人员归非寄存分公司（寄存单位客户走预付额度账）
// d727 · V1-5 链路⑧：通知返回
//   链路上每一条订阅提醒都逐条核：
//   ① 落地页存在；② 收件人进得去（客户只能进自己页签＋白名单子页、闻喜库只能进提货任务、页面自带岗位闸的按闸核）；
//   ③ 页面带的 locate 单号就是这张单；④ 收件人点进来，服务端 resolveBiz 认他（ok、给出他这一岗的父列表＝返回落点），
//      闻喜库按任务列表认；⑤ 别家客户、外单位业务经理、外单位领导拿同一张单问 resolveBiz 一律「无权限或不存在」、不给父列表以外的东西。
//   另核：单子作废 / 撤回之后旧提醒点进来仍认（看得到历史，不报错）；提醒收件人换岗后旧提醒不再认他。
require('./clock_after_launch');
const fs = require('fs'), path = require('path');
const C = require('./v15chain');
const { S, ok, call, seed, sentReset, sentNew, to, pageExists, finish, U, UNIT } = C;
const SPEC = 'Φ14×9000';
const plan = id => S.plans.find(p => p._id === id);
const order = id => S.orders.find(o => o._id === id);
const MP = path.join(__dirname, '..', 'miniprogram');
// 只读取前端口径（不改）：页签表、客户白名单子页、各页自带的岗位闸
global.wx = global.wx || { getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {} };
const R = require(path.join(MP, 'utils', 'role.js'));
const appSrc = fs.readFileSync(path.join(MP, 'app.js'), 'utf8');
const GUEST_SUB = JSON.parse(appSrc.match(/var GUEST_SUB = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
function pageGuard(pg) {
  const f = path.join(MP, pg + '.js');
  const m = fs.existsSync(f) && fs.readFileSync(f, 'utf8').match(/guardPage\(\[([^\]]*)\]\)/);
  return m ? m[1].split(',').map(s => s.trim().replace(/'/g, '')).filter(Boolean) : null;
}
const FOREIGN = ['FAKE_guest2', 'FAKE_sales2', 'FAKE_bossX'];
const truck = (w, price) => ({ truckNo: 'FAKE_车1', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件',
  rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 9, weight: w, quotePrice: price || 3250 }] });
let checked = 0;
// 逐条核一轮提醒。ctx：{ plan, order }（这一步涉及的单）
async function landing(label, got, ctx, foreign) {
  const bads = [];
  for (const m of got) {
    const oid = m.arg.touser, role = U(oid) && U(oid).role, page = String(m.arg.page || '');
    const pg = page.split('?')[0], q = page.split('?')[1] || '';
    const tag = oid + '→' + page;
    checked++;
    if (!pageExists(pg)) { bads.push(tag + ' 页不存在'); continue; }
    const allow = R.tabsOf(role).map(t => t.path.replace(/^\//, ''));
    if (role === 'guest' && allow.indexOf(pg) < 0 && GUEST_SUB.indexOf(pg) < 0) bads.push(tag + ' 客户进不去（会被弹回现货页）');
    if (role === 'wenxi' && allow.indexOf(pg) < 0) bads.push(tag + ' 闻喜库进不去');
    const g = pageGuard(pg);
    if (g && role !== 'admin' && g.indexOf(role) < 0) bads.push(tag + ' 页面岗位闸不放 ' + role);
    const loc = (q.match(/(?:^|&)locate=([^&]*)/) || [])[1];
    const codes = [ctx.plan && plan(ctx.plan) && plan(ctx.plan).schemeCode, ctx.order && order(ctx.order) && order(ctx.order).code].filter(Boolean);
    if (loc !== undefined && codes.indexOf(decodeURIComponent(loc)) < 0) bads.push(tag + ' 定位单号不是这张单');
    if (role === 'wenxi') {
      const r = await call(oid, { action: 'qWenxiTasks' });
      if (!(r.ok && ctx.order && JSON.stringify(r.data).includes(order(ctx.order).code))) bads.push(tag + ' 任务列表里没有这单');
      continue;
    }
    // 点进来：先 resolveBiz，ok 才取数；父列表就是返回落点
    const kind = ctx.order && !ctx.plan ? 'order' : 'plan', id = kind === 'order' ? ctx.order : ctx.plan;
    const r = await call(oid, { action: 'resolveBiz', bizType: kind, bizId: id });
    if (!(r.ok && r.data.ok && r.data.currentId === id)) bads.push(tag + ' resolveBiz 不认（' + (r.data && r.data.reason || r.msg) + '）');
    else if (!r.data.parent || !pageExists(r.data.parent.replace(/^\//, ''))) bads.push(tag + ' 没有返回落点');
    else if (role === 'guest' && R.tabsOf('guest').map(t => t.path).indexOf(r.data.parent) < 0) bads.push(tag + ' 客户返回落点不在客户页签 ' + r.data.parent);
  }
  ok(got.length > 0 && !bads.length, label + '：' + got.length + ' 条提醒（' + to(got).join('、') + '）落地页在、进得去、点进来认、返回有落点' + (bads.length ? '　' + bads.join('；') : ''));
  const fb = [];
  const kind = ctx.order && !ctx.plan ? 'order' : 'plan', id = kind === 'order' ? ctx.order : ctx.plan;
  for (const f of (foreign || FOREIGN)) {
    const r = await call(f, { action: 'resolveBiz', bizType: kind, bizId: id });
    if (!(r.ok && r.data.ok === false && r.data.reason === '无权限或不存在' && !r.data.currentId)) fb.push(f);
  }
  ok(!fb.length, label + '：别家客户、外单位经理、外单位领导拿同一单号问，一律无权限或不存在' + (fb.length ? '　' + fb.join('、') : ''));
}
(async () => {
  console.log('\n【d727】通知返回');
  // FAKE_guest3：没选所属单位的老客户账号（新门槛未开），它提的计划没有单位、认领池维持原状
  seed(s => s.users.push(Object.assign({}, s.users.find(u => u._openid === 'FAKE_guest2'), { _id: 'U_FAKE_guest3', _openid: 'FAKE_guest3', name: 'FAKE_人97', company: 'FAKE_客户丙有限公司', companyKey: 'FAKE_客户丙有限公司', orgUnit: '', phone: C.fakePhone() })));
  sentReset();
  let r;

  console.log('\n① 计划一整趟');
  r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_通知', address: 'FAKE_地址', trucks: [truck(23.427)] });
  const pid = r.data && r.data.id;
  const got1 = sentNew();
  // 问1081-45-10（11-02 用户令「三家各自一本账、按人隔离」取代 10-16「认领池对全体业务经理开」；问1025／1026）：客户提的计划不盖单位、没有货主＝贸易自营，
  //   认领池只对自营账（贸易分公司）的业务经理开：外账（本部）业务经理被拒、不发提醒；本账业务经理照旧能读、能认。谁认领归谁的单位，认领后照旧按单位隔
  ok(plan(pid).orgUnit === '' && !plan(pid).salesOpenid, '客户提的计划不盖单位、仍未指定业务经理（认领池）');
  ok(to(got1).includes('FAKE_sales') && !to(got1).includes('FAKE_sales2'), '认领提醒只发自营账（贸易分公司）业务经理、外账（本部）业务经理一条不发（' + to(got1).join('、') + '）');
  await landing('客户提计划', got1, { plan: pid }, ['FAKE_guest2', 'FAKE_bossX']);   // 认领前：本账业务经理的提醒落地页在、认得；别家客户、外账业务经理、外单位领导仍「无权限或不存在」
  console.log('\n①-1 认领池只对自营账业务经理开；先认的归他、归他的单位，别人再认、再退回都拒');
  r = await call('FAKE_sales2', { action: 'qPlanDoc', id: pid });
  ok(!r.ok && !(r.data && r.data.plan), '外账（本部）业务经理读详情被拒：无权限或不存在、不给计划内容（' + (r.msg || '') + '）');
  r = await call('FAKE_sales', { action: 'qPlanDoc', id: pid });
  ok(r.ok && r.data.plan && (r.data.plan.acts || []).indexOf('confirmPlan') >= 0, '本账（自营）业务经理读详情、有「确认」按钮');
  const poolOf = async who => { const x = await call(who, { action: 'qPlans', status: 'customer_submitted' }); return x.ok ? (x.data.list || x.data).map(p => p._id) : null; };
  const l2 = await poolOf('FAKE_sales2'), l1 = await poolOf('FAKE_sales');
  ok(Array.isArray(l1) && l1.indexOf(pid) >= 0, '待确认列表：本账业务经理列得到') && ok(!Array.isArray(l2) || l2.indexOf(pid) < 0, '待确认列表：外账业务经理列不到');
  r = await call('FAKE_guest3', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_老客户', address: 'FAKE_地址', trucks: [truck(3)] });
  const p3 = r.data && r.data.id, got3 = to(sentNew());
  r = await call('FAKE_sales2', { action: 'resolveBiz', bizType: 'plan', bizId: p3 });
  ok(p3 && !plan(p3).orgUnit && got3.includes('FAKE_sales') && !got3.includes('FAKE_sales2'), '没选单位的老客户：计划不挂单位、归自营账：只提醒本账业务经理、不发外账业务经理');
  ok(!(r.data && r.data.ok), '没选单位的老客户：外账业务经理 resolveBiz 不认（无权限或不存在）：' + (r.msg || ''));
  r = await call('FAKE_sales', { action: 'resolveBiz', bizType: 'plan', bizId: p3 });
  ok(r.data && r.data.ok, '没选单位的老客户：本账业务经理 resolveBiz 照旧认');
  r = await call('FAKE_sales', { action: 'confirmPlan', planId: pid, projectName: 'FAKE_通知', address: 'FAKE_地址', salesManager: 'FAKE_人2', trucks: [truck(23.427)] });
  ok(r.ok && plan(pid).salesOpenid === 'FAKE_sales' && plan(pid).orgUnit === UNIT, '本单位业务经理先认：计划归他、归他的单位');
  let b0 = C.snap();
  r = await call('FAKE_sales2', { action: 'confirmPlan', planId: pid, projectName: 'FAKE_通知', address: 'FAKE_地址', salesManager: 'FAKE_人3', trucks: [truck(23.427)] });
  ok(!r.ok && C.snap() === b0, '已被认领：外单位业务经理再认被拒、计划不改挂：' + r.msg);
  r = await call('FAKE_sales2', { action: 'rejectCustomerPlan', planId: pid, note: 'FAKE_外单位退回' });
  ok(!r.ok && C.snap() === b0, '已被认领：外单位业务经理退回被拒：' + r.msg);
  await landing('业务经理确认', sentNew(), { plan: pid });
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pid, pass: true });
  const oid = plan(pid).orderId;
  ok(r.ok && oid, '领导批准出单');
  await landing('领导批准', sentNew(), { plan: pid, order: oid });
  r = await call('FAKE_keeper', { action: 'markPlanExported', id: oid });
  await landing('库管导出', sentNew(), { order: oid });
  r = await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: oid, truck: 'FAKE_车1', bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 10 }] });
  await landing('闻喜库上传', sentNew(), { order: oid });
  r = await call('FAKE_keeper', { action: 'keeperConfirmBill', id: oid });
  await landing('库管确认', sentNew(), { order: oid });

  console.log('\n② 退回与撤回');
  r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_退回', address: 'FAKE_地址', trucks: [truck(5)] });
  if (r && r.nearDup) r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_退回', address: 'FAKE_地址', trucks: [truck(5)], dupOk: true });
  const p2 = r.data && r.data.id; sentNew();
  r = await call('FAKE_sales', { action: 'rejectCustomerPlan', planId: p2, note: 'FAKE_退回原因' });
  ok(r.ok && plan(p2).status === 'rejected', '业务经理退回客户计划　' + (r.msg || ''));
  await landing('计划退回', sentNew(), { plan: p2 });
  r = await call('FAKE_guest', { action: 'applyPlanWithdraw', planId: pid, reason: 'FAKE_不要了' });
  ok(r.ok, '客户申请撤回已出单的计划　' + (r.msg || ''));
  await landing('撤回申请', sentNew(), { plan: pid });
  const rq = S.requests[S.requests.length - 1];
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(r.ok && plan(pid).status === 'canceled', '领导批准撤回 → 计划作废');

  console.log('\n③ 单子作废后，旧提醒点进来');
  for (const who of ['FAKE_guest', 'FAKE_sales', 'FAKE_bossU']) {
    r = await call(who, { action: 'resolveBiz', bizType: 'plan', bizId: pid });
    ok(r.ok && r.data.ok && r.data.currentId === pid && r.data.parent, who + ' 点旧提醒：仍认、落 ' + (r.data && r.data.parent));
  }
  r = await call('FAKE_keeper', { action: 'resolveBiz', bizType: 'order', bizId: oid });
  ok(r.ok && r.data.ok, '库管点旧出单提醒：作废的出库单仍认（看历史）');
  r = await call('FAKE_guest2', { action: 'resolveBiz', bizType: 'plan', bizId: pid });
  ok(r.ok && !r.data.ok, '别家客户仍不认');

  console.log('\n③-1 「可开结算」提醒：单子没有业务经理时，只发同单位业务经理；老单没单位仍发全部');
  const settleTo = async (w, unit) => {
    let x = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_结算' + w, address: 'FAKE_地址', trucks: [truck(w)] });
    if (x && x.nearDup) x = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_结算' + w, address: 'FAKE_地址', trucks: [truck(w)], dupOk: true });
    const sp = x.data && x.data.id;
    await call('FAKE_sales', { action: 'confirmPlan', planId: sp, projectName: 'FAKE_结算' + w, address: 'FAKE_地址', salesManager: 'FAKE_人2', trucks: [truck(w)] });
    await call('FAKE_bossU', { action: 'reviewPlan', id: sp, pass: true });
    const so = plan(sp).orderId;
    await call('FAKE_keeper', { action: 'markPlanExported', id: so });
    await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: so, truck: 'FAKE_车1', bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 9 }] });
    const od = order(so);
    delete od.salesOpenid; od.orgUnit = unit;   // 没有业务经理的单（老单 / 认领前出的单）
    sentNew();
    x = await call('FAKE_keeper', { action: 'keeperConfirmBill', id: so });
    const got = sentNew().filter(m => JSON.stringify(m.arg).indexOf('可开结算') >= 0);
    return { ok: x.ok && od.wbConfirmed === true, to: to(got) };
  };
  let st = await settleTo(7.1, UNIT);
  ok(st.ok && st.to.includes('FAKE_sales') && !st.to.includes('FAKE_sales2'), '有单位、没业务经理：可开结算只发同单位业务经理、外单位一条不发（' + st.to.join('、') + '）');
  st = await settleTo(7.2, '');
  ok(st.ok && st.to.includes('FAKE_sales') && !st.to.includes('FAKE_sales2'), '没单位的老单（自营账）：可开结算只发本账业务经理、外账业务经理一条不发（' + st.to.join('、') + '）');

  console.log('\n④ 收件人换岗后，旧提醒不再认他');
  r = await call('FAKE_guest', { action: 'resolveBiz', bizType: 'plan', bizId: p2 });
  ok(r.ok && r.data.ok && r.data.parent === '/pages/myplan/index', '退回那张：客户点提醒，认、回我的计划');
  b0 = C.snap();
  r = await call('FAKE_sales', { action: 'resolveBiz', bizType: 'plan', bizId: p2 });
  ok(r.ok && r.data.ok && r.data.currentId === p2 && r.data.parent && pageExists(r.data.parent.replace(/^\//, '')), '退回的业务经理再点原提醒：认、有返回落点（' + (r.data && (r.data.parent || r.data.reason)) + '）');
  r = await call('FAKE_sales', { action: 'qPlanDoc', id: p2 });
  ok(r.ok && r.data.plan.status === 'rejected' && !(r.data.plan.acts || []).length && C.snap() === b0, '退回人看到的是只读详情：状态仍是已退回、没有任何动作、库不变');
  r = await call('FAKE_sales', { action: 'confirmPlan', planId: p2, projectName: 'FAKE_退回', address: 'FAKE_地址', salesManager: 'FAKE_人2', trucks: [truck(5)] });
  ok(!r.ok && plan(p2).status === 'rejected', '退回人也认领不了已退回的单：' + r.msg);
  r = await call('FAKE_bossU', { action: 'resolveBiz', bizType: 'plan', bizId: p2 });
  const bU = r.data && r.data.ok;
  r = await call('FAKE_sales2', { action: 'resolveBiz', bizType: 'plan', bizId: p2 });
  ok(r.ok && r.data.ok === false, '别的业务经理仍不认已退回的单（bossU：' + bU + '）');
  S.users.push(Object.assign({}, U('FAKE_bossU'), { _id: 'U_FAKE_bossU2', _openid: 'FAKE_bossU2', name: 'FAKE_人98', phone: C.fakePhone() }));
  r = await call('FAKE_bossU', { action: 'resolveBiz', bizType: 'plan', bizId: pid });
  const okBefore = r.ok && r.data.ok;
  r = await call('FAKE_admin', { action: 'setUserRole', id: 'U_FAKE_bossU', role: 'keeper', orgUnit: '贸易分公司' });
  ok(r.ok && U('FAKE_bossU').role === 'keeper', '运维把本单位领导改成库管　' + (r.msg || ''));
  r = await call('FAKE_bossU', { action: 'resolveBiz', bizType: 'plan', bizId: pid });
  ok(okBefore && r.ok && r.data.parent === '/pages/planexport/index', '换岗后：同一张旧提醒按库管认，返回落点跟着换成提货页（' + (r.data && r.data.parent) + '）');
  r = await call('FAKE_bossU', { action: 'reviewRequest', id: rq._id, pass: false, note: 'FAKE_' });
  ok(!r.ok, '换岗后：旧审批提醒点进来也批不了：' + r.msg);
  console.log('  （本演练共逐条核 ' + checked + ' 条提醒）');
  finish('d727');
})().catch(e => { console.error(e); process.exit(2); });
