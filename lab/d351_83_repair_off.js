// d351 · 2026-09-27 代码：第 83 条 C（规格-83 §二 C / C'、§五 3，审核 5ev）补账开关关着
// 新补账一律「补账暂停使用」、连审计 / reqResults 都不写；详情不给「补账」；挂着收尾标的只收尾冲回，不写新补账行；
// 差异读错拒；逐行核对照出；复核退回照常冲回
// 2026-10-04 C21：删差异复核——补账核齐即 closed；reviewDiff 已删（调用回未知操作）；挂收尾标的改用库里旧数据来测
const H = require('./h83_common');
const { S, stub, A, seed, setGate, snap, call, say } = H;
const ok = H.mkOk();
const MSG = '补账暂停使用';
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 }, L2 = { spec: 'Φ25×12', pieces: 10, weight: 4 };
function seedCase(g) {
  seed(g);
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', zone: 'A3', rows: [L1, L2], actualRows: [L1, L2], wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmBy: '人k', confirmTime: new Date() }];
  S.customer_stock_ledger = [];
}
const D = () => S.diff_cases[0] || {};
const reps = () => S.customer_stock_ledger.filter(x => x.kind === 'repair');
const revs = () => S.customer_stock_ledger.filter(x => x.kind === 'repairRev');
async function canRepair() {
  const dv = await call('o-a', { action: 'qCustStockDoc', id: 'cs1' });
  const dg = ((dv.data && dv.data.job && dv.data.job.diffs) || []).find(x => x._id === D()._id) || {};
  return dg;
}
const P = Object.getPrototypeOf(stub.database().collection('x'));
const add0 = P.add;

(async () => {
  console.log('\n【d351】83 C 补账开关关着');
  // 造一张缺账的已完成单（确认时差异自动开）
  seedCase('closed');
  await call('o-k', { action: 'confirmCustStock', id: 'cs1' });
  ok(D()._id && D().status === 'open' && !D().repairRevertPending, 'C-0（前提）确认后台账缺账，差异 open');
  for (const [name, who, ev] of [['运维新前端', 'o-a', {}], ['运维旧前端（没 _fv）', 'o-a', { _fv: undefined, reqId: undefined }], ['运维换 reqId', 'o-a', { reqId: 'r83repair0000000000000000002' }],
    ['库管直调', 'o-k', {}], ['客户直调', 'o-g', {}], ['没注册的微信', 'o-nobody', {}]]) {
    const s0 = snap();
    const r = await call(who, Object.assign({ action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' }, ev));
    ok(!r.ok && r.msg === MSG && snap() === s0, '★ C-1 ' + name + '：回「' + MSG + '」，库、oplogs、reqResults 零变化（' + say(r) + '）');
  }
  let dg = await canRepair();
  ok(dg.canRepair === false && Array.isArray(dg.lineCheck) && dg.lineCheck.length > 0, '★ C-2 关着：详情不给「补账」（canRepair=' + dg.canRepair + '），逐行核对照出（' + (dg.lineCheck || []).length + ' 行）');
  // 读失败：开关读错 → 按关；差异读错 → 拒
  S.__throwOn = { diff_cases: 'timeout (d351)' };
  let s0 = snap();
  let r = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'C-3 差异读错：拒、零变化（' + say(r) + '）');
  S.__throwOn = null;
  s0 = snap();
  r = await call('o-a', { action: 'repairCustLedger', diffId: 'nope', reason: '核实缺账' });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'C-4 差异号不存在：同一句、零变化（不分存在不存在）');
  // 开着：补账照常、canRepair 真（护栏）
  setGate('open');
  dg = await canRepair();
  ok(dg.canRepair === true, 'C-5 开着：详情给「补账」');
  r = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  // 2026-10-04 C21：删差异复核——补账核齐即结案（closed），不再进复核
  ok(r.ok && D().status === 'closed' && reps().length === 2, 'C-6 开着：补账照常，核齐即结案 closed（' + say(r) + '）');
  // 2026-10-04 C21：reviewDiff 整个删了——关着时调「退回重办」也被拒（未知操作），不冲回、状态和台账不变
  setGate('closed');
  s0 = snap();
  r = await call('o-k', { action: 'reviewDiff', id: D()._id, pass: false, note: '件数要再核' });
  ok(!r.ok && /未知操作/.test(r.msg) && D().status === 'closed' && revs().length === 0 && snap() === s0, '★ C-7 关着：reviewDiff 已删，退回重办被拒、不冲回，状态和台账不变（' + say(r) + '）');

  // 挂着收尾标（冲回写到一半）：关着只收尾，不写新补账行
  seedCase('open');
  await call('o-k', { action: 'confirmCustStock', id: 'cs1' });
  await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  // 2026-10-04 C21：reviewDiff 已删，造不出新的退回——直接种库里旧数据：C21 之前已被退回、冲回一笔都没写上、挂着收尾标（补账收尾那条路服务端没删）
  Object.assign(S.diff_cases[0], { status: 'open', result: '', resultNote: '', resultPieces: 0, repairRevertPending: true, revertIds: reps().map(x => String(x._id)) });
  ok(D().status === 'open' && D().repairRevertPending === true && revs().length === 0, 'C-8（前提）冲回第一笔没写上：差异 open、挂着收尾标');
  setGate('closed');
  dg = await canRepair();
  ok(dg.canRepair === true, 'C-9 关着、挂着收尾标：详情仍给「补账」（只能收尾）');
  const nRep = reps().length, st0 = D().status;
  r = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '收尾' });
  ok(!r.ok && r.msg === '冲回已收尾；' + MSG && revs().length === 2 && D().repairRevertPending === false && (D().revertIds || []).length === 0 && reps().length === nRep && D().status === st0,
    '★ C-10 关着点「补账」：冲回写全、标志清、回「冲回已收尾；' + MSG + '」，没有新补账行、差异状态不变（' + say(r) + '）');
  dg = await canRepair();
  ok(dg.canRepair === false, 'C-11 收尾后关着：详情不再给「补账」');
  s0 = snap();
  r = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '再补' });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'C-12 收尾后再点：回「' + MSG + '」、零变化');
  // 分派处放过（挂着标）、函数里标已被别人清掉：第二道挡住，不写补账行
  seedCase('open');
  await call('o-k', { action: 'confirmCustStock', id: 'cs1' });
  setGate('closed');
  D().repairRevertPending = true;   // 分派处读到挂着标
  const get0 = P.doc;
  let n = 0;
  P.doc = function (id) { const d = get0.call(this, id); if (this.name === 'diff_cases') { const g = d.get; d.get = async function () { const x = await g.call(d); if (++n === 2) x.data.repairRevertPending = false; return x; }; } return d; };
  r = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实缺账' });
  P.doc = get0;
  ok(!r.ok && r.msg === MSG && reps().length === 0, 'C-13 分派处看到收尾标、函数里重读已清：第二道回「' + MSG + '」、不写补账行（' + say(r) + '）');
  ok.end('d351');
})().catch(e => { console.error(e); process.exit(1); });
