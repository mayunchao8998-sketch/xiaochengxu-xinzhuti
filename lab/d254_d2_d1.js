// d254 · 第 6 批：D2 多车一张申请 · D1 批次货位 / 先进先出（演练断言-第5-8批 第 6 批；设计 09-24 草稿，给代码抄进 lab/）
// 字段 applyCode / batch / slot / alloc 按规格写；代码定了别的名字就改这里
// 草稿：第 6 批还没做，现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const KR = () => 'r' + Math.random().toString(16).slice(2).padEnd(16, '0') + Math.random().toString(16).slice(2).padEnd(16, '0');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ12×12', pieces: 30, weight: 11.4, batch: '0918-01-1', slot: 'A1', date: '2026-09-18' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ12×12', pieces: 30, weight: 11.4, batch: '0922-03-1', slot: 'B2', date: '2026-09-22' },
    { companyKey: B, customerOpenid: 'o-g2', direction: 'in', spec: 'Φ12×12', pieces: 30, weight: 11.4, batch: '0917-09-1', slot: 'C3', date: '2026-09-17' }];
  S.customer_stock_jobs = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const two = { direction: 'in', trucks: [
  { truck: '晋测·A0001', driver: '司机一', driverPhone: '10000000001', rows: [{ spec: 'Φ16×12', pieces: 40, weight: 16 }] },
  { truck: '晋测·A0002', driver: '司机二', driverPhone: '10000000002', rows: [{ spec: 'Φ16×12', pieces: 40, weight: 16 }] }] };
(async () => {
  console.log('\n【d254】D2 / D1');

  console.log('\nD2 一张申请多车');
  seed();
  const K = KR();
  as('o-g'); let r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K }, two));
  const js = S.customer_stock_jobs;
  ok(r.ok && js.length === 2 && js[0].applyCode && js[0].applyCode === js[1].applyCode, '一张申请两车：两条按车 job，共用 applyCode（' + (r.msg || js.length) + '）');
  as('o-g'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K }, two));
  ok(S.customer_stock_jobs.length === 2, '同一编号断网重交：不多建');
  seed();
  // 2026-09-24 云会话代码抄进：车锁 _id 按代码是 cslock_truck_ + sha1(车号) 前 20 位；占排序靠后的那把（前面那把会先拿到，要放）
  const lid = t => 'cslock_truck_' + require('crypto').createHash('sha1').update(t).digest('hex').slice(0, 20);
  S.counters.push({ _id: [lid('晋测·A0001'), lid('晋测·A0002')].sort()[1], kind: 'csLock', owner: 'other', t: Date.now() });
  as('o-g'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: KR() }, two));
  ok(!r.ok && !/请填写车号/.test(r.msg || '') && S.counters.filter(c => c.kind === 'csLock' && c.owner !== 'other').length === 0, '一辆车被占着：整单拒「这几辆车正在办别的业务」，已拿的锁全放（' + r.msg + '）');

  console.log('\nD1 批次货位 / 先进先出');
  seed();
  as('o-g'); r = await api.main({ action: 'submitCustStock', reqId: KR(), direction: 'out', truck: '晋测·A0009', driver: '司机', driverPhone: '10000000009',
    rows: [{ spec: 'Φ12×12', pieces: 32, weight: 12, batch: '0922-03-1' }] });
  const j = S.customer_stock_jobs[0] || {};
  const al = j.alloc || [];
  ok(r.ok && al.length === 2 && al[0].batch === '0918-01-1' && Math.abs(al[0].weight - 11.4) < 1e-6 && al[1].batch === '0922-03-1' && Math.abs(al[1].weight - 0.6) < 1e-6,
    '先进先出预分配：0918-01-1 11.4 吨 + 0922-03-1 0.6 吨（' + JSON.stringify(al) + '）');
  ok(al.length > 0 && !al.some(x => x.batch === '0917-09-1'), '不跨客户：测试乙的批次不进分配');
  ok(al.length > 0 && al[0].batch === '0918-01-1', '客户带的批次服务端不认（只认规格，仍从最早批次分）');

  console.log(bad ? '\n❌ d254 有 ' + bad + ' 处不对' : '\n✅ d254 全部通过');
  process.exit(bad ? 1 : 0);
})();
