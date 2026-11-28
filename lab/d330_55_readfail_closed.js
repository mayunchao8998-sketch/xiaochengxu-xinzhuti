// d330 · 2026-09-26 本机代码：审核 5bv 并进 55 的三处同类失败放行（规格-55 §9）——
// ① custAvailable 读失败不当 0（出库照样能超占）② custTruckCheck「这辆车正在给别的客户办」那次读失败不当没有 ③ 取号热实例记住「没有 counters」只记 60 秒
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙钢铁有限公司', SPEC = 'Φ14×9000', PT = 2.603;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const RID = s => 'r' + require('crypto').createHash('sha1').update('d330-' + s).digest('hex').slice(0, 32);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 40, weight: 104.12 }];
  ['customer_stock_jobs', 'cust_stock_applies', 'orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
}
const out = (truck, p, k) => ({ action: 'submitCustStock', reqId: RID(k), direction: 'out', truck: truck, driver: '司机', driverPhone: '13800000001', rows: [{ spec: SPEC, pieces: p, weight: Number((p * PT).toFixed(3)) }] });
(async () => {
  console.log('\n【d330】55 并进的读失败一律失败关闭');

  seed();
  S.__throwOn = { diff_cases: 'database request timeout' };
  as('o-g'); let r = await api.main(out('晋测B0001', 10, 'avail'));
  S.__throwOn = null;
  ok(!r.ok && S.customer_stock_jobs.length === 0, '★ 55-9① 出库时读冻结差异超时：不按 0 算，拒、不建（' + (r.msg || 'ok') + '）');
  as('o-g'); r = await api.main(out('晋测B0001', 10, 'avail-2'));
  ok(r.ok && S.customer_stock_jobs.length === 1, '55-9①b 读恢复后照常办');

  seed();
  S.customer_stock_jobs.push({ _id: 'hj', customerOpenid: 'o-h', _openid: 'o-h', companyKey: B, company: B, direction: 'in', status: 'keeper_export', truck: '晋测B0002', rows: [{ spec: SPEC, pieces: 1, weight: 2.603 }], logs: [] });
  // 只坏「这辆车此刻正给哪家办着」那次读（按车号、状态，不带公司条件）
  S.__throwNth = { col: 'customer_stock_jobs', skip: 0, when: w => !!w && w.truck === '晋测B0002' && !!w.status && Object.keys(w).length === 2 };
  as('o-g'); r = await api.main({ action: 'submitCustStock', reqId: RID('busy'), direction: 'in', truck: '晋测B0002', driver: '司机', driverPhone: '13800000002', rows: [{ spec: SPEC, pieces: 1, weight: 2.603 }] });
  const fired = S.__throwNth === null;
  S.__throwNth = null;
  ok(fired && !r.ok && S.customer_stock_jobs.filter(j => j.customerOpenid === 'o-g').length === 0, '★ 55-9② 「这辆车正给别家办着」那次读超时：不当没有，拒、不建（触发 ' + fired + '，' + (r.msg || 'ok') + '）');

  seed();
  const realNow = Date.now; let off = 0; Date.now = () => realNow() + off;
  try {
    S.__missing = ['counters'];
    as('o-k'); r = await api.main({ action: 'addOrder', reqId: RID('code-1'), order: { mode: 'in', stockOwner: '', truck: '晋测B0003', date: '2026-09-26', party: '建龙', items: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 30, pieces: 15 }] } });
    ok(r.ok && !(S.counters || []).some(c => /RK/.test(String(c._id))), '（前提）counters 没建时入库登记照常（走 count 兜底取号）');
    S.__missing = [];
    off = 61000;
    as('o-k'); r = await api.main({ action: 'addOrder', reqId: RID('code-2'), order: { mode: 'in', stockOwner: '', truck: '晋测B0004', date: '2026-09-26', party: '建龙', items: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 30, pieces: 15 }] } });
    ok(r.ok && (S.counters || []).some(c => /RK/.test(String(c._id)) && Number(c.seq) >= 1), '★ 55-9③ counters 建好、过了 60 秒：同一实例回到原子取号（counters 里有了取号记录）');
  } finally { Date.now = realNow; }

  console.log(bad ? '\n❌ d330 有 ' + bad + ' 处不对' : '\n✅ d330 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
