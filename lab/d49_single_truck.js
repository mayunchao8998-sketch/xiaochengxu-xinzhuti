// 演练四十九 · 2026-09-06：单车统一走 trucks[1]。前端改版后单车也按"一车一卡"提交，
// 后端多车路要能正确处理"只有 1 辆车"：司机必填、审批建 1 张提货单、车牌司机落到单上。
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
const truck = (extra) => Object.assign({ truckNo: '晋LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234',
  rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] }, extra || {});

(async function () {
  console.log('\n======== 单车走 trucks[1] ========');
  seed();

  // 2026-09-09 晚定：谁提计划谁填齐司机四项（锁价除外），缺证件号 → 拒
  let r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'S-01', channel: 'external',
    trucks: [truck({ driverIdNo: '' })] });
  ok(r.ok === false && /证件号/.test(r.msg || ''), '单车缺证件号被拒：' + (r.msg || ''));
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'S-01L', channel: 'external', lockMode: true,
    trucks: [truck({ truckNo: '', driver: '', driverPhone: '', driverIdNo: '' })] });
  ok(r.ok === true, '锁价单不填司机照收（出提货单前再补）：' + (r.msg || 'ok'));
  S.plans = []; S.counters = [];

  // 完整单车 → pending（业务经理直接提），并推领导（#12）
  stub.__clearSent();
  r = await call('o-s', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'S-01', channel: 'external', customerName: '山西立昂', trucks: [truck()] });
  ok(r.ok === true, '完整单车提交成功');
  const p = S.plans[0];
  ok(p && p.status === 'pending' && p.trucks.length === 1, '落 pending、trucks 1 辆');
  ok(p && p.rows.length === 1 && p.rows[0].pieces === 9, 'flatRows 落库、件数 9');
  ok(stub.__sent().some(x => x.api === 'subscribeMessage.send' && x.arg.touser === 'o-b'), '#12 业务经理直接提→推领导');

  // 领导审批 → 建 1 张提货单，车牌/司机落到单上
  r = await call('o-b', { action: 'reviewPlan', id: p._id, pass: true });
  ok(r.ok === true, '领导审批通过：' + JSON.stringify(r.data || r.msg));
  const out = S.orders.filter(o => o.mode === 'out');
  ok(out.length === 1, '建了 1 张提货单');
  ok(out[0] && out[0].truck === '晋LC4355' && out[0].driver === '王泽', '车牌+司机落到单上：' + (out[0] && out[0].truck) + '/' + (out[0] && out[0].driver));
  ok(out[0] && Math.abs(out[0].totalWeight - 23.427) < 0.001 && /SJTH-/.test(out[0].code || ''), '吨数 23.427、单号 SJTH：' + (out[0] && out[0].code));
  ok(p._id && S.plans[0].status === 'approved', '计划 approved');

  console.log(bad === 0 ? '\n✅ 全部通过' : ('\n❌ ' + bad + ' 处未过'));
  process.exit(bad === 0 ? 0 : 1);
})();
