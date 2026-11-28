// d295 · 2026-09-24 云会话代码：同步线 S3 稳定键（规格-S3S4S6 §一之二；同步线云端施工单 2-3、2-4、5-1、6-3；d264 草稿里 S3 那几条动态化）
// 建单发 vehicleId / lineId（出库单、批准订正新建单、客户存货单车 / 多车）；改单原行保留 lineId、新增行新 lineId、删行留墓碑、rev + 1；
// 客户存货改单同规格保留；历史回填迁移：只回填能唯一证明的、分不出的进待核、默认只空跑、真写三道闸
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const A = '山西测试甲钢铁有限公司';
const KID = /^l[0-9a-f]{12}$/, VID = /^v[0-9a-f]{12}$/;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '领导甲', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: A, companyKey: A, companyRole: 'owner' }];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.plans = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = []; S.diff_cases = [];
  S.orders = [{ _id: 'O1', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-010', party: '测试客户', salesOpenid: 'o-s', salesManager: '业务甲',
    truck: '晋测·A0001', channel: 'external', payStatus: 'paid', totalWeight: 30, totalPieces: 12, totalSale: 99000, rev: 1,
    items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300, lineId: 'l000000000001' }, { spec: 'Φ18×9000', weight: 20, pieces: 8, salePrice: 3300, lineId: 'l000000000002' }], logs: [] }];
}
const O = id => S.orders.find(o => o._id === id);

