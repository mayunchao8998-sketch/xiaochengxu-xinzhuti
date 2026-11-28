// 演练六十五 · 2026-09-17 客户下单全流程（马超：「特别是客户下单和业务经理审批后全流程」）
//
// 客户提计划 → 客户自己改/撤 → 业务经理确认（认领）→ 领导审批建单 → 库管导出提货申请单
// → 闻喜库传实发 → 库管确认 → 业务经理开销售结算 → 标销项票
// 每一步：该干的岗干得了；不该干的岗被拦；客户看到的与内部看到的各归各的。
const { load, S, as, stub } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const deny = async (who, ev, why) => {
  const r = await call(who, ev);
  ok(r && r.ok === false, why + '　→ ' + (r && r.ok === false ? '拦住：' + r.msg : '没拦住！'));
  return r;
};
const plan = (id) => S.plans.find(p => p._id === id);
const order = (id) => S.orders.find(o => o._id === id);

const CO = '山西立昂钢铁有限公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-g',  _openid: 'o-g',  name: '立昂采购', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: CO, companyKey: CO },
    { _id: 'u-g2', _openid: 'o-g2', name: '别家客户', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西别家有限公司', companyKey: '山西别家有限公司' },
    { _id: 'u-s',  _openid: 'o-s',  name: '杨晓锋', role: 'sales', orgUnit: '电商分公司',    status: 'active' },
    { _id: 'u-s2', _openid: 'o-s2', name: '王二',   role: 'sales', orgUnit: '电商分公司',    status: 'active' },
    { _id: 'u-k',  _openid: 'o-k',  name: '姚旭升', role: 'keeper',   status: 'active' },
    { _id: 'u-p',  _openid: 'o-p',  name: '李物采', role: 'purchase', status: 'active' },
    { _id: 'u-b',  _openid: 'o-b',  name: '马超',   role: 'boss',     status: 'active' },
    { _id: 'u-w',  _openid: 'o-w',  name: '承岳库房', role: 'wenxi',  status: 'active' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK20260813-01', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
    items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260.30 }], totalWeight: 260.30, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const truck = (price) => ({ truckNo: '晋LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234',
  rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: price }] });
const base = (extra) => Object.assign({ action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期',
  address: '山西省运城市闻喜县', trucks: [truck(3200)] }, extra || {});

