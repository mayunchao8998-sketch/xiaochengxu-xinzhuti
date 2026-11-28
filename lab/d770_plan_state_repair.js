// d770 · 乙档① 运维修计划状态（docs/自主修改能力盘点-20260918.md「计划状态修复：看到当前状态、可强制退回上一态，留痕」）
// 只给运维；去向由服务端算（前端不能选）；名下还有没作废的提货单拒；带所见版本；留痕三处（计划 logs、repairs、运维审计一条）；不动金额、行
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const ROWS = [{ spec: 'FAKE_Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }];
const PREV = { reviewBy: 'FAKE_原批准人', reviewByOpenid: 'o-FAKEboss', reviewNote: '同意', reviewTime: new Date('2026-09-30') };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'b', _openid: 'o-FAKEboss', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-FAKEsales', name: 'FAKE_业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-FAKEkeeper', name: 'FAKE_库管', role: 'keeper', status: 'active', phoneVerified: true }
  ];
  S.plans = [
    // P1：锁价转提货卡在「待审批 + 出单中」，没建成单
    { _id: 'P1', schemeCode: 'JH-FAKE-1', status: 'pending', issuing: true, issuingAt: Date.now(), lockPlanDate: '2026-09-29', planDate: '2026-10-04', issuingPrev: PREV, rows: ROWS, rev: 3, salesOpenid: 'o-FAKEsales', reviewBy: '' },
    // P2：已批准、名下单都作废了（普通计划）
    { _id: 'P2', schemeCode: 'JH-FAKE-2', status: 'approved', orderId: 'O2', code: 'CK-FAKE-2', saleCode: 'XS-FAKE-2', rows: ROWS, rev: 5, reviewBy: 'FAKE_领导', reviewByOpenid: 'o-FAKEboss', reviewTime: new Date() },
    // P3：已批准、名下还有没作废的单
    { _id: 'P3', schemeCode: 'JH-FAKE-3', status: 'approved', orderId: 'O3', code: 'CK-FAKE-3', rows: ROWS, rev: 2 },
    // P4：出单中标记残留、单已建好
    { _id: 'P4', schemeCode: 'JH-FAKE-4', status: 'approved', issuing: true, orderId: 'O4', rows: ROWS, rev: 7 },
    // P5：正常待审批
    { _id: 'P5', schemeCode: 'JH-FAKE-5', status: 'pending', rows: ROWS, rev: 1 },
    // P6：已批准、单作废了、但挂着批后核超卖
    { _id: 'P6', schemeCode: 'JH-FAKE-6', status: 'approved', orderId: 'O6', rows: ROWS, rev: 1, ovHold: { kind: 'reviewPlan', orderIds: ['O6'] } },
    // P7：锁价转来的、已批准、单作废了
    { _id: 'P7', schemeCode: 'JH-FAKE-7', status: 'approved', orderId: 'O7', lockPlanDate: '2026-09-28', planDate: '2026-10-02', issuingPrev: PREV, rows: ROWS, rev: 4, reviewBy: 'FAKE_业务' }
  ];
  S.orders = [
    { _id: 'O2', code: 'CK-FAKE-2', planId: 'P2', mode: 'out', voided: true, totalWeight: 10, totalAmount: 31000 },
    { _id: 'O3', code: 'CK-FAKE-3', planId: 'P3', mode: 'out', voided: false, totalWeight: 10 },
    { _id: 'O4', code: 'CK-FAKE-4', planId: 'P4', mode: 'out', voided: false, totalWeight: 10 },
    { _id: 'O6', code: 'CK-FAKE-6', planId: 'P6', mode: 'out', voided: true },
    { _id: 'O7', code: 'CK-FAKE-7', planId: 'P7', mode: 'out', voided: true }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.reqResults = [];
}
const P = id => S.plans.find(p => p._id === id);
const rep = (id, x) => Object.assign({ action: 'repairPlanState', planId: id, reason: '演练修状态', seenRev: Number(P(id).rev || 0) }, x || {});

(async function () {
  console.log('\n【d770】乙档① 运维修计划状态');
  seed();
  let r;
  console.log('\n① 只给运维：领导、业务经理、库管看和改都拒');
  for (const w of ['o-FAKEboss', 'o-FAKEsales', 'o-FAKEkeeper']) {
    r = await call(w, { action: 'qPlanRepair', planId: 'P1' });
    ok(!r.ok, w + ' 看修复信息被拒：' + r.msg);
    r = await call(w, rep('P1'));
    ok(!r.ok && P('P1').status === 'pending', w + ' 修状态被拒，计划不动：' + r.msg);
  }

  console.log('\n② 出单中卡住、没单 → 放回已锁，原批准人留痕放回');
  r = await call('o-FAKEadmin', { action: 'qPlanRepair', planId: 'P1' });
  ok(r.ok && r.data.to === 'locked' && r.data.how === 'backLocked' && r.data.live === 0, '看得到当前状态和唯一去向：' + JSON.stringify(r.data));
  ok(!JSON.stringify(r.data).includes('o-FAKE'), '回包里没有 openid');
  r = await call('o-FAKEadmin', rep('P1', { reason: '' }));
  ok(!r.ok && P('P1').status === 'pending', '不写原因拒：' + r.msg);
  r = await call('o-FAKEadmin', rep('P1', { seenRev: undefined }));
  ok(!r.ok && P('P1').status === 'pending', '没带所见版本拒：' + r.msg);
  r = await call('o-FAKEadmin', rep('P1', { seenRev: 1 }));
  ok(!r.ok && P('P1').status === 'pending', '所见版本过期拒：' + r.msg);
  r = await call('o-FAKEadmin', rep('P1', { to: 'approved' }));
  const p1 = P('P1');
  ok(r.ok && p1.status === 'locked' && p1.issuing === false && p1.lockMode === true, '放回已锁，前端带的 to 不认：' + (r.ok ? p1.status : r.msg));
  ok(p1.planDate === '2026-09-29' && p1.lockPlanDate === '', '锁价那天放回 planDate：' + p1.planDate);
  ok(p1.reviewBy === 'FAKE_原批准人' && p1.reviewByOpenid === 'o-FAKEboss', '原批准人留痕放回');
  ok(Array.isArray(p1.repairs) && p1.repairs.length === 1 && p1.repairs[0].from === 'pending' && p1.repairs[0].to === 'locked' && p1.repairs[0].reason === '演练修状态', '计划上记了 repairs 一笔');
  ok((p1.logs || []).some(l => l.act === '运维修计划状态'), '计划 logs 一笔');
  ok(p1.rev === 4, 'rev +1：' + p1.rev);
  ok(JSON.stringify(p1.rows) === JSON.stringify(ROWS), '明细（数量、价）一字不动');
  const au = S.oplogs.filter(x => x.action === 'repairPlanState' && x.result === 'ok');
  ok(au.length === 1 && /计划状态修复/.test(au[0].act + au[0].note) && au[0].before && au[0].before.status === 'pending' && au[0].after.status === 'locked', '运维审计恰好一条，带改前改后：' + au.length);
  ok(!JSON.stringify(S.oplogs).includes('o-FAKEadmin'), '审计里运维 openid 打码');
  r = await call('o-FAKEadmin', rep('P1'));
  ok(!r.ok && P('P1').status === 'locked', '修好后再修：没有可修的：' + r.msg);

  console.log('\n③ 已批准、名下单都作废了 → 退回待审批，单号、批准人清掉');
  r = await call('o-FAKEadmin', rep('P2'));
  const p2 = P('P2');
  ok(r.ok && p2.status === 'pending' && p2.orderId === '' && p2.code === '' && (p2.orderIds || []).length === 0 && p2.reviewBy === '' && p2.reviewByOpenid === '', '退回待审批：' + (r.ok ? p2.status : r.msg));
  ok(S.orders.find(o => o._id === 'O2').totalAmount === 31000 && S.orders.find(o => o._id === 'O2').voided === true, '作废单原样（金额、作废都不动）');

  console.log('\n④ 名下还有没作废的单 → 拒，什么都不动');
  const before3 = JSON.stringify(P('P3'));
  r = await call('o-FAKEadmin', rep('P3'));
  ok(!r.ok && /先作废/.test(r.msg) && JSON.stringify(P('P3')) === before3, '拒：' + r.msg);

  console.log('\n⑤ 出单中标记残留、单已建 → 只清标记，状态不变');
  r = await call('o-FAKEadmin', rep('P4'));
  ok(r.ok && P('P4').status === 'approved' && P('P4').issuing === false && P('P4').orderId === 'O4', '只清出单中：' + (r.ok ? r.data.how : r.msg));

  console.log('\n⑥ 状态正常的、挂着超卖核实的 → 拒');
  r = await call('o-FAKEadmin', rep('P5'));
  ok(!r.ok && P('P5').status === 'pending', '正常计划没有可修的：' + r.msg);
  r = await call('o-FAKEadmin', rep('P6'));
  ok(!r.ok && P('P6').status === 'approved' && /核实/.test(r.msg), '挂着批后核超卖拒：' + r.msg);

  console.log('\n⑦ 锁价转来的已批准、单作废了 → 退回已锁（不是待审批）');
  r = await call('o-FAKEadmin', rep('P7'));
  const p7 = P('P7');
  ok(r.ok && p7.status === 'locked' && p7.planDate === '2026-09-28' && p7.reviewBy === 'FAKE_原批准人' && p7.orderId === '', '退回已锁：' + (r.ok ? p7.status : r.msg));

  console.log('\n【d770】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
