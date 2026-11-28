// lk17 · 普通计划批后再核：读失败 → 回滚；回滚写也失败 → 回什么话、编号记成什么、账上留下什么
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, DB } = C;
const QP = Object.getPrototypeOf(DB.collection('plans')); const od = QP.doc;
let failVoid = false, armAfterAdd = false;
const oa = QP.add; QP.add = async function (o) { const x = await oa.call(this, o); if (armAfterAdd && this.name === 'orders' && o && o.data && o.data.planId) { armAfterAdd = false; S.__throwOn = { plans: 'database request timeout (lk17 post)' }; } return x; };
QP.doc = function (id) { const d = od.call(this, id); const u = d.update; const nm = this.name;
  d.update = async function (o) { if (failVoid && nm === 'orders' && o && o.data && o.data.voided === true) { const e = new Error('database request timeout (lk17 void)'); e.errCode = -501001; throw e; } return u.call(this, o); }; return d; };
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
(async () => {
  for (const mode of ['读失败·回滚成功', '读失败·回滚也失败']) {
    reset(20);
    const r0 = await sub(5); const P = r0.data.id;
    // 批前：lk + isg 两次读正常；批后：lk 读坏
    armAfterAdd = true;
    failVoid = mode.indexOf('也失败') >= 0;
    const K = rid();
    const r = await call('o-b', { action: 'reviewPlan', id: P, pass: true, reqId: K, _fv: 2 });
    failVoid = false; delete S.__throwOn; armAfterAdd = false;
    const p = S.plans.find(x => x._id === P); const live = S.orders.filter(o => o.planId === P && !o.voided).length;
    const rec = (S.reqResults || []).find(z => z._id === K) || {};
    const o = await probe();
    console.log('【' + mode + '】 → ' + JSON.stringify({ ok: r.ok, unknown: r.unknown, msg: r.msg }));
    console.log('   计划 status=' + p.status + ' orderId=' + JSON.stringify(p.orderId) + ' 有效出库单=' + live + ' reqResults.code=' + rec.code + '｜' + fmt(o));
    if (failVoid || mode.indexOf('也失败') >= 0) ok(r.unknown === true || rec.code !== 'rejected', '回滚没做完时不该记成「拒绝」（实际 code=' + rec.code + '）');
    else ok(!r.ok && p.status === 'pending' && live === 0, '回滚成功：待审批、没有有效单');
  }
  console.log(C.bad ? '\nlk17 有 ' + C.bad + ' 处不对' : '\nlk17 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
