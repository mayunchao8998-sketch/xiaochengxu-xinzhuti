// d439 · 2026-09-27 U11（第十一轮落实单；Codex E1；审核 5ie ①）：在途窗口——已过闸、写台账之前才关开关，这一笔也拒
// 补认批次、补账、差异处置三条写台账的路径：外层读闸放行之后、进写台账那个事务的一刻把开关关掉 → 拒、回人工出口、零副作用（单、台账、差异、申请、留痕都不动）
// 对照：不关，同一请求照写台账（证明卡的确实是写台账那一步）。放货确认的同一窗口见 d438-6b
// 底数照抄 d422（同一批单 / 台账 / 差异）
const H = require('./h83_common');
const { S, A, RID, seed, setGate, call, exp, say } = H;
// 业务副作用：单、申请、台账、差异、发号、留痕、导出、开关、出库单（拒绝本身记的「denied」审计痕不算）
const snap = () => JSON.stringify(['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'oplogs', 'exports', 'switches', 'orders']
  .map(c => (S[c] || []).filter(x => !(c === 'oplogs' && x && x.result === 'denied'))));
const ok = H.mkOk();
const S22 = 'Φ22×12000';
const R = (p) => ({ spec: S22, pieces: p, weight: p * 2 });
const OFF = '客户存货出库暂停办理，请联系库管', RT = '重拍暂停办理，请联系库管';
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(60)], actualRows: [R(60)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
const outJob = (id, st, x) => Object.assign({ _id: id, code: 'KH-CK-20260927-0' + id.slice(-2), customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st,
  truck: '晋测B00' + id.slice(-2), driver: '司机', driverPhone: '13800000001', rev: 3, rows: [R(1)], alloc: [], wenxiBills: [], logs: [] }, x || {});
const BILL = { ver: 1, bill: ['cloud://b1'], stamp: ['cloud://s1'], head: ['cloud://h1'], tail: ['cloud://t1'], pieces: [{ spec: S22, pieces: 1 }] };
function base(gate) {
  seed('open');
  setGate(Object.assign({ multiCar: true, mergeNotice: true, repairLedger: true }, gate || {}));
  S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN)),
    outJob('cs01', 'keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }),
    outJob('cs02', 'keeper_export'),
    outJob('cs03', 'wenxi_pending', { exported: true, noticeFileID: 'cloud://lab/n03a.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n03a.xlsx' }, { ver: 2, status: 'draft', fileID: 'cloud://lab/n03b.xlsx' }] }),
    outJob('cs04', 'wenxi_pending', { exported: true, noticeFileID: 'cloud://lab/n04.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n04.xlsx' }] }),
    outJob('cs05', 'keeper_confirm', { exported: true, wenxiBills: [BILL], actualRows: [R(1)] }),
    outJob('cs06', 'completed', { ledgered: true, batchUnknown: true, wenxiBills: [BILL], actualRows: [R(1)], batchAlloc: [{ spec: S22, batch: '批次不明', slot: '', weight: 2, pieces: 1 }] }),
    outJob('cs07', 'keeper_confirm', { exported: true, wenxiBills: [BILL], actualRows: [R(1)], pauseAgreed: { by: '人k', at: new Date() }, paused: { how: '电话', who: '司机', at: new Date() } }),
    outJob('cs08', 'completed', { ledgered: true, wenxiBills: [BILL], actualRows: [R(1)] })];
  S.customer_stock_ledger = [{ _id: 'l22', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: S22, pieces: 60, weight: 120, jobId: 'jin', batch: 'KC-RK0927-01-1' },
    { _id: 'l08', companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: S22, pieces: 1, weight: 2, jobId: 'cs08' },
    { _id: 'l06', companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: S22, pieces: 1, weight: 2, jobId: 'cs06', batch: '批次不明' }];
  const DC = (id, st, x) => Object.assign({ _id: id, bizType: 'custstock', bizId: 'cs08', code: 'KH-CK-20260927-008', truck: '晋测B0008', spec: S22, kind: '件数不符', status: st,
    companyKey: A, customerOpenid: 'o-g', sources: {}, logs: [], rev: 1 }, x || {});
  S.diff_cases = [DC('dc1', 'open'), DC('dc2', 'review', { resolvedByOpenid: 'o-a', result: '维持', reason: '核过' }), DC('dc3', 'open', { kind: '转人工' }),
    DC('dc4', 'open', { kind: '状态与台账不一致' }), DC('dc5', 'open', { bizId: 'jin', code: JIN.code })];
  S.orders = [{ _id: 'o1', code: 'CK-20260927-001', status: 'exported', wbConfirmed: true, trucks: [{ truck: '晋测E0001' }], wenxiBills: [], retakes: [{ truck: '晋测E0001', reason: '看不清', status: 'pending', by: '人w', at: new Date() }],
    photos: ['cloud://p1', 'cloud://p2'], logs: [], rev: 2, keeperOpenid: 'o-k' }];
}
const sub = k => ({ action: 'submitCustStock', reqId: RID('d422-' + k), direction: 'out', truck: '晋测C0001', driver: '司机', driverPhone: '13800000002', rows: [R(3)] });
const multi = k => ({ action: 'submitCustStock', reqId: RID('d422m-' + k), direction: 'out', trucks: [1, 2].map(i => ({ truck: '晋测D000' + i, driver: '司机' + i, driverPhone: '1380000001' + i, rows: [R(3 + i)] })) });
const job = id => S.customer_stock_jobs.find(j => j._id === id) || {};

