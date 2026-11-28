// T3 翻页中途计划状态变化：漏算 / 重算
// 2026-10-17 审核：aab144ed（B 组 S）qGuestStock 不再回逐规格 locked，只回已锁合计 lockedTotal；下面按合计核
const C = require('./common');
const { S, call, ok, seed, SPECS, EDGE } = C;
const near = (a, b) => Math.abs(a - b) < 0.0015;
// 2026-09-26 77b 收进 lab：占用改成一次聚合以后只剩一次 plans 读——卡点一律放在那一次聚合上（skip 0），卡住时改库，核这次结果不受影响
async function withHold(skip, mutate, run) {
  let rel; const p = new Promise(r => { rel = r; });
  S.__hold = { col: 'plans', skip: 0, p };
  const pr = run();
  for (let i = 0; i < 2000 && S.__hold; i++) await new Promise(r => setImmediate(r));
  if (S.__hold) throw new Error('hold 没被触发');
  mutate(); rel();
  return pr;
}
const leftOf = (g, s) => ((g.data && g.data.specs) || []).find(x => x.spec === s);
function sumRows(p, s) { return (p.rows || []).filter(r => r.spec === s).reduce((a, r) => a + r.weight, 0); }
(async () => {
  // a) 读 locked 第 2 页前，第 1 页里一张 locked → 出单中（issuePickup 那一翻）
  let { exp, avail } = seed(2500, 0, { noNoise: true });
  const lkList = () => S.plans.filter(p => p.status === 'locked');
  let victim = lkList()[1000];   // 原本在第 2 页第 1 张
  let g = await withHold(1, () => { const p = lkList()[10]; Object.assign(p, { status: 'pending', issuing: true, issuingAt: Date.now() }); }, () => C.call('o-g', { action: 'qGuestStock' }));
  let tot0 = Object.values(exp).reduce((a, b) => a + b, 0), tot1 = Number((g.data && g.data.lockedTotal) || 0);
  const missW = SPECS.concat([EDGE]).reduce((a, s) => a + sumRows(victim, s), 0);
  ok(near(tot0, tot1), 'a) locked→出单中 发生在两页之间：占用合计 期望 ' + tot0.toFixed(3) + ' 实得 ' + tot1.toFixed(3) + '（差 ' + (tot0 - tot1).toFixed(3) + '，被挤过页界那张 ' + victim._id + ' 合计 ' + missW.toFixed(3) + '）');
  // b) 读 locked 第 2 页前，第 1 页里一张 locked 被退回 / 撤销（不再占用）→ 期望少这张；实际还多漏一张
  ({ exp } = seed(2500, 0, { noNoise: true }));
  victim = lkList()[1000];
  let gone;
  g = await withHold(1, () => { gone = lkList()[10]; gone.status = 'rejected'; }, () => C.call('o-g', { action: 'qGuestStock' }));
  tot0 = Object.values(exp).reduce((a, b) => a + b, 0);
  tot1 = Number((g.data && g.data.lockedTotal) || 0);
  const goneW = gone.rows.reduce((a, r) => a + r.weight, 0), vW = victim.rows.reduce((a, r) => a + r.weight, 0);
  console.log('    b) 期望（撤掉前）' + tot0.toFixed(3) + '，或撤掉后 ' + (tot0 - goneW).toFixed(3) + '；实得 ' + tot1.toFixed(3) + '；被挤漏那张 ' + vW.toFixed(3));
  ok(near(tot1, tot0) || near(tot1, tot0 - goneW), 'b) locked→退回 发生在两页之间：实得是两种合法值之一');
  // c) 新锁一张（在第 1 页之前的位置）
  ({ exp } = seed(2500, 0, { noNoise: true }));
  S.plans.unshift({ _id: 'aaa-new', status: 'pending', mode: 'lock', rows: [{ spec: SPECS[0], weight: 7 }] });
  g = await withHold(1, () => { S.plans[0].status = 'locked'; }, () => C.call('o-g', { action: 'qGuestStock' }));
  tot0 = Object.values(exp).reduce((a, b) => a + b, 0);
  tot1 = Number((g.data && g.data.lockedTotal) || 0);
  ok(near(tot1, tot0) || near(tot1, tot0 + 7), 'c) 新锁一张插在已读区：实得 ' + tot1.toFixed(3) + '（旧 ' + tot0.toFixed(3) + ' / 新 ' + (tot0 + 7).toFixed(3) + '），无重复算');
  // d) locked 读完、读 issuing 前，一张出单中退回已锁（pickupBackToLocked / issuingSweep）
  ({ exp } = seed(1500, 500, { noNoise: true }));
  const isgList = () => S.plans.filter(p => p.issuing === true);
  let back;
  g = await withHold(2, () => { back = isgList()[5]; Object.assign(back, { status: 'locked', lockMode: true, issuing: false }); }, () => C.call('o-g', { action: 'qGuestStock' }));
  tot0 = Object.values(exp).reduce((a, b) => a + b, 0);
  tot1 = Number((g.data && g.data.lockedTotal) || 0);
  ok(near(tot1, tot0), 'd) 出单中→退回已锁 夹在两次查询之间：期望 ' + tot0.toFixed(3) + ' 实得 ' + tot1.toFixed(3) + '（差 ' + (tot0 - tot1).toFixed(3) + '）');
  // d2) 同上但只有 10 张计划（不翻页也有）
  ({ exp } = seed(8, 2, { noNoise: true }));
  g = await withHold(1, () => { back = isgList()[0]; Object.assign(back, { status: 'locked', lockMode: true, issuing: false }); }, () => C.call('o-g', { action: 'qGuestStock' }));
  tot0 = Object.values(exp).reduce((a, b) => a + b, 0);
  tot1 = Number((g.data && g.data.lockedTotal) || 0);
  ok(near(tot1, tot0), 'd2) 同 d 但只 10 张（与翻页无关，77 前就有）：期望 ' + tot0.toFixed(3) + ' 实得 ' + tot1.toFixed(3));
  // e) 审批：批前再核被 a) 那种挤漏骗过，批后再核能不能兜住
  ({ exp, avail } = seed(2500, 0, { noNoise: true }));
  victim = lkList()[1000];
  const vs = victim.rows[0].spec, vw = sumRows(victim, vs);
  S.plans.push({ _id: 'rv1', schemeCode: 'JHRV1', status: 'pending', mode: 'lock', orgUnit: '仓储物流分公司', customerName: '甲公司', companyKey: '甲公司', salesManager: '业务', salesOpenid: 'o-s', rev: 0,
    rows: [{ cat: '螺纹钢', spec: vs, weight: Number((avail[vs] + vw / 2).toFixed(3)), quotePrice: 3300 }], createTime: new Date() });
  // plans 读序：doc(rv1) 走 doc().get 也过 holdHook → skip 计数含它；先数一下
  let reads = 0; const P = Object.getPrototypeOf(C.stub.database().collection('plans')); const og = P.get;
  P.get = function () { if (this.name === 'plans') reads++; return og.apply(this, arguments); };
  const rv = await withHold(1, () => { const p = lkList()[10]; Object.assign(p, { status: 'pending', issuing: true, issuingAt: Date.now() }); }, () => C.call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 }));
  P.get = og;
  const live = S.orders.filter(o => o.planId === 'rv1' && o.voided !== true).length;
  ok(!rv.ok && live === 0, 'e) 审批时批前再核被挤漏（想要 可用+' + (vw / 2).toFixed(3) + '）：' + rv.msg + '；未作废单 ' + live);
  process.exit(C.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