(async () => {
  console.log('\n【d295】S3 稳定键');

  console.log('\n一 · 建单发键');
  seed();
  let r = await call('o-s', { action: 'addOrder', order: { mode: 'out', truck: '晋测·B0001', date: '2026-09-10', party: '测试客户', channel: 'external',
    items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300 }, { spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 3300 }] } });
  const n1 = O(r.data && r.data.id) || {};
  ok(r.ok && VID.test(n1.vehicleId || '') && (n1.items || []).every(x => KID.test(x.lineId || '')) && n1.items[0].lineId !== n1.items[1].lineId && n1.rev === 1, '出库单建单：vehicleId、每行不同的 lineId（不可猜 12 位）、rev 1');
  r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋测·C0001', driver: '司机', driverPhone: '10000000001', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }] });
  const cj = S.customer_stock_jobs[0] || {};
  ok(r.ok && VID.test(cj.vehicleId || '') && (cj.rows || []).every(x => KID.test(x.lineId || '')), '客户存货单车：vehicleId、每行 lineId（d264 草稿两条）');
  r = await call('o-g', { action: 'submitCustStock', direction: 'in', trucks: [{ truck: '晋测·C0002', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }] }, { truck: '晋测·C0003', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }] }] });
  const two = S.customer_stock_jobs.filter(j => j.applyCode);
  ok(r.ok && two.length === 2 && two[0].vehicleId !== two[1].vehicleId && two.every(j => VID.test(j.vehicleId)), '客户存货多车：每车各自的 vehicleId');

  console.log('\n二 · 改单保键、新行新键、删行墓碑');
  seed();
  r = await call('o-k', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '删掉 Φ18、改 Φ16 吨数、加一行 Φ20',
    changes: { items: [{ spec: 'Φ16×9000', weight: 12, pieces: 5, salePrice: 3300 }, { spec: 'Φ20×9000', weight: 8, pieces: 3, salePrice: 3300 }] } });
  const rr = await call('o-b', { action: 'reviewRequest', id: r.data && r.data.id, pass: true });
  const o1 = O('O1');
  ok(rr.ok && o1.items[0].lineId === 'l000000000001' && o1.items[0].weight === 12, '原来那行（Φ16）改了吨数，保留原 lineId（没带键：同规格同车唯一一行才接）');
  ok(KID.test(o1.items[1].lineId || '') && o1.items[1].lineId !== 'l000000000002', '新增行 Φ20 用新 lineId（不接被删那行的）');
  ok((o1.lineTombs || []).length === 1 && o1.lineTombs[0].lineId === 'l000000000002' && o1.lineTombs[0].deleted === true && o1.lineTombs[0].deletedBy === '领导甲' && /删掉/.test(o1.lineTombs[0].reason) && o1.lineTombs[0].weight === 20, '删掉的 Φ18 留墓碑（lineId、deleted、谁、原因、原内容），不混进明细');
  ok(o1.rev > 1 && o1.items.length === 2, '整单 rev 加了（' + o1.rev + '）');
  seed();
  S.orders[0].items.push({ spec: 'Φ16×9000', weight: 1, pieces: 0, salePrice: 3300, lineId: 'l000000000003' });
  r = await call('o-k', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '改一下',
    changes: { items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300, lineId: 'l000000000003' }, { spec: 'Φ16×9000', weight: 2, pieces: 1, salePrice: 3300 }, { spec: 'Φ18×9000', weight: 20, pieces: 8, salePrice: 3300, lineId: 'l000000000002' }] } });
  await call('o-b', { action: 'reviewRequest', id: r.data && r.data.id, pass: true });
  const o2 = O('O1');
  ok(o2.items[0].lineId === 'l000000000003' && o2.items[2].lineId === 'l000000000002' && o2.items[1].lineId === 'l000000000001' && !(o2.lineTombs || []).length,
    '带着键的照留（l3、l2）；没带键的那行：同规格同车没被认走的只剩 l1 一行，能唯一证明，接 l1');
  seed();
  S.orders[0].items = [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300, lineId: 'l000000000001' }, { spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 3300, lineId: 'l000000000003' }];
  r = await call('o-k', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '两行都改',
    changes: { items: [{ spec: 'Φ16×9000', weight: 9, pieces: 4, salePrice: 3300 }, { spec: 'Φ16×9000', weight: 6, pieces: 2, salePrice: 3300, lineId: 'lFAKE00000000' }] } });
  await call('o-b', { action: 'reviewRequest', id: r.data && r.data.id, pass: true });
  const o3 = O('O1');
  ok(o3.items.every(x => KID.test(x.lineId) && ['l000000000001', 'l000000000003'].indexOf(x.lineId) < 0) && (o3.lineTombs || []).map(t => t.lineId).sort().join() === 'l000000000001,l000000000003',
    '同规格两行都没带真键（一行带的是乱写的）：分不出——不按位置猜，都给新键，原来两行进墓碑');

  console.log('\n三 · 客户存货改单同规格保键');
  seed();
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-1', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'keeper_export', truck: '晋测·D0001', vehicleId: 'v000000000009',
    rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4, lineId: 'l00000000000a' }, { spec: 'Φ22×12', pieces: 5, weight: 2, lineId: 'l00000000000b' }], wenxiBills: [], logs: [], rev: 1 }];
  await call('o-g', { action: 'applyCustChange', id: 'cs1', rows: [{ spec: 'Φ20×12', pieces: 12, weight: 4.8 }], reason: '只要 Φ20' });
  await call('o-b', { action: 'reviewCustChange', id: 'cs1', pass: true });   // 入库改了规格组合：公司领导批（F5）
  const c1 = S.customer_stock_jobs[0];
  ok(c1.rows.length === 1 && c1.rows[0].lineId === 'l00000000000a' && c1.rows[0].weight === 4.8 && (c1.lineTombs || [])[0].lineId === 'l00000000000b' && c1.vehicleId === 'v000000000009', '同规格保留原 lineId、去掉的 Φ22 留墓碑、vehicleId 不变');

  console.log('\n四 · 历史回填迁移（只 dry-run）');
  seed();
  S.orders = [{ _id: 'H1', code: 'SJTH-OLD-1', truck: '晋测·E0001', mode: 'out', items: [{ spec: 'Φ16×9000', weight: 10 }, { spec: 'Φ16×9000', weight: 10 }, { spec: 'Φ18×9000', weight: 5 }] },
    { _id: 'H2', code: 'SJTH-OLD-2', truck: '晋测·E0002', mode: 'out', vehicleId: 'v000000000007', items: [{ spec: 'Φ16×9000', weight: 3, lineId: 'l000000000009' }] }];
  S.customer_stock_jobs = [{ _id: 'HC', code: 'KH-OLD', rows: [{ spec: 'Φ20×12', weight: 4 }] }];
  const mig = load('cloudfunctions/migrateLineIds0924/index.js');
  const before = JSON.stringify([S.orders, S.customer_stock_jobs]);
  as(''); r = await mig.main({});
  ok(r.ok && r.report.mode === 'dry-run' && JSON.stringify([S.orders, S.customer_stock_jobs]) === before, '{} 空跑：一条不写');
  ok(r.report.willFix.orders === 1 && r.report.willFix.rows === 2 && r.report.willFix.custstock === 1 && r.report.manual.length === 2 && r.report.manual.every(m => m.code === 'SJTH-OLD-1' && /分不出/.test(m.why)),
    '能唯一证明的（Φ18 那行、客户存货那行）进 willFix；同单同车同规格同吨数两行进待核，不按位置猜；已有键的不动（' + JSON.stringify(r.report.willFix) + '）');
  r = await mig.main({ key: 'MIG-LINE-GO' });
  ok(!r.ok && /白名单/.test(r.msg) && JSON.stringify([S.orders, S.customer_stock_jobs]) === before, '口令对、环境不在白名单：不真写');
  as('o-k'); r = await mig.main({});
  ok(!r.ok && /控制台/.test(r.msg), '小程序里调：拒');

  console.log(bad ? '\n❌ d295 有 ' + bad + ' 处不对' : '\n✅ d295 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
