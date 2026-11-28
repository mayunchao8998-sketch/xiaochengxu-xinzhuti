'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：本链路是自营账主线，客户与本单位人员归非寄存分公司（寄存单位的客户走预付额度账，另有演练）
// d721 · V1-5 链路②：提计划 → 业务经理确认 → 领导审批 → 库管导出 → 闻喜库拍四单填数（出库）→ 库管确认 → 业务经理结算 → 发票 → 回款
//   每一步同时核四件：单据状态（计划 status、出库单 stCode/wxStatus/wbConfirmed/结算/发票/回款）、
//   台账（qStock 与 qLedger 两个出口的出库吨 = 出库单 items 吨，实发改了跟着变）、
//   提醒（该收的人、落地页存在）、权限（越权岗全拒且库不变）。
//   回款：对外先款后货落地即已回款；对内保供挂未回款，回款只走改单申请、领导批了才写。
const C = require('./v15chain');
const { S, ok, call, seed, denyAll, sentReset, sentNew, to, pageOf, pageExists, finish } = C;
const SPEC = 'Φ14×9000';
// 函数内层岗位闸：权限表那道统一闸（tableGate）在前面已把越权岗拦下，denyAll 证不到函数里那道。
//   这里在内存里临时摘掉权限表这一行（tableGate 无规则即放行），越权岗直达函数内层，核内层原话、库不变；核完放回。
async function innerGate(action, who, msg, ev) {
  const RULES = require('../cloudfunctions/api/permtable.js').RULES;
  const idx = RULES.map((r, i) => r.action === action ? i : -1).filter(i => i >= 0);
  const kept = idx.map(i => RULES[i]);
  for (let k = idx.length - 1; k >= 0; k--) RULES.splice(idx[k], 1);
  const bads = [];
  try {
    for (const oid of who) {
      const before = C.snap();
      const r = await call(oid, ev);
      if (!(r && r.ok === false && r.msg === msg)) bads.push(oid + ' 回「' + (r && (r.msg || (r.ok ? '放行' : ''))) + '」');
      else if (C.snap() !== before) bads.push(oid + ' 被拒但库变了');
    }
  } finally { idx.forEach((i, k) => RULES.splice(i, 0, kept[k])); }
  return ok(idx.length > 0 && !bads.length, action + ' 函数内层闸（摘掉权限表行后直达）：' + who.join('、') + ' 都回「' + msg + '」且库不变' + (bads.length ? '　' + bads.join('、') : ''));
}
const plan = id => S.plans.find(p => p._id === id);
const order = id => S.orders.find(o => o._id === id);
const truck = (price) => ({ truckNo: 'FAKE_车1', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件',
  rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 9, weight: 23.427, quotePrice: price }] });
