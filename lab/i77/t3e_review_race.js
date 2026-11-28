// T3e 审批：批前再核被翻页挤漏时，批后再核兜不兜得住；以及两道都被挤漏时
const C = require('./common');
const { S, ok, seed } = C;
async function run(holds, want) {
  seed(2500, 0, { noNoise: true });
  const vs = 'Φ20×12000', vw = 1;
  S.plans.forEach(p => { p.rows = [{ spec: vs, weight: 1, pieces: 0 }]; });
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: vs, weight: 2560, pieces: 0 }] }];
  const avail = { [vs]: 60 };
  S.plans.push({ _id: 'rv1', schemeCode: 'JHRV1', status: 'pending', mode: 'lock', orgUnit: '仓储物流分公司', customerName: '甲公司', companyKey: '甲公司', salesManager: '业务', salesOpenid: 'o-s', rev: 0,
    rows: [{ cat: '螺纹钢', spec: vs, weight: Number((avail[vs] + vw / 2).toFixed(3)), quotePrice: 3300 }], createTime: new Date() });
  // 在指定的第 k 次 locked 读（按 where 认）之前，把第 1 页里一张 locked 翻成出单中；每次挤漏用一张不同的
  const P = Object.getPrototypeOf(C.stub.database().collection('plans')); const og = P.get;
  let lkReads = 0, flips = 0;
  P.get = async function () { if (this.name === 'plans' && C.isLkRead(this.w)) { lkReads++; if (holds.indexOf(lkReads) >= 0) { const p = S.plans.filter(q => q.status === 'locked')[10]; Object.assign(p, { status: 'pending', issuing: true, issuingAt: Date.now() }); flips++; } } return og.apply(this, arguments); };
  const rv = await C.call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 });
  P.get = og;
  const live = S.orders.filter(o => o.planId === 'rv1' && o.voided !== true).length;
  const occ = {}; S.plans.forEach(p => { if (p.mode !== 'direct' && (p.status === 'locked' || (p.issuing === true && !p.orderId && (p.status === 'pending' || p.status === 'approved')))) p.rows.forEach(r => { occ[r.spec] = (occ[r.spec] || 0) + r.weight; }); });
  const inW = {}, outW = {}; S.orders.filter(o => !o.voided).forEach(o => (o.items || []).forEach(it => { const m = o.mode === 'in' ? inW : o.mode === 'out' ? outW : null; if (m) m[it.spec] = (m[it.spec] || 0) + it.weight; }));
  const net = (inW[vs] || 0) - (outW[vs] || 0) - (occ[vs] || 0);
  console.log('    locked 读 ' + lkReads + ' 次，挤 ' + flips + ' 次；回话：' + (rv.msg || 'ok') + '；未作废单 ' + live + '；' + vs + ' 结存−占用 = ' + net.toFixed(3));
  return { rv, live, net };
}
(async () => {
  let r = await run([2], 'pre only');
  ok(!r.rv.ok && r.live === 0 && r.net > -0.0005, 'e1) 只挤漏批前再核（第 2 次 locked 读前）：批后再核兜住，没超卖');
  r = await run([2, 5], 'both');
  ok(!r.rv.ok && r.live === 0 && r.net > -0.0005, 'e2) 批前、批后两道都在页界挤漏：' + (r.rv.ok ? '批出来了' : '拦住'));
  process.exit(C.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
