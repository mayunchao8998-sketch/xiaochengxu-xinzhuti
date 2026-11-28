// d464 · 2026-09-28 代码：C3 补演练 c（审核 09-28 派）——审批页通知分清「计划卡」和「申请卡」（真生命周期）
//   计划卡（approve 待批计划）→ detail?plan=；申请卡 → 它挂的出库单 detail?id=；没挂单的申请只高亮不跳。
//   单号口径（服务端）：计划号 JH-年月-流水（nextPlanCode），出库单 RK / SJTH- / ZF 开头（CODE_PREFIX），两类不会同号；
//   唯一同号的是「计划类申请」（kind:'plan'，卡上号 = planCode = 计划号）——待批计划上提的改单 / 作废申请和计划卡同时在待办里。
//   此时服务端两条通知都只带计划号（sendApproveNotice orderCode = plan.schemeCode），前端分不出是哪张卡：一律进这张计划的详情（同一张计划，不串到别的单）。
// 反证：把页面的比对改坏再跑同一场景，判据必须红——① 只比流水号（后三位）→ 相近号串单；② 申请卡一律进计划详情 → 挂单的申请进错；③ 同号时申请卡优先 → 不进计划详情。
const L = require('./c3life');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const show = () => '[' + L.sim.stack.map(s => s.url).join(', ') + ']';
const P1 = 'JH-202609-001', P2 = 'JH-202609-011', O1 = 'SJTH-202609-001';
const plans = [{ _id: 'p1', schemeCode: P1 }, { _id: 'p2', schemeCode: P2 }];
const REQ = {
  order: { _id: 'q1', kind: 'order', type: 'edit', orderCode: O1, orderId: 'o1', status: 'pending' },
  planOnPending: { _id: 'q2', kind: 'plan', type: 'edit', planCode: P1, orderCode: P1, orderId: '', planId: 'p1', planStatus: 'pending', status: 'pending' },
  planOnApproved: { _id: 'q3', kind: 'plan', type: 'edit', planCode: 'JH-202609-005', orderCode: 'SJTH-202609-005', orderId: 'o5', planId: 'p5', planStatus: 'approved', status: 'pending' },
  withdraw: { _id: 'q4', kind: 'plan', type: 'withdraw', planCode: 'JH-202609-007', orderCode: 'JH-202609-007', planId: 'p7', status: 'pending' }
};
// 审批页：待批计划 = plans，待办申请 = reqs；mutate 给页面换一个改坏的 applyTodoLocate
async function run(locate, reqs, mutate) {
  L.reset();
  const p = L.open('approve', {});
  const base = L.PAGES.approve.data;
  p.__opt.reqs = reqs;
  L.PAGES.approve.data = (o, a, d) => a === 'qPlans' && d.status === 'pending' ? plans.slice() : base(o, a, d);
  if (mutate) {
    const src = mutate(p.applyTodoLocate.toString());
    p.applyTodoLocate = new Function('require', 'return function ' + src)(() => L.TL);
  }
  try {
    L.sim.set(['/pages/approve/index']);
    p.onLoad({ locate: encodeURIComponent(locate) }); p.onShow();
    await L.wait(450); await L.sim.settle();
  } finally { L.PAGES.approve.data = base; }
  L.stop(p);
  return p;
}
const went = url => L.navs().length === 1 && L.sim.stack.length === 2 && L.sim.stack[1].url === url;
const stay = () => !L.navs().length && L.sim.stack.length === 1;
const D = q => '/pages/detail/index?' + q + '&from=approve';
const TAIL3 = s => s.replace(/set\[r\.code\]/, 'Object.keys(set).some(function (c) { return String(r.code).slice(-3) === c.slice(-3); })')
  .replace(/set\[p\.schemeCode\]/, 'Object.keys(set).some(function (c) { return String(p.schemeCode).slice(-3) === c.slice(-3); })');
const REQ_AS_PLAN = s => s.replace("(rq.orderId ? '/pages/detail/index?id=' + rq.orderId + '&from=approve' : '')", "'/pages/detail/index?plan=' + rq._id + '&from=approve'");
const REQ_FIRST = s => s.replace("pl ? '/pages/detail/index?plan=' + pl._id + '&from=approve' : (rq.orderId ? '/pages/detail/index?id=' + rq.orderId + '&from=approve' : '')",
  "rq ? (rq.orderId ? '/pages/detail/index?id=' + rq.orderId + '&from=approve' : '') : '/pages/detail/index?plan=' + pl._id + '&from=approve'");
(async function () {
  console.log('\n【d464】C3 c：审批页 计划卡 / 申请卡 不串');
  // 改坏的三个版本真的改到了（替换没落空）
  const src = L.open('approve', {}).applyTodoLocate.toString();
  ok(TAIL3(src) !== src && REQ_AS_PLAN(src) !== src && REQ_FIRST(src) !== src, '反证用的三处改坏都命中页面原文');

  console.log('\n· 相近号：计划卡 ' + P1 + ' / ' + P2 + '，出库单申请 ' + O1);
  let p = await run(P1, [REQ.order]);
  ok(went(D('plan=p1')) && p.data.focusCode === P1, '计划通知 ' + P1 + ' → 计划详情 ' + show());
  p = await run(O1, [REQ.order]);
  ok(went(D('id=o1')) && p.data.focusCode === O1, '申请通知 ' + O1 + ' → 挂的出库单详情 ' + show());
  p = await run(P2, [REQ.order]);
  ok(went(D('plan=p2')), '相近计划号 ' + P2 + ' → 它自己的计划详情 ' + show());
  p = await run(O1, [REQ.order], TAIL3);
  ok(!went(D('id=o1')), '反证①：只比流水号 → 申请通知串进计划详情，判红 ' + show());

  console.log('\n· 计划类申请挂了出库单（已批计划改单）');
  p = await run('JH-202609-005', [REQ.order, REQ.planOnApproved]);
  ok(went(D('id=o5')), '计划类申请 JH-202609-005（计划已批，不在待批计划里）→ 挂的出库单 ' + show());
  p = await run('JH-202609-005', [REQ.order, REQ.planOnApproved], REQ_AS_PLAN);
  ok(!went(D('id=o5')), '反证②：申请卡一律进计划详情 → 判红 ' + show());

  console.log('\n· 计划类申请没挂出库单（撤回申请）');
  p = await run('JH-202609-007', [REQ.withdraw]);
  ok(stay() && p.data.focusCode === 'JH-202609-007', '撤回申请没挂单：只高亮不跳 ' + show());

  console.log('\n· 同号：待批计划 ' + P1 + ' 和它上面的改单申请同在待办');
  p = await run(P1, [REQ.order, REQ.planOnPending]);
  ok(went(D('plan=p1')), '通知 ' + P1 + ' → 这张计划的详情（计划卡和申请卡是同一张计划；申请没挂单）' + show());
  ok(L.sim.stack[1] && !/p2|id=/.test(L.sim.stack[1].url), '没串到相近计划 ' + P2 + '、没串到出库单申请');
  p = await run(P1, [REQ.order, REQ.planOnPending], REQ_FIRST);
  ok(!went(D('plan=p1')), '反证③：同号时申请卡优先 → 不进计划详情，判红 ' + show());

  console.log('\n· 已知限制（记录，不计失败）：同号时服务端两条通知 locate 都是计划号，前端分不出来自计划卡还是申请卡，一律进这张计划的详情');
  console.log('\n' + (bad ? '❌ d464 失败 ' + bad + ' 项' : '✅ d464 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