async function outW(spec) {
  const a = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
  const b = await call('FAKE_boss', { action: 'qLedger', start: '2026-01-01', end: '2026-12-31' });
  const ra = (a.data.specAgg || []).find(x => x._id === spec) || { outW: 0 };
  const lb = b.ok ? JSON.stringify(b.data) : '';
  return { stock: Math.round(ra.outW * 1000) / 1000, ledgerOk: b.ok, ledger: b.data };
}
const docOut = () => Math.round(S.orders.filter(o => o.mode === 'out' && !o.voided).reduce((s, o) => s + (o.items || []).filter(x => x.spec === SPEC).reduce((t, x) => t + Number(x.weight || 0), 0), 0) * 1000) / 1000;
async function ledgerSame(label) {
  const w = await outW(SPEC);
  ok(w.stock === docOut(), label + '：看板出库吨 ' + w.stock + ' = 出库单合计 ' + docOut());
  // qLedger 是期间口径：本期出库按规格求和也要等于单据
  const rows = w.ledger && (w.ledger.rows || w.ledger.cur || w.ledger.list || w.ledger);
  const arr = Array.isArray(rows) ? rows : [];
  const lr = arr.find(x => x && (x._id === SPEC || x.spec === SPEC));
  if (lr) ok(Math.round(Number(lr.outW || lr.out || 0) * 1000) / 1000 === docOut(), label + '：台账本期出库与单据一致');
}
(async () => {
  console.log('\n【d721】提计划到发票回款');
  seed(function (X) { X.orders.push(require('./lossfix').order()); }); sentReset();   // 问055～057：补带成本底货（销售结算不再被送领导）
  let r;
  console.log('\n① 客户提计划');
  await denyAll({ action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_项目', address: 'FAKE_地址', trucks: [truck(3250)] },
    ['FAKE_guest', 'FAKE_guest2', 'FAKE_sales', 'FAKE_sales2', 'FAKE_admin', 'FAKE_boss', 'FAKE_bossU', 'FAKE_bossX'], '提计划（库管、采购、闻喜库）');
  S.plans = []; S.bizIntents = []; sentNew();
  r = await call('FAKE_guest', { action: 'submitPlan', salesManager: 'FAKE_人2', projectName: 'FAKE_项目', address: 'FAKE_地址', trucks: [truck(3250)] });
  ok(r.ok, '客户提交　' + (r.msg || ''));
  const pid = r.data && r.data.id;
  ok(plan(pid) && plan(pid).status === 'customer_submitted', '计划落库：待业务经理确认');
  let got = sentNew();
  ok(to(got).includes('FAKE_sales') && !to(got).includes('FAKE_guest'), '提醒业务经理（' + to(got).join('、') + '）');
  r = await call('FAKE_guest2', { action: 'qPlanDoc', id: pid });
  ok(!r.ok, '别家客户读不到这张计划');
  await ledgerSame('提交后未批');

  console.log('\n② 业务经理确认');
  const cf = { action: 'confirmPlan', planId: pid, projectName: 'FAKE_项目', address: 'FAKE_地址', salesManager: 'FAKE_人2', trucks: [truck(3250)] };
  await denyAll(cf, ['FAKE_sales', 'FAKE_admin', 'FAKE_sales2'], '确认客户计划');
  r = await call('FAKE_sales', cf);
  ok(r.ok && plan(pid).status === 'pending', '确认后待领导审批　' + (r.msg || ''));
  got = sentNew();
  ok(to(got).includes('FAKE_boss') && to(got).includes('FAKE_bossU') && !to(got).includes('FAKE_bossX'), '提醒公司领导和本单位领导，不发外单位领导（' + to(got).join('、') + '）');
  ok(got.every(x => pageExists(x.arg.page)), '提醒落地页存在');

  console.log('\n③ 领导审批');
  await denyAll({ action: 'reviewPlan', id: pid, pass: true }, ['FAKE_boss', 'FAKE_bossU', 'FAKE_admin'], '审批计划');
  await innerGate('reviewPlan', ['FAKE_sales', 'FAKE_sales2', 'FAKE_keeper', 'FAKE_purchase'], '只有领导可以审批需用计划', { action: 'reviewPlan', id: pid, pass: true });
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok && plan(pid).status === 'approved', '本单位领导批准 → approved　' + (r.msg || ''));
  const oid = (r.data && (r.data.orderId || (r.data.orderIds || [])[0])) || plan(pid).orderId;
  ok(order(oid) && order(oid).mode === 'out' && order(oid).payStatus === 'paid', '自动建出库单，对外先款后货 → 已回款');
  got = sentNew();
  ok(['FAKE_guest', 'FAKE_sales', 'FAKE_keeper', 'FAKE_admin'].every(o => to(got).includes(o)) && !to(got).includes('FAKE_wenxi'), '提醒客户、业务经理、库管、运维（' + to(got).join('、') + '）');
  await ledgerSame('批准后');
  r = await call('FAKE_boss', { action: 'reviewPlan', id: pid, pass: true });
  ok(!r.ok && S.orders.filter(o => o.planId === pid || o._id === oid).length === 1, '重复批准被拒、不多建出库单');

  console.log('\n④ 库管导出');
  await denyAll({ action: 'markPlanExported', id: oid }, ['FAKE_keeper', 'FAKE_admin'], '导出提货申请单');
  r = await call('FAKE_keeper', { action: 'markPlanExported', id: oid });
  ok(r.ok, '库管导出　' + (r.msg || ''));
  got = sentNew();
  ok(to(got).join() === 'FAKE_wenxi', '只提醒闻喜库（' + to(got).join('、') + '）');
  ok(/wxtask/.test(pageOf(got, 'FAKE_wenxi')), '闻喜库落地任务页');
  r = await call('FAKE_wenxi', { action: 'qWenxiTasks' });
  ok(r.ok && JSON.stringify(r.data).includes(order(oid).code), '闻喜库任务列表里有这单');

  console.log('\n⑤ 闻喜库：收任务、拍四张、填数量');
  const up = { action: 'uploadWenxiBill', id: oid, truck: 'FAKE_车1', bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 10 }] };
  await denyAll(up, ['FAKE_wenxi', 'FAKE_admin'], '上传提货凭证');
  r = await call('FAKE_wenxi', Object.assign({}, up, { tail: [] }));
  ok(!r.ok && /车尾/.test(r.msg), '少一张照片被拒：' + r.msg);
  r = await call('FAKE_wenxi', up);
  ok(r.ok, '四张齐、填 10 件　' + (r.msg || ''));
  const shipped = docOut();
  ok(Math.abs(shipped - 23.427) > 0.001, '实发按件数折算，出库吨从计划 23.427 变为 ' + shipped);
  await ledgerSame('闻喜库传完');
  got = sentNew();
  ok(to(got).includes('FAKE_keeper') && to(got).includes('FAKE_admin') && !to(got).includes('FAKE_sales2'), '提醒库管、运维待确认（' + to(got).join('、') + '）');
  r = await call('FAKE_sales', { action: 'issueSaleBill', id: oid, rows: [{ spec: SPEC, weight: shipped, price: 3250 }] });
  ok(!r.ok && order(oid).saleSettleStatus !== 'settled', '库管没确认，业务经理开不了结算：' + r.msg);

  console.log('\n⑥ 库管确认');
  await denyAll({ action: 'keeperConfirmBill', id: oid }, ['FAKE_keeper', 'FAKE_admin'], '确认实发');
  await innerGate('keeperConfirmBill', ['FAKE_boss', 'FAKE_bossU', 'FAKE_sales', 'FAKE_purchase'], '只有库管可以确认出库单', { action: 'keeperConfirmBill', id: oid });
  r = await call('FAKE_keeper', { action: 'keeperConfirmBill', id: oid });
  ok(r.ok && order(oid).wbConfirmed === true && order(oid).wxStatus === 'done', '库管确认 → wbConfirmed、闻喜库 done');
  got = sentNew();
  ok(to(got).join() === 'FAKE_sales', '只提醒本单业务经理（' + to(got).join('、') + '）');
  r = await call('FAKE_keeper', { action: 'keeperConfirmBill', id: oid });
  ok(r.ok && r.data && r.data.already, '重复确认按已确认回，不重复写');

  console.log('\n⑦ 结算');
  const bill = { action: 'issueSaleBill', id: oid, rows: [{ spec: SPEC, weight: shipped, price: 3250 }] };
  await denyAll(bill, ['FAKE_sales', 'FAKE_admin', 'FAKE_boss', 'FAKE_bossU'], '开销售结算单');
  r = await call('FAKE_sales', bill);
  ok(r.ok && order(oid).saleSettleStatus === 'settled', '业务经理开结算 → settled　' + (r.msg || ''));
  r = await call('FAKE_sales', { action: 'settleSale', id: oid, price: 9999 });
  ok(!r.ok, '已开结算再走回填被拒');
  await ledgerSame('结算后');
  got = sentNew();
  ok(got.length === 0, '结算不打扰别人');

  console.log('\n⑧ 发票');
  await denyAll({ action: 'markSaleInvoice', id: oid, no: 'FAKE_FP1' }, ['FAKE_sales', 'FAKE_admin', 'FAKE_boss', 'FAKE_bossU'], '标销项票');
  r = await call('FAKE_sales', { action: 'markSaleInvoice', id: oid, no: 'FAKE_FP1' });
  ok(r.ok && order(oid).saleInvoiceStatus === 'invoiced', '标票 → invoiced　' + (r.msg || ''));
  r = await call('FAKE_sales', { action: 'qTodo' });
  ok(r.ok && !JSON.stringify(r.data.mine).includes(order(oid).code), '业务经理待办里这单已出清');
  const logs = order(oid).logs || [];
  ok(logs.length >= 4 && logs.every(l => l.by && l.byRole), '出库单留痕 ' + logs.length + ' 条，每条带人和岗');

  console.log('\n⑨ 对内保供：回款只走申请、领导批了才写');
  sentNew();
  r = await call('FAKE_sales', { action: 'submitPlan', salesManager: 'FAKE_人2', customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_内供', address: 'FAKE_地址', channel: 'internal', payMode: 'prepay', trucks: [truck(3200)] });
  if (r && r.nearDup) r = await call('FAKE_sales', { action: 'submitPlan', salesManager: 'FAKE_人2', customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_内供', address: 'FAKE_地址', channel: 'internal', payMode: 'prepay', trucks: [truck(3200)], dupOk: true });
  ok(r.ok, '业务经理录对内计划　' + (r.msg || ''));
  const pid2 = r.data.id;
  r = await call('FAKE_boss', { action: 'reviewPlan', id: pid2, pass: true });
  const oid2 = (r.data && (r.data.orderId || (r.data.orderIds || [])[0])) || plan(pid2).orderId;
  ok(r.ok && order(oid2) && order(oid2).payStatus === 'unpaid', '对内保供落地挂未回款');
  await ledgerSame('第二单批准后');
  await denyAll({ action: 'applyRequest', orderId: oid2, type: 'edit', reason: 'FAKE_到账', changes: { fields: { payStatus: 'paid' } } },
    ['FAKE_sales', 'FAKE_admin', 'FAKE_keeper'], '提回款申请');
  sentNew();
  r = await call('FAKE_sales', { action: 'applyRequest', orderId: oid2, type: 'edit', reason: 'FAKE_到账', changes: { fields: { payStatus: 'paid' } } });
  const rid = r.ok && (r.data.id || r.data._id || (S.requests[S.requests.length - 1] || {})._id);
  ok(r.ok && order(oid2).payStatus === 'unpaid', '申请提交：单子仍未回款　' + (r.msg || ''));
  got = sentNew();
  ok(got.length > 0 && got.every(x => C.ROLE_OF[x.arg.touser] === 'boss' || C.ROLE_OF[x.arg.touser] === 'admin') && !to(got).includes('FAKE_bossX'), '申请只提醒本单位的审批人（' + to(got).join('、') + '）');
  await denyAll({ action: 'reviewRequest', id: rid, pass: true }, ['FAKE_boss', 'FAKE_bossU', 'FAKE_admin'], '批回款申请');
  for (const who of ['FAKE_boss', 'FAKE_bossU', 'FAKE_admin']) {
    if (order(oid2).payStatus === 'paid') break;
    r = await call(who, { action: 'reviewRequest', id: rid, pass: true });
    if (!r.ok && !/已签|已处理/.test(r.msg || '')) ok(false, who + ' 批回款：' + r.msg);
  }
  const rq = S.requests.find(x => x._id === rid) || {};
  if (process.env.D721_DEBUG) console.log(JSON.stringify(rq));
  ok(order(oid2).payStatus === 'paid' && rq.status === 'approved', '批完才写已回款，申请 approved（会签 ' + ((rq.signed || []).length) + ' 人）');
  await ledgerSame('回款后');
  finish('d721');
})().catch(e => { console.error(e); process.exit(2); });
