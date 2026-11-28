// lk13 · 出提货单失败 + 放回已锁那一步也读失败 → pending+issuing 停住：占货、谁能解、各方看到什么、改单能不能改锁价数量
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, allAvail, DB, SPEC } = C;
const QP = Object.getPrototypeOf(DB.collection('plans'));
const origAdd = QP.add, origDoc = QP.doc;
let failAdd = 0, failChk = 0;
QP.add = async function (o) { if (this.name === 'orders' && failAdd > 0 && o && o.data && o.data.planId) { failAdd--; const e = new Error('database request timeout (lk13 add)'); e.errCode = -501001; throw e; } return origAdd.call(this, o); };
// pickupBackToLocked 第一步 doc(id).get()：失败一次
const D = DB.collection('plans').doc('x'); const DP = Object.getPrototypeOf(D); const origDget = DP.get;
DP.get = async function () { if (failChk > 0 && this.name === 'plans' && armed) { failChk--; const e = new Error('database request timeout (lk13 chk)'); e.errCode = -501001; throw e; } return origDget.apply(this, arguments); };
let armed = false;
const fill = id => call('o-s', { action: 'fillLockTrucks', planId: id, trucks: [{ truckNo: '晋A88888', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000' }] });
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
(async () => {
  reset(20);
  // 问1004-74：客户账号登记在集采／本部的，计划走那本账；本演练的库存在自营账，客户账号须登记在非寄存单位才取自营账
  S.users.find(u => u._id === 'g').orgUnit = '贸易分公司';
  let r = await C.call('o-g', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', lockMode: true, trucks: [C.truck(8, false)] });
  // 客户锁价要业务经理确认
  let L = r.data && r.data.id;
  if (S.plans.find(p => p._id === L).status === 'customer_submitted') { const p = S.plans.find(x => x._id === L); await call('o-s', { action: 'confirmPlan', planId: L, salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', lockMode: true, trucks: p.trucks.map(t => Object.assign({}, t, { rows: t.rows.map(x => Object.assign({}, x, { quotePrice: 3300 })) })) }); }
  r = await call('o-b', { action: 'reviewPlan', id: L, pass: true }); await fill(L);
  let p = S.plans.find(x => x._id === L); console.log('  准备：', p.status, p.lockMode, p.orgUnit, p._openid);
  // 建单失败 + actReviewPlan 内部回滚后，pickupBackToLocked 的 doc().get 失败
  failAdd = 1; armed = false;
  const OP = QP.update; const CE = console.error; console.error = function (m) { if (String(m).indexOf('建单失败') >= 0) S.__throwOn = { plans: 'database request timeout (lk13 chk)' }; return CE.apply(console, arguments); };
  QP.update = async function (o) { const x = await OP.call(this, o); if (this.name === 'plans' && o && o.data && o.data.status === 'pending' && o.data.reviewBy === '' && failAdd === 0) { S.__throwOn = { plans: 'database request timeout (lk13 chk)' }; } return x; };
  r = await call('o-g', { action: 'issuePickup', id: L, reqId: rid(), _fv: 2 });
  QP.update = OP; console.error = CE; delete S.__throwOn;
  p = S.plans.find(x => x._id === L); let o = await probe();
  console.log('  出提货单：', JSON.stringify({ ok: r.ok, unknown: r.unknown, msg: r.msg }));
  console.log('  计划：status=' + p.status + ' issuing=' + p.issuing + ' lockMode=' + p.lockMode + ' orderId=' + JSON.stringify(p.orderId) + ' reviewBy=' + JSON.stringify(p.reviewBy));
  console.log('  ', fmt(o));
  ok(p.status === 'pending' && p.issuing === true, '复现：停在 pending + issuing');
  ok(allAvail(o, 12), '停住时仍占 8（可用 12）');
  // 谁能动它
  const tries = [
    ['客户再出提货单', 'o-g', { action: 'issuePickup', id: L }],
    ['业务再出提货单', 'o-s', { action: 'issuePickup', id: L }],
    ['运维出提货单', 'o-a', { action: 'issuePickup', id: L }],
    ['领导批准', 'o-b', { action: 'reviewPlan', id: L, pass: true }],
    ['领导驳回', 'o-b', { action: 'reviewPlan', id: L, pass: false, note: '测' }],
    ['运维批准', 'o-a', { action: 'reviewPlan', id: L, pass: true }],
    ['补司机', 'o-s', { action: 'fillLockTrucks', planId: L, trucks: [] }],
    ['客户撤回', 'o-g', { action: 'cancelMyPlan', planId: L }],
  ];
  for (const [lab, who, ev] of tries) { const x = await call(who, Object.assign({ reqId: rid(), _fv: 2 }, ev)); console.log('   ' + lab + ' → ' + (x.ok ? 'OK' : x.msg)); }
  const my = await call('o-g', { action: 'qPlanDoc', id: L }); console.log('   客户详情 status=' + (my.data && (my.data.status || (my.data.plan && my.data.plan.status))) + ' acts=' + JSON.stringify(my.data && (my.data.acts || (my.data.plan && my.data.plan.acts))));
  const bd = await call('o-b', { action: 'qPlanDoc', id: L }); console.log('   领导详情 acts=' + JSON.stringify(bd.data && (bd.data.acts || (bd.data.plan && bd.data.plan.acts))));
  // 改单申请：锁价单本来不许改数（locked 时拦），停在 pending 能不能改
  const base = structuredClone(S.plans); const baseReq = structuredClone(S.requests);
  let e1 = await call('o-s', { action: 'applyPlanChange', planId: L, type: 'edit', reason: '改数', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 11, quotePrice: 1000 }] }, reqId: rid(), _fv: 2 });
  if (!e1.ok) e1 = await call('o-s', { action: 'applyPlanChange', planId: L, reason: '改数', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 11, quotePrice: 1000 }] }, reqId: rid(), _fv: 2 });
  console.log('   停住时申请改数（锁价单 8→11、单价 3300→1000） → ' + (e1.ok ? 'OK ' + JSON.stringify(e1.data) : e1.msg));
  const rq = S.requests.find(x => x.planId === L && x.status === 'pending');
  if (rq) {
    const ap = await call('o-b', { action: 'reviewRequest', id: rq._id, pass: true, reqId: rid(), _fv: 2 });
    console.log('   领导批改单申请 → ' + (ap.ok ? 'OK' : ap.msg));
    p = S.plans.find(x => x._id === L); o = await probe();
    console.log('   改后计划：status=' + p.status + ' issuing=' + p.issuing + ' rows=' + JSON.stringify(p.rows.map(x => [x.weight, x.quotePrice])) + '｜' + fmt(o));
  }
  // 作废申请
  S.plans = structuredClone(base); S.requests = structuredClone(baseReq);
  let w1 = await call('o-s', { action: 'applyPlanWithdraw', planId: L, type: 'withdraw', reason: '不要了', reqId: rid(), _fv: 2 });
  if (!w1.ok) w1 = await call('o-g', { action: 'applyPlanWithdraw', planId: L, reason: '不要了', reqId: rid(), _fv: 2 });
  console.log('   停住时申请作废 → ' + (w1.ok ? 'OK' : w1.msg));
  const rq2 = S.requests.find(x => x.planId === L && x.status === 'pending');
  if (rq2) { const ap = await call('o-b', { action: 'reviewRequest', id: rq2._id, pass: true, reqId: rid(), _fv: 2 }); p = S.plans.find(x => x._id === L); o = await probe(); console.log('   领导批作废 → ' + (ap.ok ? 'OK' : ap.msg) + '｜status=' + p.status + ' issuing=' + p.issuing + '｜' + fmt(o)); }
  console.log(C.bad ? '\nlk13 有 ' + C.bad + ' 处不对' : '\nlk13 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
