// d422 · 2026-09-27 代码：T5①②⑤（Codex 第十轮 §二.1）客户存货出库 / 重拍两把服务端开关
// ① custOut 没开：申请（单车、多车）、改单、受理、通知单（export 与 V2）拒「客户存货出库暂停办理，请联系库管」、零副作用；开了同一请求办得成
//   放货确认、补认批次、补账、差异结案（处置、复核）、恢复执行拒并回 manual:true（人工出口），零副作用；按现场改 / 整车取消、转人工那一类差异照旧；
//   2026-10-04 C21：差异复核删了——reviewDiff 不论开关都回「未知操作」、零副作用；dc2 留作库里旧的 review 记录
//   已入账的出库单重复点确认回原结果；入库不受影响；闻喜库首次上传照走
// ② 开关读失败按关（申请、放货确认）
// ③ retake 没开：申请重拍、同意重拍 / 撤销确认、退回闻喜库补拍拒「重拍暂停办理，请联系库管」、manual、照片一张不动；不同意、退给客户、退给业务经理照旧
// ⑤ 事实照记不放行：车牌对不上照开差异，但不入账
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
(async () => {
  console.log('\n【d422】T5 客户存货出库 / 重拍开关');

  // ── 一、入口：custOut 关着拒、零副作用；开了同一请求办得成
  const ENTRY = [
    ['客户出库单车', () => call('o-g', sub('p1'))],
    ['客户出库多车', () => call('o-g', multi('p2'))],
    ['客户出库改单', () => call('o-g', { action: 'applyCustChange', reqId: RID('d422-chg'), id: 'cs02', reason: '改件数', rows: [R(2)] })],
    ['库管受理转闻喜库', () => call('o-k', { action: 'exportCustStock', reqId: RID('d422-exp'), id: 'cs01' })],
    ['库管生成提货通知单', () => exp('o-k', { type: 'custstocknotice', jobId: 'cs02' })],
    ['库管导出新版通知单', () => call('o-k', { action: 'exportNoticeV2', reqId: RID('d422-v2'), id: 'cs03' })]
  ];
  for (const [name, f] of ENTRY) {
    // 入口这组不带差异事项（开着的差异会让这个规格按「在核对」挡，那是 57b 的闸，不是这里要看的）
    base({ custOut: false }); S.diff_cases = []; let s0 = snap();
    const r = await f();
    const shut = !r.ok && r.msg === OFF && snap() === s0;
    base({ custOut: true }); S.diff_cases = [];
    const r2 = await f();
    ok(shut && r2.ok, '★ 422-1 ' + name + '：custOut 关着拒「' + OFF + '」、零副作用；开了同一请求办得成（' + say(r) + ' / ' + say(r2) + '）');
  }
  base({ custOut: false });
  let r = await call('o-g', Object.assign(sub('pin'), { direction: 'in' }));
  ok(r.ok, '422-1b custOut 关着：客户入库照办（' + say(r) + '）');
  // 开关文档不在（上线默认）＝关
  base(); setGate('absent'); S.diff_cases = []; let s0 = snap();
  r = await call('o-g', sub('abs'));
  ok(!r.ok && r.msg === OFF && snap() === s0, '★ 422-1c 开关文档不在：出库申请拒（' + say(r) + '）');

  // ── 二、读开关失败按关
  base({ custOut: true }); S.diff_cases = []; s0 = snap();
  S.__throwNth = { col: 'switches', doc: true, skip: 0, when: w => w._id === 'writeOpen' };
  r = await call('o-g', sub('rf1'));
  let fired = S.__throwNth === null; S.__throwNth = null;
  ok(fired && !r.ok && r.msg === OFF && snap() === s0, '★ 422-2 读开关失败：出库申请按关拒、零副作用（触发 ' + fired + '，' + say(r) + '）');
  base({ custOut: true }); s0 = snap();
  S.__throwNth = { col: 'switches', doc: true, skip: 0, when: w => w._id === 'writeOpen' };
  r = await call('o-k', { action: 'confirmCustStock', reqId: RID('d422-rf2'), id: 'cs05' });
  fired = S.__throwNth === null; S.__throwNth = null;
  ok(fired && !r.ok && r.msg === OFF && r.manual === true && snap() === s0, '★ 422-2b 读开关失败：放货确认按关拒、回人工出口（触发 ' + fired + '，' + say(r) + '）');

  // ── 三、后续放行：关着拒 + manual，零副作用；开了过闸
  const FOLLOW = [
    ['放货确认', 'cs05', () => call('o-k', { action: 'confirmCustStock', reqId: RID('d422-cf'), id: 'cs05' }), () => job('cs05').status === 'completed'],
    ['补认批次', 'cs06', () => call('o-k', { action: 'fixBatchUnknown', reqId: RID('d422-fb'), id: 'cs06', batches: [{ spec: S22, batch: 'KC-RK0927-01-1', weight: 2, pieces: 1 }] }), () => job('cs06').batchUnknown === false],
    ['补账', 'cs08', () => call('o-a', { action: 'repairCustLedger', reqId: RID('d422-rp'), diffId: 'dc4', reason: '核过补一笔' }), null],
    ['差异结案（处置）', 'cs08', () => call('o-k', { action: 'resolveDiff', reqId: RID('d422-rs'), id: 'dc1', result: '维持', reason: '核过' }), null],
    ['恢复执行', 'cs07', () => call('o-k', { action: 'resumeOnSite', reqId: RID('d422-rs2'), id: 'cs07', seenRev: 3, reason: '核清了', how: '电话', who: '司机' }), () => !job('cs07').paused]
  ];
  for (const [name, id, f, done] of FOLLOW) {
    base({ custOut: false }); s0 = snap();
    r = await f();
    const shut = !r.ok && r.msg === OFF && r.manual === true && r.id === id && r.act === name.replace(/（.*/, '') && snap() === s0;
    base({ custOut: true });
    const r2 = await f();
    const past = r2.msg !== OFF && (done ? r2.ok && done() : true);
    ok(shut && past, '★ 422-3 ' + name + '：custOut 关着拒、manual、零副作用；开了过闸（' + say(r) + ' / ' + say(r2) + '）');
  }
  // 2026-10-04 C21：差异复核（通过 / 退回）已删——custOut 关着、开着都回「未知操作」，零副作用（不再走 manual 人工出口）
  for (const [name, ev] of [['复核通过', { action: 'reviewDiff', reqId: RID('d422-rv'), id: 'dc2', pass: true }], ['退回重办', { action: 'reviewDiff', reqId: RID('d422-rv2'), id: 'dc2', pass: false, note: '再核一下' }]]) {
    const rs = [];
    for (const on of [false, true]) { base({ custOut: on }); s0 = snap(); const x = await call('o-k', Object.assign({}, ev)); rs.push([x, snap() === s0 && S.diff_cases.find(d => d._id === 'dc2').status === 'review']); }
    ok(rs.every(([x, same]) => !x.ok && /未知操作/.test(x.msg) && !x.manual && same), '★ 422-3 差异结案（' + name + '）已删：custOut 关着 / 开着都拒「未知操作」、零副作用（' + rs.map(z => say(z[0])).join(' / ') + '）');
  }
  // 照旧：按现场改、整车取消、转人工那一类差异、入库单上的差异、已入账重复点
  base({ custOut: false });
  r = await call('o-k', { action: 'pauseCancel', reqId: RID('d422-pc'), id: 'cs07', seenRev: 3, reason: '客户不要了' });
  ok(r.msg !== OFF, '422-3b custOut 关着：整车取消不挡（' + say(r) + '）');
  base({ custOut: false });
  r = await call('o-k', { action: 'pauseRevise', reqId: RID('d422-pr'), id: 'cs07', seenRev: 3, reason: '按现场改', rows: [R(1)] });
  ok(r.msg !== OFF, '422-3c custOut 关着：按现场改不挡（' + say(r) + '）');
  base({ custOut: false });
  r = await call('o-k', { action: 'resolveDiff', reqId: RID('d422-z'), id: 'dc3', result: '维持', reason: '人工核过' });
  ok(r.msg !== OFF, '422-3d custOut 关着：「转人工」那一类差异不挡（' + say(r) + '）');
  base({ custOut: false });
  r = await call('o-k', { action: 'resolveDiff', reqId: RID('d422-in'), id: 'dc5', result: '维持', reason: '核过' });
  ok(r.msg !== OFF, '422-3e custOut 关着：入库单上的差异不挡（' + say(r) + '）');
  base({ custOut: false }); const led0 = JSON.stringify(S.customer_stock_ledger);
  r = await call('o-k', { action: 'confirmCustStock', reqId: RID('d422-dup'), id: 'cs08' });
  ok(r.ok && r.data && r.data.already === true && !r.manual && JSON.stringify(S.customer_stock_ledger) === led0 && job('cs08').status === 'completed', '★ 422-3f 已入账的出库单重复点确认：回原结果（already）、台账不补写（' + say(r) + '）');
  // 读单失败：差异结案按关
  // 2026-11-15 问1081-45（二类）：问1004-112／问1075-07 起库管读差异先在 diffLoad 里读一次原单核账（读失败按无权限拒），
  //   所以原来的「第一次读单」换成第二次读（csDiffOutMsg 那次，仍按关拒、manual）；第一次读（diffLoad）失败另加一条：拒、零副作用
  base({ custOut: true }); s0 = snap();
  S.__throwNth = { col: 'customer_stock_jobs', doc: true, skip: 0, when: w => w._id === 'cs08' };
  r = await call('o-k', { action: 'resolveDiff', reqId: RID('d422-rfd0'), id: 'dc1', result: '维持', reason: '核过' });
  fired = S.__throwNth === null; S.__throwNth = null;
  ok(fired && !r.ok && snap() === s0, '422-3g0 差异结案：库管核账读原单失败（diffLoad，问1004-112）：拒、零副作用（触发 ' + fired + '，' + say(r) + '）');
  base({ custOut: true }); s0 = snap();
  S.__throwNth = { col: 'customer_stock_jobs', doc: true, skip: 1, when: w => w._id === 'cs08' };
  r = await call('o-k', { action: 'resolveDiff', reqId: RID('d422-rfd'), id: 'dc1', result: '维持', reason: '核过' });
  fired = S.__throwNth === null; S.__throwNth = null;
  ok(fired && !r.ok && r.manual === true && snap() === s0, '422-3g 差异结案读单失败：按关拒、零副作用（触发 ' + fired + '，' + say(r) + '）');

  // ── 四、⑤ 事实照记不放行：车牌对不上照开差异，但不入账
  base({ custOut: false });
  r = await call('o-k', { action: 'confirmCustStock', reqId: RID('d422-pl'), id: 'cs05', plateCheck: 'mismatch', plate: '晋测X9999' });
  ok(r.ok && job('cs05').plateCheck === 'mismatch' && job('cs05').status === 'keeper_confirm' && S.diff_cases.some(d => d.kind === '车辆不匹配'), '★ 422-4 custOut 关着：车牌对不上照记、开差异，不入账（' + say(r) + '）');
  base({ custOut: false, retake: false });
  r = await call('o-w', { action: 'uploadWenxiBill', reqId: RID('d422-up'), id: 'cs_cs04', bill: ['cloud://bill'], stamp: ['cloud://notice'], head: ['cloud://head'], tail: ['cloud://tail'], pieces: [{ spec: S22, pieces: 1 }] });
  ok(r.ok && job('cs04').status === 'keeper_confirm', '★ 422-4b 两把开关都关：闻喜库首次上传照走（' + say(r) + '）');

  // ── 五、重拍关闭
  const RETAKE = [
    ['申请重拍（出库单）', () => call('o-w', { action: 'applyRetake', reqId: RID('d422-ar'), id: 'o1', truck: '晋测E0001', reason: '看不清' })],
    ['申请重拍（客户存货）', () => call('o-w', { action: 'applyRetake', reqId: RID('d422-ar2'), id: 'cs_cs08', reason: '看不清' })],
    ['同意重拍', () => call('o-k', { action: 'reviewRetake', reqId: RID('d422-rr'), id: 'o1', truck: '晋测E0001' })],
    ['撤销确认', () => call('o-k', { action: 'reviewRetake', reqId: RID('d422-uc'), id: 'o1' })],
    ['退回闻喜库（出库单）', () => call('o-k', { action: 'returnForMore', reqId: RID('d422-rw'), docKind: 'order', id: 'o1', truck: '晋测E0001', type: '照片', note: '重拍' })],
    ['退回闻喜库（客户存货）', () => call('o-k', { action: 'returnForMore', reqId: RID('d422-rw2'), id: 'cs05', to: 'wenxi', type: '照片', note: '重拍' })]
  ];
  for (const [name, f] of RETAKE) {
    base({ retake: false }); s0 = snap();
    r = await f();
    const shut = !r.ok && r.msg === RT && r.manual === true && snap() === s0;
    base({ retake: true });
    const r2 = await f();
    ok(shut && r2.msg !== RT, '★ 422-5 ' + name + '：retake 关着拒、照片和状态一处不动；开了过闸（' + say(r) + ' / ' + say(r2) + '）');
  }
  base({ retake: false });
  r = await call('o-k', { action: 'reviewRetake', reqId: RID('d422-no'), id: 'o1', truck: '晋测E0001', agree: false, note: '照片够清楚' });
  ok(r.msg !== RT, '422-5b retake 关着：不同意重拍照旧（' + say(r) + '）');
  base({ retake: false });
  r = await call('o-k', { action: 'returnForMore', reqId: RID('d422-rc'), id: 'cs02', to: 'customer', type: '资料', note: '补一下' });
  ok(r.msg !== RT, '422-5c retake 关着：退给客户照旧（' + say(r) + '）');
  base({ retake: false });
  r = await call('o-k', { action: 'returnForMore', reqId: RID('d422-rs3'), docKind: 'order', id: 'o1', to: 'sales', type: '资料', note: '补一下' });
  ok(r.msg !== RT, '422-5d retake 关着：出库单退给业务经理照旧（' + say(r) + '）');
  base({ retake: true }); setGate({ retake: 'yes' }); s0 = snap();
  r = await call('o-w', { action: 'applyRetake', reqId: RID('d422-ty'), id: 'o1', truck: '晋测E0001', reason: '看不清' });
  ok(!r.ok && r.msg === RT && snap() === s0, '422-5e 开关值不是 true（写成字符串）：按关（' + say(r) + '）');

  ok.end('d422');
})().catch(e => { console.error(e); process.exit(1); });
