// d161 · 每笔业务记状态七项（2026-09-23 待办 3.2；C 方案七节 + 审1）
// 一条计划从客户提交走到开完销售结算，每一步看：stCode 当前状态、stPrev 上一状态、stAt 进入时间、stBy 谁、stReason 原因、stHist 变更史；
// 读的时候 stateView 给：状态名、处理岗位、处理人、下一节点、已多久、是不是轮到我。失败的动作不补记。
const { load, S, as, stub } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const P = () => S.plans[0];
const O = () => S.orders.find(o => o.mode === 'out');

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent && stub.__clearSent();
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
    items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  console.log('\n【d161】状态七项补记');

  let r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '项目', address: '山西省运城市闻喜县', planDate: '2026-09-22',
    trucks: [{ truckNo: '晋LA0446', driver: '袁艳', driverPhone: '13850000011', driverIdNo: '142522199001010011', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] }] });
  ok(r.ok && P().stCode === 'to_submit' && P().stPrev === '' && P().stHist.length === 1 && P().stBy === '张客户', '客户提交 → 待提交（等业务经理确认），记下谁、第一条变更史');
  let v = (await call('o-s', { action: 'qPlans', status: 'customer_submitted' })).data[0].st;
  ok(v && v.label === '待提交' && v.role === 'sales' && v.mine === true && !v.approx, '业务经理看：待提交、处理岗位业务经理、轮到他（mine）');

  r = await call('o-s', { action: 'confirmPlan', planId: P()._id, salesManager: '杨晓锋', planDate: '2026-09-22',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] });
  ok(r.ok && P().stCode === 'pending_approval' && P().stPrev === 'to_submit' && P().stBy === '杨晓锋', '业务经理确认 → 待审批，上一状态待提交');

  r = await call('o-b', { action: 'reviewPlan', id: P()._id, pass: true, note: '按报价走' });
  ok(r.ok && P().stCode === 'keeper_export' && P().stPrev === 'pending_approval' && P().stReason === '按报价走', '领导批 → 待库管导出，原因记下批注');
  ok(O() && O().stCode === 'keeper_export' && O().stHist.length === 1, '批准生成的出库单同时补记：待库管导出');

  r = await call('o-k', { action: 'markPlanExported', id: P()._id, truck: '晋LA0446', driver: '袁艳' });
  ok(r.ok && P().stCode === 'approved' && O().stCode === 'wenxi_pending', '库管导出：计划 → 已批准（后面跟出库单走）、出库单 → 待现场核实');
  v = (await call('o-k', { action: 'qOrderDoc', id: O()._id })).data.order.st;
  ok(v && v.label === '待现场核实' && v.user === '闻喜库' && v.mine === false && v.prevLabel === '待库管导出', '库管看详情：待现场核实 · 等闻喜库 · 不是他；上一状态待库管导出');

  r = await call('o-w', { action: 'uploadWenxiBill', id: O()._id, bill: ['f1'], stamp: ['f2'], head: ['f3'], tail: ['f4'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  ok(r.ok && O().stCode === 'keeper_confirm' && O().stBy === '承岳库房', '闻喜库传齐 → 待库管确认');
  v = (await call('o-k', { action: 'qOrderDoc', id: O()._id })).data.order.st;
  ok(v && v.mine === true && v.next === '业务经理开销售结算', '库管看：轮到你了，下一步业务经理开销售结算（返修 F6：next 是下一环，不是这一步）');

  r = await call('o-k', { action: 'keeperConfirmBill', id: O()._id });
  ok(r.ok && O().stCode === 'settle_pending', '库管确认 → 待销售结算');
  v = (await call('o-s', { action: 'qOrderDoc', id: O()._id })).data.order.st;
  ok(v && v.user === '贸易分公司 · 杨晓锋' && v.mine === true && v.label === '待销售结算', '业务经理看：待销售结算 · 等 贸易分公司 · 杨晓锋 · 轮到他');   // 2026-09-23 待办 1.10（D13）：人员一律「单位 · 姓名」（演练台 lab/load.js:73 给没填单位的内部账号默认补「贸易分公司」（只是演练台，线上 api 不补））

  const nHist = O().stHist.length;
  r = await call('o-s', { action: 'issueSaleBill', id: O()._id, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3200 }] });
  ok(r.ok && O().stCode === 'completed' && O().stHist.length === nHist + 1, '开销售结算单 → 已完成，变更史多一条' + (r.ok ? '' : '：' + r.msg));
  ok(O().stHist.map(h => h.to).join('>') === 'keeper_export>wenxi_pending>keeper_confirm>settle_pending>completed', '出库单一路的变更史：' + O().stHist.map(h => h.to).join(' → '));
  ok(!JSON.stringify(O().logs || []).includes('stHist') && !(O().logs || []).some(l => /状态/.test(l.act || '') && /→/.test(l.note || '')), '状态变更不写进 logs（经营报告按 logs 数工作量，不能多出来）');

  console.log('\n② 失败的动作不补记；再点一次不重复记');
  const before = JSON.stringify(O().stHist);
  r = await call('o-k', { action: 'keeperConfirmBill', id: O()._id });
  ok(JSON.stringify(O().stHist) === before, '已完成的单再点确认：不多记');
  r = await call('o-g', { action: 'reviewPlan', id: P()._id, pass: true });
  ok(!r.ok && P().stHist.length === 4, '客户越权调审批被拒：计划变更史不动（' + P().stHist.length + ' 条）');

  console.log('\n③ 老单没补记过：进入时间取最后一条操作记录，标 approx');
  S.orders.push({ _id: 'old', code: 'SJTH-OLD', mode: 'out', voided: false, date: '2026-08-01', exported: true, wxStatus: 'pending', salesOpenid: 'o-s', salesManager: '杨晓锋',
    items: [{ spec: 'Φ14×9000', weight: 1 }], logs: [{ t: new Date('2026-08-02T08:00:00Z'), by: '姚旭升', act: '导出' }] });
  v = (await call('o-k', { action: 'qOrderDoc', id: 'old' })).data.order.st;
  ok(v && v.approx === true && new Date(v.enteredAt).getTime() === new Date('2026-08-02T08:00:00Z').getTime() && v.label === '待现场核实', '老单：待现场核实，进入时间近似取最后一条记录（approx）');
  ok(!('stCode' in S.orders.find(o => o._id === 'old')), '只读不回写：老单上没多任何字段');

  console.log('\n④ 客户存货、申请');
  S.customer_stock_jobs = []; S.customer_stock_ledger = [{ customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 }];
  r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋A12345', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 4 }] });
  const J = () => S.customer_stock_jobs[0];
  ok(r.ok && J().stCode === 'pending_approval', '客户存货提交 → 待审批');
  r = await call('o-b', { action: 'reviewCustStock', id: J()._id, pass: false, note: '车号写错了' });
  ok(r.ok && J().stCode === 'rejected' && J().stReason === '车号写错了' && J().stPrev === 'pending_approval', '领导驳回 → 已驳回，原因记下');
  v = (await call('o-g', { action: 'custStockList' })).data.jobs[0].st;
  ok(v && v.label === '已驳回' && v.role === 'guest' && v.mine === true && v.reason === '车号写错了', '客户看：已驳回、轮到他、带驳回原因');

  console.log(bad ? ('\n❌ d161 有 ' + bad + ' 处不对') : '\n✅ d161 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
