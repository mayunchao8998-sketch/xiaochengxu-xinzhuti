// ============ 演练四十七 · 2026-09-05 晚五件：闻喜库角色 / 计划删改审批 / 客户自助提计划 / 业务日期=下计划日期 ============
// ① 闻喜库 fail-closed：qBoot 拒、qWenxiTasks 放行
// ② 导出提货申请单 → wxStatus=pending + 推送闻喜库；上传四组缺一即拒；多车传齐才 done 并推送库管
// ③ 客户提计划：落 customer_submitted、报价清零、对外强制先款后货、推送业务经理；客户 myPlans 不带报价
// ④ 业务经理确认：没价拒；有价 → pending 推送领导；领导批准 → 出库单 date = planDate、channel 跟计划
// ⑤ 计划删改申请：pending 计划改行；approved 单车计划改行同步出库单并清导出；作废连带作废出库单；已结算拒
// ⑥ 客户确认前可改可撤；确认后撤回被拒
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const sent = () => stub.__sent();

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'u-g', _openid: 'o-g', name: '山西立昂钢铁有限公司', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' }
  ];
  S.orders = [
    { _id: 'in1', code: 'RK20260813-01', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
      items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }, { spec: 'Φ16×12000', pieces: 20, weight: 49.3 }],
      totalWeight: 122.184, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const findSent = (pred) => sent().filter(x => x.api === 'subscribeMessage.send' && pred(x.arg));

