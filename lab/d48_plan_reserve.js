// ============ 演练四十八 · 2026-09-05 库存锁死（2026-09-23 B4 改口径：审批完才核减，见下）============
// 场景（用户 2026-09-05 定）：库里 Φ14×9000 只有 72.884 吨。
//   业务经理下 A 计划 50 吨 → pending（还没审批建单，orders 表没动）；
//   紧接着下 B 计划 30 吨（50+30=80 > 72.884）→ 必须被拦，否则超卖成负库存。
//   作废 A 后货放回，B 再下就能过。改自己那张计划不许把自家的货重复扣。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' }
  ];
  S.orders = [
    { _id: 'in1', code: 'RK20260813-01', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
      items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const row = (w, price) => ({ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 10, weight: w, quotePrice: price });

(async function () {
  console.log('\n======== 已下未建单的计划占库存 ========');
  seed();

  // A 计划 50 吨 → pending
  let r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'A-01', channel: 'external', rows: [row(50, 3200)] });
  ok(r.ok === true, 'A 计划 50 吨提交成功');
  const idA = S.plans[0] && S.plans[0]._id;
  ok(S.plans[0] && S.plans[0].status === 'pending', 'A 落 pending（未建单）');
  ok(S.orders.length === 1, 'orders 表没动（还没建提货单）');

  // 2026-09-23 返修 B4（用户定·改口径，覆盖 09-06 铁律9「下计划即锁」）：库存在**领导审批完**才核减，提了计划不扣。
  // 所以 B 30 吨现在能提；超卖防线挪到审批——先批 A（建单扣 50），再批 B 时按「结存 − 已锁」再核，差 7.116 吨被拦。
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'B-01', channel: 'external', rows: [row(30, 3200)] });
  ok(r.ok === true, 'B 计划 30 吨能提（A 还在待批、不占货）' + (r.ok ? '' : '：' + r.msg));
  const idB = r.data && r.data.id;
  r = await call('o-b', { action: 'reviewPlan', id: idA, pass: true, rows: [row(50, 3200)] });
  ok(r.ok === true, '领导批 A：建单扣 50 吨' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-b', { action: 'reviewPlan', id: idB, pass: true, rows: [row(30, 3200)] });
  ok(r.ok === false && /库存不够/.test(r.msg || '') && /差 7\.116 吨/.test(r.msg || ''), '领导批 B：审批时再核，差 7.116 吨被拦：' + (r.msg || ''));
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'C-01', channel: 'external', rows: [row(25, 3200)] });
  ok(r.ok === false && /可用 22\.884 吨/.test(r.msg || ''), 'A 批完后再提 25 吨：对照结存 22.884 被拦：' + (r.msg || ''));

  console.log(bad === 0 ? '\n✅ 全部通过' : ('\n❌ ' + bad + ' 处未过'));
  process.exit(bad === 0 ? 0 : 1);
})();
