// d121 · 提交/改单/确认三条路都要把系统发的单号带回来（2026-09-20）。
// 病根：号在 api:3217 就发了（「我们的编号，系统发」），返回值里却没有——
// 于是"提交结果"第一段（单号）根本没数据可填。**不是前端没写，是数据没回来。**
// 硬规矩：带回来用的是**已经算好的那个**，绝不再调一次 nextPlanCode——号是递增的，多调一次台账上就留一个空号。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return await api.main(ev); };

const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 10, pieces: 4, quotePrice: 3300 }];
const TRUCK = [{ truckNo: '晋M12345', driver: '张三', driverPhone: '13850000001', driverIdNo: '140881199001011234', rows: ROWS }];

(async () => {
  console.log('【d121】计划单号要带回来');
  S.users = [
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', orgUnit: '贸易分公司', company: '山西立昂钢铁有限公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false,
    items: [{ spec: 'Φ16×9000', weight: 500, pieces: 200, settled: true, costPrice: 3000, costAmount: 1500000 }] }];
  S.plans = [];

  console.log('\n① 业务经理提交：id / status / schemeCode 三样都要有');
  const r1 = await call('o-s', { action: 'submitPlan', trucks: TRUCK, salesManager: '李杰',
    projectName: '演练项目', address: '山西省运城市闻喜县', delivery: 'self', customerName: '山西立昂钢铁有限公司' });
  ok(r1.ok, 'submitPlan 通' + (r1.ok ? '' : '：' + r1.msg));
  ok(r1.ok && r1.data && r1.data.id, '带回 id');
  ok(r1.ok && r1.data && r1.data.status, '带回 status　得 ' + (r1.data && r1.data.status));
  ok(r1.ok && r1.data && /^[A-Z]+-\d{6}-\d+$/.test(String(r1.data.schemeCode || '')),
     '带回 schemeCode 且是系统发的号　得 ' + (r1.data && r1.data.schemeCode));
  const planned = S.plans.filter(p => p._id === (r1.data || {}).id)[0];
  ok(planned && planned.schemeCode === (r1.data || {}).schemeCode,
     '带回来的号 === 落库的号（不是又发了一个新号）　库里 ' + (planned && planned.schemeCode));

  console.log('\n② 客户提交 → 客户改单：号不变、且带回来');
  const r2 = await call('o-g', { action: 'submitPlan', trucks: TRUCK, salesManager: '李杰',
    projectName: '客户项目', address: '山西省运城市闻喜县', delivery: 'self' });
  ok(r2.ok && r2.data.schemeCode, '客户提交也带回号　得 ' + (r2.data && r2.data.schemeCode));
  const pid = r2.data.id, code0 = r2.data.schemeCode;
  const r3 = await call('o-g', { action: 'updateMyPlan', planId: pid, trucks: TRUCK, salesManager: '李杰',
    projectName: '客户项目改', address: '山西省运城市闻喜县', delivery: 'self' });
  ok(r3.ok, 'updateMyPlan 通' + (r3.ok ? '' : '：' + r3.msg));
  ok(r3.ok && r3.data && r3.data.schemeCode === code0, '改单带回同一个号（客户改单不另发号）　得 ' + (r3.data && r3.data.schemeCode));
  ok(r3.ok && r3.data && r3.data.status, '改单也带回 status　得 ' + (r3.data && r3.data.status));

  console.log('\n③ 业务经理确认：号不变、且带回来');
  const r4 = await call('o-s', { action: 'confirmPlan', planId: pid, trucks: TRUCK, salesManager: '李杰',
    projectName: '客户项目改', address: '山西省运城市闻喜县', delivery: 'self' });
  ok(r4.ok, 'confirmPlan 通' + (r4.ok ? '' : '：' + r4.msg));
  ok(r4.ok && r4.data && r4.data.schemeCode === code0, '确认带回同一个号　得 ' + (r4.data && r4.data.schemeCode));

  console.log('\n④ 字段名统一（同一个文件里不能一处叫 code 一处叫 schemeCode）');
  [r1, r2, r3, r4].forEach((r, i) => {
    ok(!r.ok || !(r.data && r.data.code && !r.data.schemeCode), '第 ' + (i + 1) + ' 条返回没有只给 code 不给 schemeCode 的情况');
  });

  console.log(bad ? `\n❌ d121 有 ${bad} 处不对` : '\n✅ d121 全部通过');
  process.exit(bad ? 1 : 0);
})();