const DB = H.stub.database(), _rt = DB.runTransaction;
let flip = null;   // 进下一个事务的那一刻把开关改成 flip（外层读闸已放行）
DB.runTransaction = function (fn) { if (flip) { setGate(flip); flip = null; } return _rt.apply(this, arguments); };
// 开关文档本身是这里故意改的，不算副作用；补账要一张真缺账的单：cs09 已完成未入账 + 「状态与台账不一致」差异 dc9
const snapW = () => JSON.stringify(JSON.parse(snap()).map((x, i) => i === 7 ? null : x));
const gap = () => { S.customer_stock_jobs.push(outJob('cs09', 'completed', { ledgered: false, wenxiBills: [BILL], actualRows: [R(1)] }));
  S.diff_cases.push({ _id: 'dc9', bizType: 'custstock', bizId: 'cs09', code: 'KH-CK-20260927-009', truck: '晋测B0009', spec: S22, kind: '状态与台账不一致', status: 'open', companyKey: A, customerOpenid: 'o-g', sources: {}, logs: [], rev: 1 }); };
const OPEN = { multiCar: true, mergeNotice: true, repairLedger: true, custOut: true, retake: true };
const RP_OFF = /补账暂停/;
(async () => {
  console.log('\n【d439】U11 在途窗口：过闸之后、写台账之前才关');
  const CASES = [
    ['补认批次', 'cs06', 'custOut', k => call('o-k', { action: 'fixBatchUnknown', reqId: RID('d439-fb' + k), id: 'cs06', batches: [{ spec: S22, batch: 'KC-RK0927-01-1', weight: 2, pieces: 1 }] })],
    ['补账', 'cs09', 'custOut', k => call('o-a', { action: 'repairCustLedger', reqId: RID('d439-rp' + k), diffId: 'dc9', reason: '核过补一笔' })],
    ['差异结案', 'cs08', 'custOut', k => call('o-k', { action: 'resolveDiff', reqId: RID('d439-rs' + k), id: 'dc1', result: '维持', reason: '核过' })]
  ];
  for (const [name, id, key, f] of CASES) {
    base(OPEN); gap(); const led0 = S.customer_stock_ledger.length;
    let r = await f('a');
    const wrote = r.ok && S.customer_stock_ledger.length > led0;
    base(OPEN); gap(); const s0 = snapW();
    flip = Object.assign({}, OPEN, { [key]: false });
    r = await f('b');
    const armed = flip === null; flip = null;
    ok(wrote, '439 ' + name + ' 对照：开着照写台账（' + led0 + '→' + (wrote ? '多' : '没多') + '）');
    ok(armed && !r.ok && r.msg === OFF && r.manual === true && r.id === id && snapW() === s0,
      '★ 439 ' + name + '：已过闸、写之前才关出库开关 → 拒、manual、零副作用（关在事务口 ' + armed + '，' + say(r) + '）');
  }
  // 补账还认补账开关：写之前才关 repairLedger → 回补账暂停原话，零副作用
  base(OPEN); gap(); const s1 = snapW();
  flip = Object.assign({}, OPEN, { repairLedger: false });
  let r = await CASES[1][3]('c');
  const armed = flip === null; flip = null;
  ok(armed && !r.ok && RP_OFF.test(r.msg) && snapW() === s1 && S.customer_stock_ledger.length === 3, '★ 439 补账：写之前才关补账开关 → 拒、台账一行不写（' + say(r) + '）');
  ok.end('d439');
})().catch(e => { console.error(e); process.exit(1); });