(async function () {
  seed();
  console.log('\n【d65】客户下单全流程');

  console.log('\n══ ① 客户提计划 ══');
  await deny('o-k', base(), '库管提计划');
  let r = await call('o-g', base({ channel: 'internal', payMode: 'credit' }));
  ok(r.ok && r.data.status === 'customer_submitted', '客户提交 → 待业务经理确认' + (r.ok ? '' : '：' + r.msg));
  const pid = r.data && r.data.id;
  const p0 = plan(pid);
  ok(p0 && p0.customerName === CO, '客户名自动挂公司全称');
  ok(p0 && p0.salesOpenid === '', '还没人认领（salesOpenid 空）');
  ok(p0 && p0.channel === 'external' && p0.payMode === 'prepay', '客户不能给自己开赊账：强制对外销售 + 先款后货（实得 ' + (p0 && p0.channel) + '/' + (p0 && p0.payMode) + '）');
  r = await call('o-g', base());
  ok(!r.ok, '客户手抖连点两下，第二张被拦' + (r.ok ? '（没拦住，多出一张计划）' : '：' + r.msg));
  S.plans = S.plans.filter(p => p._id === pid);   // 若没拦住，删掉多出的那张，别影响后面

  console.log('\n══ ② 客户看、改、撤自己的计划 ══');
  r = await call('o-g', { action: 'myPlans' });
  const mine0 = r.ok && r.data.find(p => p._id === pid);
  const q0 = mine0 && ((mine0.trucks || [])[0] || {}).rows;
  ok(mine0 && q0 && q0[0].quotePrice === 3200, '确认前客户看得到自己填的单价（改单要用，不然得全部重填）');
  r = await call('o-g2', { action: 'myPlans' });
  ok(r.ok && !r.data.some(p => p._id === pid), '别家客户看不到这张计划');
  await deny('o-g2', { action: 'updateMyPlan', planId: pid, projectName: 'x', address: 'y', trucks: [truck(1)] }, '别家客户改这张计划');
  await deny('o-g2', { action: 'cancelMyPlan', planId: pid }, '别家客户撤这张计划');
  r = await call('o-g', { action: 'updateMyPlan', planId: pid, projectName: '', address: '', trucks: [truck(3200)] });
  ok(plan(pid).projectName === '立昂二期' && plan(pid).address === '山西省运城市闻喜县', '客户改单时项目名称/地点留空 → 沿用原值，不会被清空');
  r = await call('o-g', { action: 'updateMyPlan', planId: pid, projectName: '立昂二期', address: '山西省运城市闻喜县',
    channel: 'internal', payMode: 'credit', trucks: [truck(3250)] });
  ok(r.ok, '客户改单价 3200 → 3250' + (r.ok ? '' : '：' + r.msg));
  ok(plan(pid).payMode === 'prepay' && plan(pid).channel === 'external', '客户改单也不能改成赊账');

  // 撤回后同编号能重提
  r = await call('o-g', base({ schemeCode: 'LA-001', trucks: [truck(3300)] }));
  const pidX = r.data && r.data.id;
  ok(r.ok, '客户再提一张带自编号 LA-001 的');
  r = await call('o-g', { action: 'cancelMyPlan', planId: pidX, reason: '填错了' });
  ok(r.ok && plan(pidX).status === 'canceled', '客户撤回 LA-001');
  r = await call('o-g', base({ schemeCode: 'LA-001', trucks: [truck(3300)] }));
  ok(r.ok, '撤回后用同一个自编号重提可以' + (r.ok ? '' : '（被拦：' + r.msg + '）'));
  if (r.ok) await call('o-g', { action: 'cancelMyPlan', planId: r.data.id, reason: '演练清理' });

  console.log('\n══ ③ 业务经理认领（确认）══');
  r = await call('o-s2', { action: 'qTodo' });
  ok(r.ok && JSON.stringify(r.data).indexOf(pid) >= 0 || (r.ok && JSON.stringify(r.data).indexOf(plan(pid).schemeCode) >= 0),
     '认领前：别的业务经理的待办里也有（认领池）');
  await deny('o-k', { action: 'confirmPlan', planId: pid, trucks: [truck(3250)] }, '库管确认客户计划');
  await deny('o-g', { action: 'confirmPlan', planId: pid, trucks: [truck(3250)] }, '客户自己确认');
  r = await call('o-s', { action: 'confirmPlan', planId: pid, customerName: '随便改个名', projectName: '立昂二期',
    address: '山西省运城市闻喜县', salesManager: '杨晓锋', trucks: [truck(3250)] });
  ok(r.ok && plan(pid).status === 'pending', '杨晓锋确认 → 待领导审批' + (r.ok ? '' : '：' + r.msg));
  ok(plan(pid).salesOpenid === 'o-s', '单子归到确认人名下');
  ok(plan(pid).customerName === CO, '客户提的计划，公司全称不能被业务经理改掉（流水归属靠它，实得「' + plan(pid).customerName + '」）');
  await deny('o-s2', { action: 'confirmPlan', planId: pid, trucks: [truck(3250)] }, '王二再确认一次');
  await deny('o-g', { action: 'updateMyPlan', planId: pid, projectName: 'x', address: 'y', trucks: [truck(1)] }, '确认后客户再改');
  await deny('o-g', { action: 'cancelMyPlan', planId: pid }, '确认后客户再撤');
  r = await call('o-s2', { action: 'qTodo' });
  ok(r.ok && JSON.stringify(r.data).indexOf(pid) < 0, '认领后：王二的待办里没有了');

  console.log('\n══ ④ 领导审批建单 ══');
  await deny('o-s', { action: 'reviewPlan', id: pid, pass: true }, '业务经理自己批');
  await deny('o-k', { action: 'reviewPlan', id: pid, pass: true }, '库管批');
  r = await call('o-b', { action: 'qTodo' });
  ok(r.ok && JSON.stringify(r.data).indexOf('审批') >= 0, '领导待办里有待批计划');
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok && plan(pid).status === 'approved', '领导批准' + (r.ok ? '' : '：' + r.msg));
  const oid = r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
  const o = order(oid);
  ok(!!o && o.mode === 'out', '建出一张出库单 ' + (o && o.code));
  ok(o && o.party === CO, '出库单客户 = 客户公司全称');
  ok(o && o.salesOpenid === 'o-s', '出库单归杨晓锋');
  ok(o && Math.abs(o.items[0].salePrice - 3250) < 0.001, '出库单单价 = 客户改后的 3250（实得 ' + (o && o.items[0].salePrice) + '）');
  r = await call('o-g', { action: 'myPlans' });
  const mine1 = r.ok && r.data.find(p => p._id === pid);
  const q1 = mine1 && (((mine1.trucks || [])[0] || {}).rows || mine1.rows || [])[0];
  ok(mine1 && mine1.status === 'approved', '客户看到「已通过」');
  ok(q1 && q1.quotePrice === undefined, '确认后的单价是内部价，客户不再下发');
  await deny('o-g', { action: 'qOrderDoc', id: oid }, '客户直接开出库单详情');

  console.log('\n══ ⑤ 库管导出 → 闻喜库传实发 → 库管确认 ══');
  await deny('o-s', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3250 }] }, '没发货就开销售结算');
  r = await call('o-k', { action: 'markPlanExported', id: oid });
  ok(r.ok && order(oid).exported === true, '库管导出提货申请单' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-w', { action: 'qWenxiTasks' });
  ok(r.ok && JSON.stringify(r.data).indexOf(oid) >= 0, '闻喜库任务里出现这车');
  await deny('o-g', { action: 'uploadWenxiBill', id: oid, truck: '晋LC4355', bill: ['a'] }, '客户冒充闻喜库传单');
  r = await call('o-w', { action: 'uploadWenxiBill', id: oid, truck: '晋LC4355',
    bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  ok(r.ok && order(oid).wxStatus === 'kconfirm', '闻喜库传齐，等库管确认' + (r.ok ? '' : '：' + r.msg));
  await deny('o-s', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3250 }] }, '库管没确认就开结算');
  await deny('o-s', { action: 'keeperConfirmBill', id: oid }, '业务经理替库管确认');
  r = await call('o-k', { action: 'keeperConfirmBill', id: oid });
  ok(r.ok && order(oid).wxStatus === 'done', '库管确认无误');

  console.log('\n══ ⑥ 开销售结算 → 标销项票 ══');
  await deny('o-s2', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3250 }] }, '王二给杨晓锋的单开结算');
  await deny('o-p', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3250 }] }, '物采开销售结算');
  r = await call('o-s', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3250 }] });
  ok(r.ok && order(oid).saleSettleStatus === 'settled', '杨晓锋开销售结算' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-s', { action: 'qTodo' });
  ok(r.ok && JSON.stringify(r.data).indexOf('销项') >= 0, '杨晓锋待办出现「销项发票还没开」');
  r = await call('o-s2', { action: 'qTodo' });
  ok(r.ok && JSON.stringify(r.data.mine || []).indexOf('销项') < 0, '王二的「我的待办」里没有这条');
  await deny('o-s2', { action: 'markSaleInvoice', id: oid, no: 'FP1' }, '王二标这张的销项票');
  r = await call('o-s', { action: 'markSaleInvoice', id: oid, no: 'FP-0917' });
  ok(r.ok && order(oid).saleInvoiceStatus === 'invoiced', '杨晓锋标销项票');
  r = await call('o-s2', { action: 'qFlow', start: '2000-01-01', end: '2099-12-31', page: 0 });
  ok(r.ok && !r.data.some(x => x._id === oid) && !r.data.some(x => x._id === 'in1'), '王二的流水里看不到杨晓锋的单和入库单');

  console.log('\n══ ⑦ 退回与驳回 ══');
  r = await call('o-g', base({ trucks: [truck(3100)] }));
  // 2026-09-27 第 64 条（规格-U 预付计划防重 §5）：30 分钟内同公司同内容（没驳回 / 作废的都算）先回近似提示——这张是造数用的，照前端「仍要新建」带 dupOk 再交（只改造数，下面断言不动）
  if (r && r.nearDup) r = await call('o-g', base({ trucks: [truck(3100)], dupOk: true }));
  const pid2 = r.data && r.data.id;
  await deny('o-s', { action: 'rejectCustomerPlan', planId: pid2, note: '' }, '退回不写原因');
  r = await call('o-s', { action: 'rejectCustomerPlan', planId: pid2, note: '单价不对，重报' });
  ok(r.ok && plan(pid2).status === 'rejected', '业务经理退回');
  r = await call('o-g', { action: 'myPlans' });
  const rj = r.ok && r.data.find(p => p._id === pid2);
  ok(rj && rj.reviewNote === '单价不对，重报', '客户看得到退回原因');
  r = await call('o-g', base({ trucks: [truck(3150)] }));
  if (r && r.nearDup) r = await call('o-g', base({ trucks: [truck(3150)], dupOk: true }));   // 2026-09-27 64：同上，造数用的这张照「仍要新建」再交
  const pid3 = r.data && r.data.id;
  await call('o-s', { action: 'confirmPlan', planId: pid3, projectName: '立昂二期', address: '山西省运城市闻喜县', salesManager: '杨晓锋', trucks: [truck(3150)] });
  r = await call('o-b', { action: 'reviewPlan', id: pid3, pass: false, note: '额度不够' });
  ok(r.ok && plan(pid3).status === 'rejected', '领导驳回' + (r.ok ? '' : '：' + r.msg));
  ok(!S.orders.some(x => x.planId === pid3), '驳回不建出库单');

  console.log(bad === 0 ? '\n✅ d65 全部通过' : ('\n❌ d65 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
