// d336 · 2026-09-26 本机代码：审核 5df 第 57d 条——补账退回冲回的收尾
// ① 慢的退回冲回不冲掉运维刚补的新一轮（只冲退回那一刻记下的 revertIds，收尾带条件）；② 冲回没收尾时「维持」、复核通过都拒；
// ③ 挂着收尾标时运维有入口（canRepair），补账先收尾；④ 逐行没核齐前「维持」不能关、复核通过前重读核齐；⑤ qDiffCase 内部岗也不下发任何 *Openid
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 }, L2 = { spec: 'Φ25×12', pieces: 10, weight: 4 };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('a2', 'admin'), U('k', 'keeper'), U('k2', 'keeper'), U('b', 'boss', { orgUnit: '公司领导' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', zone: 'A3', rows: [L1, L2], actualRows: [L1, L2], wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmBy: '人k', confirmTime: new Date() }];
  S.customer_stock_ledger = [];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
  S.__hold = null; S.__throwOn = null;
}
const call = (o, ev) => { as(o); return api.main(ev); };
const D = () => S.diff_cases[0] || {};
const reps = () => S.customer_stock_ledger.filter(x => x.kind === 'repair');
const revs = () => S.customer_stock_ledger.filter(x => x.kind === 'repairRev');
const live = () => reps().filter(x => !revs().some(y => y._id === x._id + '_rev'));
const tick = () => new Promise(r => setTimeout(r, 5));
// 2026-10-04 C21：reviewDiff（退回重办）已删，造不出新的「退回」。库里 C21 之前已被退回的旧件：差异回 open、挂冲回收尾标、revertIds = 当时还没冲的补账——直接把差异改成这样来测补账收尾那条路（服务端没删）
const oldBounce = () => Object.assign(S.diff_cases[0], { status: 'open', result: '', resultNote: '', resultPieces: 0, repairRevertPending: true, revertIds: live().map(x => String(x._id)) });
(async () => {
  console.log('\n【d336】57d 冲回收尾');
  // ① 慢的退回冲回 + 运维同时重补
  seed();
  await call('o-k', { action: 'confirmCustStock', id: 'cs1' });
  await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  // 2026-10-04 C21：原来由 reviewDiff 退回发起慢冲回；reviewDiff 已删，改为旧数据（已退回、挂收尾标），由运维甲点补账发起收尾冲回、卡在冲回里那一读，运维乙同时重补
  { const s0 = JSON.stringify([S.diff_cases, S.customer_stock_ledger]);
    const rv = await call('o-k', { action: 'reviewDiff', id: D()._id, pass: false, note: '件数要再核' });
    ok(!rv.ok && /未知操作/.test(rv.msg) && D().status === 'closed' && JSON.stringify([S.diff_cases, S.customer_stock_ledger]) === s0, '57d-1a reviewDiff 已删：退回重办被拒（' + rv.msg + '），状态和台账不变（2026-10-04 C21）'); }
  oldBounce();
  let release; S.__hold = { col: 'customer_stock_ledger', skip: 0, p: new Promise(res => { release = res; }) };   // 卡住甲收尾冲回里读台账那一下
  const pRev = call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '收尾冲回' });
  for (let i = 0; i < 200 && S.__hold; i++) await tick();
  const held = !S.__hold && D().status === 'open' && D().repairRevertPending === true && (D().revertIds || []).length === 2;
  const r1 = await call('o-a2', { action: 'repairCustLedger', diffId: D()._id, reason: '重核后确实缺' });
  release(); await pRev;
  ok(held && r1.ok && live().length === 2 && live().every(x => /#1$/.test(x._id)) && D().status === 'closed' && S.customer_stock_jobs[0].ledgered === true,
    '★ 57d-1 旧件收尾冲回卡住时另一运维重补：新一轮（#1）完好、差异核齐即 closed（2026-10-04 C21：原「在复核」）、单已入账；慢的冲回回来只冲它记下的那两笔（有效补账 ' + live().map(x => x._id.slice(-2)).join(',') + '）');

  // ② 冲回写到一半：维持、复核通过都拒；③ 运维有入口，补账先收尾
  seed();
  await call('o-k', { action: 'confirmCustStock', id: 'cs1' });
  await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  // 2026-10-04 C21：reviewDiff 已删——原「退回时冲回第一笔没写上」改为直接种旧数据（已退回、挂收尾标、一笔都没冲）
  oldBounce();
  ok(D().status === 'open' && D().repairRevertPending === true && revs().length === 0, '（前提）冲回第一笔就没写上：差异 open、挂着收尾标，逐行表看着全齐');
  const m1 = await call('o-k', { action: 'resolveDiff', id: D()._id, result: '维持', reason: '就这样' });
  ok(!m1.ok && /冲回还没做完/.test(m1.msg || '') && D().status === 'open', '★ 57d-2 冲回没收尾：库管「维持」被拒（' + m1.msg + '）');
  const dv = await call('o-a', { action: 'qCustStockDoc', id: 'cs1' });
  const dg = ((dv.data && dv.data.job && dv.data.job.diffs) || []).find(x => x._id === D()._id) || {};
  ok(dg.canRepair === true, '★ 57d-3 挂着收尾标：运维详情页给「补账」入口（逐行表看着齐也给）');
  const r3 = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '收尾后重补' });
  ok(r3.ok && D().status === 'closed' && D().repairRevertPending === false && live().length === 2, '57d-3b 点「补账」：先冲完再补，核齐即结案（2026-10-04 C21：原「进复核」）');

  // ④ 逐行没核齐不能维持；复核通过前重读核齐
  seed();
  await call('o-k', { action: 'confirmCustStock', id: 'cs1' });
  const m2 = await call('o-k', { action: 'resolveDiff', id: D()._id, result: '维持', reason: '台账为准' });
  ok(!m2.ok && /没逐行核齐/.test(m2.msg || '') && D().status === 'open', '★ 57d-4 台账缺账时「维持」不能关（' + m2.msg + '）');
  await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  S.customer_stock_ledger = S.customer_stock_ledger.filter(x => x.spec !== L2.spec);   // 复核前台账又少了一行（控制台误删之类）
  // 2026-10-04 C21：复核通过那一关删了（核齐那一关在补账里：补账没核齐不结案，见 d322 S8）——补账已核齐即 closed；之后再调 reviewDiff 被拒，状态和台账不变
  const s4 = JSON.stringify([S.diff_cases, S.customer_stock_ledger]);
  const p1 = await call('o-k', { action: 'reviewDiff', id: D()._id, pass: true, note: '' });
  ok(!p1.ok && /未知操作/.test(p1.msg || '') && D().status === 'closed' && JSON.stringify([S.diff_cases, S.customer_stock_ledger]) === s4, '★ 57d-4b reviewDiff 已删：调「复核通过」被拒，状态和台账不变（' + p1.msg + '）');

  // ⑤ qDiffCase 内部岗不下发任何 *Openid
  const q = await call('o-k', { action: 'qDiffCase', id: D()._id });
  const keys = []; (function walk(o) { if (o && typeof o === 'object') Object.keys(o).forEach(k => { keys.push(k); walk(o[k]); }); })(q.data);
  ok(q.ok && !keys.some(k => /openid$/i.test(k)) && !/o-a|o-k|o-g/.test(JSON.stringify(q.data)), '★ 57d-5 库管看差异详情：不带任何 *Openid 键、没有 openid 值');

  console.log(bad ? '\n❌ d336 有 ' + bad + ' 处不对' : '\n✅ d336 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