(async function () {
  console.log('\n======== ① 闻喜库 fail-closed ========');
  seed();
  let r = await call('o-w', { action: 'qBoot' });
  ok(r.ok === false, '闻喜库调 qBoot 被拒：' + (r.msg || ''));
  r = await call('o-w', { action: 'qOrders' });
  ok(r.ok === false, '闻喜库调 qOrders 被拒');
  r = await call('o-w', { action: 'qWenxiTasks' });
  ok(r.ok === true && Array.isArray(r.data) && r.data.length === 0, 'qWenxiTasks 放行，暂无任务');
  r = await call('o-k', { action: 'qWenxiTasks' });
  ok(r.ok === false, '库管调 qWenxiTasks 被拒（只给闻喜库/运维）');

  console.log('\n======== ③ 客户提计划 ========');
  r = await call('o-g', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', salesManager: '杨晓锋', schemeCode: 'LA-01', channel: 'external', payMode: 'credit', planDate: '2026-09-04',
    trucks: [
      { truckNo: '晋LA0446', driver: '袁艳', driverPhone: '13850000011', driverIdNo: '142522199001010011', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 10, weight: 26.03, quotePrice: 9999 }] },
      { truckNo: '晋L77415', driver: '刘卫卫', driverPhone: '13800000002', driverIdNo: '142522199001010022', rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', pieces: 10, weight: 24.65, quotePrice: 9999 }] }
    ] });
  ok(r.ok === true, '客户提交成功：' + JSON.stringify(r.data || r.msg));
  const p0 = S.plans[0];
  ok(p0 && p0.status === 'customer_submitted', '状态 customer_submitted');
  ok(p0 && p0.customerName === '山西立昂钢铁有限公司', '客户名取账号名');
  ok(p0 && p0.rows.every(x => x.quotePrice > 0), '客户填的单价保留（09-09 起客户自己填价，业务经理认领后可改）');
  ok(p0 && p0.payMode === 'prepay' && p0.channel === 'external', '对外强制先款后货');
  ok(p0 && p0.planDate === '2026-09-04', 'planDate 记下');
  ok(p0 && p0.rows[0].pieces === 10, '件数落库');
  ok(findSent(a => a.touser === 'o-s').length === 1, '推送给了业务经理');
  r = await call('o-g', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', salesManager: '杨晓锋', schemeCode: 'LA-02', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 80 }] });
  ok(r.ok === false && /库存/.test(r.msg || ''), '超库存被拦：' + (r.msg || ''));
  r = await call('o-g', { action: 'qBoot' });
  ok(r.ok === false, '客户仍进不了看板');

  console.log('\n======== ⑥ 客户确认前可改可撤 ========');
  r = await call('o-g', { action: 'updateMyPlan', planId: p0._id, channel: 'internal', payMode: 'credit', planDate: '2026-09-05',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] });
  ok(r.ok === true, '客户自己改成 9 件：' + (r.msg || 'ok'));
  ok(S.plans[0].rows.length === 1 && S.plans[0].rows[0].pieces === 9 && S.plans[0].trucks.length === 0, '行替换、分车清空');
  // 2026-09-17：客户不能给自己开赊账（赊不赊由业务经理确认时定，见下面 confirmPlan）
  ok(S.plans[0].channel === 'external' && S.plans[0].payMode === 'prepay', '客户改单想改成对内赊销 → 仍是对外、先款后货');
  r = await call('o-g', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', salesManager: '杨晓锋', schemeCode: 'LA-03', rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', pieces: 2, weight: 4.93, quotePrice: 3200 }] });
  const p1 = S.plans[1];
  r = await call('o-g', { action: 'cancelMyPlan', planId: p1._id, reason: '不要了' });
  ok(r.ok === true && S.plans[1].status === 'canceled', '客户撤回成功');
  r = await call('o-s', { action: 'cancelMyPlan', planId: p0._id });
  ok(r.ok === false, '别人撤不了客户的计划');

  console.log('\n======== ④ 业务经理确认 → 领导批准 ========');
  stub.__clearSent();
  r = await call('o-s', { action: 'confirmPlan', planId: p0._id, rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 0 }] });
  ok(r.ok === false && /单价/.test(r.msg || ''), '把价清空提交被拒（每行必须有价）：' + (r.msg || ''));
  r = await call('o-s', { action: 'confirmPlan', planId: p0._id, channel: 'internal', payMode: 'prepay', planDate: '2026-09-04', salesManager: '杨晓锋',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] });
  ok(r.ok === true, '补价后确认成功');
  ok(S.plans[0].status === 'pending' && S.plans[0].salesOpenid === 'o-s', '进领导队列，记下确认的业务经理');
  ok(findSent(a => a.touser === 'o-b').length === 1, '推送给了领导');
  r = await call('o-g', { action: 'myPlans' });
  ok(r.ok && r.data[0].rows.every(x => x.quotePrice === undefined), '客户 myPlans 不带报价');
  r = await call('o-s', { action: 'qPlans', status: 'customer_submitted' });
  ok(r.ok && r.data.length === 0, '收件箱清空');
  stub.__clearSent();
  r = await call('o-b', { action: 'reviewPlan', id: p0._id, pass: true });
  ok(r.ok === true, '领导批准：' + JSON.stringify(r.data || r.msg));
  const out1 = S.orders.find(o => o.mode === 'out');
  ok(out1 && out1.date === '2026-09-04', '出库单业务日期 = 下计划日期 2026-09-04（不是今天）');
  ok(out1 && out1.channel === 'internal' && out1.payStatus === 'unpaid', '对内保供（山晋只能先款后货，问1305-22）→ 仍挂未回款');
  ok(out1 && out1.items[0].pieces === 9 && Math.abs(out1.totalWeight - 23.427) < 0.001, '9 件 23.427 吨');
  const audience = findSent(() => true).map(x => x.arg.touser);
  ok(audience.indexOf('o-k') >= 0 && audience.indexOf('o-g') >= 0 && audience.indexOf('o-s') >= 0, '批准通知发给 库管+客户+业务经理：' + audience.join(','));

  console.log('\n======== ② 导出 → 闻喜库任务 → 按车上传 ========');
  stub.__clearSent();
  r = await call('o-k', { action: 'markPlanExported', id: p0._id, truck: '晋LA0446', driver: '袁艳' });
  ok(r.ok === true, '库管导出提货申请单');
  ok(out1.exported === true && out1.wxStatus === 'pending', '出库单 exported + wxStatus=pending');
  ok(findSent(a => a.touser === 'o-w').length === 1, '推送给了闻喜库');
  r = await call('o-w', { action: 'qWenxiTasks' });
  ok(r.ok && r.data.length === 1 && r.data[0].trucks.length === 1 && r.data[0].trucks[0].truck === '晋LA0446', '闻喜库看到 1 张任务 1 辆车');
  ok(JSON.stringify(r.data).indexOf('salePrice') < 0 && JSON.stringify(r.data).indexOf('3200') < 0, '任务里没有任何价格');
  r = await call('o-w', { action: 'uploadWenxiBill', id: out1._id, bill: ['f1'], stamp: ['f2'], head: ['f3'] });
  ok(r.ok === false && /车尾/.test(r.msg || ''), '缺车尾被拒：' + (r.msg || ''));
  stub.__clearSent();
  r = await call('o-w', { action: 'uploadWenxiBill', id: out1._id, bill: ['f1'], stamp: ['f2'], head: ['f3'], tail: ['f4'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  ok(r.ok === true && r.data.allDone === true && r.data.mismatch === false, '四组齐+实发件数一致，单车传齐');
  ok(out1.wxStatus === 'kconfirm' && out1.wenxiBills.length === 1, 'wenxiBills 落库、wxStatus=kconfirm（待库管确认）');
  ok(findSent(a => a.touser === 'o-k').length === 1, '件数一致→传齐先推库管去确认');
  // 库管确认闸（2026-09-06）：传齐后库管确认无误才转业务、才能开结算
  stub.__clearSent();
  r = await call('o-k', { action: 'keeperConfirmBill', id: out1._id });
  ok(r.ok === true && out1.wxStatus === 'done' && out1.wbConfirmed === true, '库管确认→wxStatus=done、wbConfirmed=true');
  ok(findSent(a => a.touser === 'o-s').length === 1, '库管确认后推业务经理可开结算');
  ok(Array.isArray(out1.warehouseBills) && out1.warehouseBills.length === 1 && Math.abs(((out1.warehouseBills[0].rows||[])[0]||{}).weight - 23.427) < 0.001, '实发写进 warehouseBills（开结算卡口已解锁）');
  r = await call('o-k', { action: 'qPlans', status: 'approved' });
  ok(r.ok && r.data[0] && r.data[0].wxBills && r.data[0].wxBills.length === 1, '库管待导出卡带 wxBills');
  S.orders.push({ _id: 'out2', code: 'SJTH-202609-020', mode: 'out', channel: 'external', party: '甲', date: '2026-09-05', voided: false,
    exported: true, wxStatus: 'pending', truck: '晋A11111 等 2 车', settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: [{ spec: 'Φ16×12000', pieces: 1, weight: 2.465, truck: '晋A11111', salePrice: 3100, saleAmount: 7641.5 },
            { spec: 'Φ16×12000', pieces: 1, weight: 2.465, truck: '晋B22222', salePrice: 3100, saleAmount: 7641.5 }], totalWeight: 4.93 });
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'out2', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'] });
  ok(r.ok === false && /哪辆车/.test(r.msg || ''), '多车不说车号被拒');
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'out2', truck: '晋C33333', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'] });
  ok(r.ok === false && /不在这张单上/.test(r.msg || ''), '车号不在单上被拒');
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'out2', truck: '晋A11111', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×12000', pieces: 1 }] });
  ok(r.ok && r.data.allDone === false && S.orders.find(o => o._id === 'out2').wxStatus === 'pending', '传了 1/2 车，仍 pending');
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'out2', truck: '晋B22222', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×12000', pieces: 1 }] });
  ok(r.ok && r.data.allDone === true && S.orders.find(o => o._id === 'out2').wxStatus === 'kconfirm', '2/2 车传齐 → 待库管确认');

  // 没填实发件数 → 拒；实发件数与计划不符 → 仍写卡口、只标 mismatch、待库管确认（2026-09-16 改）
  S.orders.push({ _id: 'out4', code: 'SJTH-202609-021', mode: 'out', channel: 'external', party: '丙', date: '2026-09-05', voided: false,
    exported: true, wxStatus: 'pending', truck: '晋D44444', settleStatus: 'none', saleSettleStatus: 'none', wbRequired: true, logs: [],
    items: [{ spec: 'Φ16×12000', pieces: 10, weight: 24.65, truck: '晋D44444' }], totalWeight: 24.65 });
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'out4', truck: '晋D44444', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'] });
  ok(r.ok === false && /实发件数/.test(r.msg || ''), '没填实发件数被拒：' + (r.msg || ''));
  stub.__clearSent();
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'out4', truck: '晋D44444', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×12000', pieces: 8 }] });
  const o3 = S.orders.find(o => o._id === 'out4');
  ok(r.ok && r.data.mismatch === true, '实发 8 件 ≠ 计划 10 件，标记不符');
  ok(o3.wxStatus === 'kconfirm', '有不符 → wxStatus=kconfirm（照片自动当出库单、待库管确认，不再 recheck 打回）');
  ok(Array.isArray(o3.warehouseBills) && o3.warehouseBills.length === 1 && o3.warehouseBills[0].fromWenxi === true,
     '不符的车照片也写进 warehouseBills（库管不必再传一次）');
  ok(Math.abs(o3.items[0].weight - 19.72) < 0.001, '实发 8 件折进 items = 19.72 吨（8×2.465），实得 ' + o3.items[0].weight);
  ok(findSent(a => a.touser === 'o-k').length === 1, '不符 → 推送库管确认（重点核实）');

  console.log('\n======== ⑤ 计划删改申请 ========');
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'P-PEND', customerName: '乙', rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', weight: 4.93, quotePrice: 3100 }] });
  const pp = S.plans[S.plans.length - 1];
  r = await call('o-s', { action: 'applyPlanChange', planId: pp._id, type: 'edit', reason: '客户改数', changes: { rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', weight: 7.395, quotePrice: 3100 }], head: { projectName: '新项目' } } });
  ok(r.ok === true, '对 pending 计划提修改申请：' + (r.msg || 'ok'));
  let rq = S.requests[S.requests.length - 1];
  ok(rq.kind === 'plan' && rq.diffs.length === 2, '申请 kind=plan，diff 两条：' + rq.diffs.map(d => d.label).join('、'));
  r = await call('o-s', { action: 'applyPlanChange', planId: pp._id, type: 'void', reason: '数量有变' });
  ok(r.ok === false && /待审批/.test(r.msg || ''), '同一计划第二条申请被拦');
  r = await call('o-b', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(r.ok === true && r.data.applied === 'planEdit', '领导批准 planEdit');
  ok(Math.abs(pp.rows[0].weight - 7.395) < 0.001 && pp.projectName === '新项目' && pp.status === 'pending', '计划行与表头已替换，仍待审批');
  r = await call('o-s', { action: 'applyPlanChange', planId: p0._id, type: 'edit', reason: '改回 10 件', changes: { rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 10, weight: 26.03, quotePrice: 3200 }] } });
  ok(r.ok === true, '对已批准单车计划提修改：' + (r.msg || 'ok'));
  rq = S.requests[S.requests.length - 1];
  r = await call('o-b', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(r.ok === true && r.data.applied === 'planEdit', '批准落地');
  ok(out1.items[0].pieces === 10 && Math.abs(out1.totalWeight - 26.03) < 0.001 && out1.totalSale === Number((26.03 * 3200).toFixed(2)), '出库单明细同步为 10 件 26.03 吨，销售额重算');
  ok(out1.exported === false && out1.wxStatus === '' && out1.wenxiBills.length === 0, '已发库房的单：导出标记清掉、闻喜库任务重置');
  ok(out1.date === '2026-09-04', '业务日期没被动');
  r = await call('o-s', { action: 'applyPlanChange', planId: p0._id, type: 'edit', reason: '数量有变', changes: { rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 100, quotePrice: 3200 }] } });
  ok(r.ok === false && /库存/.test(r.msg || ''), '净增超库存被拦：' + (r.msg || ''));
  r = await call('o-s', { action: 'applyPlanChange', planId: p0._id, type: 'edit', reason: '数量有变', changes: { rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 60, quotePrice: 3200 }] } });
  ok(r.ok === true, '净增未超库存放行');
  await call('o-b', { action: 'reviewRequest', id: S.requests[S.requests.length - 1]._id, pass: false, note: '不改' });
  ok(S.requests[S.requests.length - 1].status === 'rejected' && Math.abs(out1.totalWeight - 26.03) < 0.001, '驳回后出库单不变');
  r = await call('o-s', { action: 'applyPlanChange', planId: p0._id, type: 'void', reason: '客户取消' });
  ok(r.ok === true, '提作废申请');
  r = await call('o-b', { action: 'reviewRequest', id: S.requests[S.requests.length - 1]._id, pass: true });
  ok(r.ok === true && r.data.applied === 'planVoid', '批准 planVoid');
  ok(p0.status === 'canceled' && out1.voided === true, '计划 canceled，出库单 voided');
  r = await call('o-g', { action: 'qGuestStock' });
  ok(r.ok && Math.abs(r.data.specs.find(s => s.spec === 'Φ14×9000').left - 72.884) < 0.001, '库存回到 72.884（作废后自动回）');
  S.orders.push({ _id: 'out3', code: 'SJTH-202609-030', mode: 'out', channel: 'external', party: '丙', date: '2026-09-05', voided: false,
    saleSettleStatus: 'settled', settleStatus: 'none', logs: [], items: [{ spec: 'Φ16×12000', weight: 2.465, salePrice: 3100 }], totalWeight: 2.465 });
  S.plans.push({ _id: 'pl3', _openid: 'o-s', status: 'approved', orderId: 'out3', schemeCode: 'P3', customerName: '丙', rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', weight: 2.465, quotePrice: 3100 }], trucks: [], logs: [] });
  r = await call('o-s', { action: 'applyPlanChange', planId: 'pl3', type: 'void', reason: '数量有变' });
  ok(r.ok === false && /结算/.test(r.msg || ''), '已开销售结算单的拒：' + (r.msg || ''));
  r = await call('o-g', { action: 'applyPlanChange', planId: 'pl3', type: 'void', reason: '数量有变' });
  ok(r.ok === false, '客户不能走审批申请（走 cancelMyPlan）');

  console.log('\n' + (bad ? ('❌ ' + bad + ' 处不过') : '✅ 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练崩了', e); process.exit(2); });
