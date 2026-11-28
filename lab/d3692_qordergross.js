// d3692 · 2026-10-25 问106-7-04 qOrderGross 只读毛利接口：权限矩阵、跨单、跨单位、口径与 lossgate 一致
// 矩阵：公司领导／运维全给；单位领导按 qUnitCost 标准（不下发每批的钱、只认本单位的单、钱只认上一完整周封存）；
//       业务经理只本人名下、只给结果三数不给批次；库管、物采、客户、专岗库管一律拒。
const L = require('./lib_d313x');
const { ok } = L;
const MUTS = {
  roleGate: ['cloudfunctions/api/index.js', "if (!(role === 'boss' || role === 'admin' || role === 'sales')) return fail(NOPE_MSG);", ""],
  salesOwn: ['cloudfunctions/api/index.js', "if (!canSeeOrder(me, o)) return fail(nopeFor(me, NOPE_MSG));\n  if (role === 'sales' && !ownsSales(me, o)) return fail(nopeFor(me, NOPE_MSG));", ""],   // 两道闸（可见＋名下）同撤：别人名下单必须漏出来
  canSee: ['cloudfunctions/api/index.js', "if (!canSeeOrder(me, o)) return fail(nopeFor(me, NOPE_MSG));\n  if (role === 'sales'", "if (role === 'sales'"],
  salesRows: ['cloudfunctions/api/index.js', "if (role === 'sales') return done(out);", ""],
  salesGross: ['cloudfunctions/api/index.js', "if (role === 'sales') return done(out);", "if (role === 'sales') { out.grossFen = null; return done(out); }"],   // 问106-7-R2：撤掉置空＝业务经理拿到毛利
  scopeFen: ['cloudfunctions/api/index.js', "if (scope) return done(out);", ""],   // 问106-7-R1：撤掉＝单位领导拿到 rows（lot／days／吨数）
  weekPending: ['cloudfunctions/api/index.js', "if (!week || !seal || out.date > week[1]) {", "if (false) {"]
};
L.mutate(MUTS);
const path = require('path'), vm = require('vm'), Module = require('module');
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';
function loadInner() {
  const file = path.join(L.ROOT, API);
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(L.src(API), { filename: file }), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const SPEC = 'Φ20×12000', E = '贸易分公司'   /* 问1085：电商分公司已撤销（领导按没填单位算）；在册单位里只有贸易分公司的领导能走 qOrderGross（集采、本部单带 stockOwner，selfOwned 本就拒），夹具改贸易分公司领导 */, T = '贸易分公司';
const U = (id, role, unit, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: 'FAKE_' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit }, x || {});
const IN = (id, date, w, pr) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OUT = (id, date, w, price, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', date: date, voided: false, salesOpenid: 'o-s', salesManager: 'FAKE_s', party: 'FAKE_客户', orgUnit: T, channel: 'external', payStatus: 'unpaid',
  totalWeight: w, totalSale: w * price, items: [{ spec: SPEC, weight: w, pieces: 4, salePrice: price, saleAmount: w * price }], saleSettleStatus: 'settled', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
function reset(unitSealed) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', '公司领导'), U('be', 'boss', E), U('bn', 'boss', '电商分公司'), U('a', 'admin', '公司领导'), U('s', 'sales', T), U('s2', 'sales', T), U('k', 'keeper', T), U('p', 'purchase', T), U('g', 'guest', ''), U('w', 'keeper', T)];
  S.orders = [IN('A', '2026-09-20', 30, 1000), IN('B', '2026-10-01', 30, 1200),
    OUT('T1', '2026-10-05', 40, 1500),                                                        // 跨两批：30@1000 + 10@1200
    OUT('T2', '2026-10-06', 10, 1500, { salesOpenid: 'o-s2', salesManager: 'FAKE_s2' }),     // 别的业务经理的单
    OUT('E1', '2026-10-06', 5, 1500, { orgUnit: E, salesOpenid: 'o-s3', salesManager: 'FAKE_s3' }),   // 贸易分公司领导名下的单
    OUT('C1', '2026-10-06', 5, 1500, { orgUnit: '集采分公司', stockOwner: '集采分公司', salesOpenid: 'o-s3', salesManager: 'FAKE_s3' })];   // 集采寄存账的单：贸易领导拿它必拒
  S.plans = []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; S.config = [{ _id: 'subscribe' }];
  S.uc_week_snap = unitSealed ? [{ _id: 'w1', unit: E, weekFrom: unitSealed, ver: 1 }] : [];
}
(async () => {
  console.log('\n【d3692】问106-7-04 qOrderGross');
  setClock('2026-10-19T10:00:00+08:00');
  const api = loadInner();
  const call = (who, id) => { as(who); return api.main({ action: 'qOrderGross', id: id, reqId: 'g3690-' + Math.random().toString(36).slice(2, 10) }); };
  reset(null);
  const b = await call('o-b', 'T1');
  ok(b.ok && b.data.status === 'ok', '公司领导取 T1：可算，' + JSON.stringify(b.data && b.data.status));
  // 口径：销售 40×1500=60000；成本 30×1000+10×1200=42000；毛利 18000（元）
  ok(b.ok && b.data.saleFen === 6000000 && b.data.cogsFen === 4200000 && b.data.grossFen === 1800000, '毛利口径 FIFO：销 60000、成本 42000、毛利 18000 元（分表示），' + JSON.stringify(b.data));
  const rows = b.ok ? b.data.rows : [];
  const lots = rows.length ? rows[0].allocs : [];
  ok(lots.length === 2 && lots.reduce((s, a) => s + a.milli, 0) === 40000, '公司领导：配次两批、吨数合计＝出库吨（40.000 吨）');
  ok(lots.every(a => typeof a.fen === 'number'), '公司领导：每批带钱');
  const LG = require('../cloudfunctions/api/lossgate.js');
  ok(typeof LG.orderGrossEst === 'function', 'lossgate.orderGrossEst 存在（与亏损闸同一口径入口）');
  const a = await call('o-a', 'T1');
  ok(a.ok && a.data.grossFen === 1800000 && a.data.rows[0].allocs.every(x => typeof x.fen === 'number'), '运维：与公司领导同数同形');
  const s = await call('o-s', 'T1');
  ok(s.ok && s.data.saleFen === 6000000 && s.data.cogsFen === 4200000 && s.data.grossFen === 1800000 && Array.isArray(s.data.rows) && s.data.rows.length === 0, '问106-7-R2／问736 业务经理看本人单：给售价、成本、毛利（1800000 分），不给批次');
  ok(/1800000/.test(JSON.stringify(s)) && !/lot|days|allocs/.test(JSON.stringify(s)), '问106-7-R2／问736 业务经理返回 JSON 含毛利数值（1800000）、不含 lot／days／allocs');
  ok((await call('o-s', 'T2')).ok === false, '业务经理拿别人名下单号：拒（知道单号也不行）');
  ok((await call('o-s', 'E1')).ok === false, '业务经理拿别单位的单：拒');
  ok((await call('o-s', 'NOPE')).ok === false, '不存在的单号：拒');
  for (const [who, nm] of [['o-k', '库管'], ['o-p', '物采'], ['o-g', '客户'], ['o-w', '专岗库管']]) {
    const r = await call(who, 'T1');
    ok(r.ok === false && !JSON.stringify(r).match(/1800000|4200000/), nm + '：拒且不泄钱');
  }
  // 作废、进库单
  S.orders.find(o => o._id === 'T2').voided = true;
  ok((await call('o-b', 'T2')).ok === false, '作废单：拒');
  ok((await call('o-b', 'A')).ok === false, '入库单：拒');
  // 作废单拒之后还要把它恢复，避免影响其他
  S.orders.find(o => o._id === 'T2').voided = false;
  // 单位领导：没封存 → 待周结
  const wk = require('../cloudfunctions/api/ucweek.js');
  const week = (wk.lastFullWeek || (() => null))('2026-10-19');
  ok(Array.isArray(week), '上一完整周可算：' + JSON.stringify(week));
  const be0 = await call('o-be', 'E1');
  ok(be0.ok && be0.data.status === 'WEEK_PENDING' && be0.data.grossFen === null, '单位领导：周没封存＝待周结，不拿实时数顶');
  ok((await call('o-be', 'C1')).ok === false, '单位领导拿别账（集采寄存）单号：拒');
  ok((await call('o-bn', 'E1')).ok === false && (await call('o-bn', 'T1')).ok === false, '已撤销单位（电商分公司）的领导按没填单位算：什么单都不归，拒');
  reset(week[0]);
  S.orders.find(o => o._id === 'E1').date = week[0];
  const be1 = await call('o-be', 'E1');
  ok(be1.ok && be1.data.status !== 'WEEK_PENDING', '单位领导：周已封存且单在周内＝可算，' + (be1.data && be1.data.status));
  ok(be1.ok && Array.isArray(be1.data.rows) && be1.data.rows.length === 0, '问106-7-R1 单位领导：不下发 rows');
  ok(be1.ok && !/lot|days|allocs|milli|"fen"/.test(JSON.stringify(be1)), '问106-7-R1 单位领导：返回里没有 lot／days／allocs／吨数／每批钱字样，' + JSON.stringify(be1.data));
  ok(be1.ok && be1.data.status === 'ok' && typeof be1.data.saleFen === 'number' && typeof be1.data.cogsFen === 'number' && typeof be1.data.grossFen === 'number', '问106-7-R1 单位领导：仍给 saleFen、cogsFen、grossFen、status');
  S.orders.find(o => o._id === 'E1').date = '2026-10-19';
  const be2 = await call('o-be', 'E1');
  ok(be2.ok && be2.data.status === 'WEEK_PENDING', '单位领导：单日期晚于封存周日＝待周结');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
