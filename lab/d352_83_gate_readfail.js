// d352 · 2026-09-27 代码：第 83 条 §三 读失败按关（规格-83 §五 4，审核 5ev / 5ew）
// switches 集合没建 / 文档不在 / 读抛错 / 超时 / 字段是字符串 "true" 五种 × A、B②、C 都拒且零副作用；B① 都只出本车；C' 都为假；
// 另证：只认 writeOpen 这一条，不被 entry / newGate / guestRead 带着开；一项开不连带另两项
const H = require('./h83_common');
const { S, A, APP, RID, seed, setGate, snap, call, exp, say } = H;
const ok = H.mkOk();
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 };
const AC = 'KH-CK-20260927-011';
const job = seq => ({ _id: 'cs' + seq, code: AC + '-' + seq, applyCode: AC, applyId: 'csa_x', carSeq: seq, carTotal: 2, customerOpenid: 'o-g', companyKey: A, company: A,
  direction: 'out', status: 'keeper_export', truck: '晋测A000' + seq, driver: '司机' + seq, driverPhone: '1380000000' + seq, rev: 3, noticeGenerated: true, noticeFileID: 'cloud://lab/merged.xlsx',
  notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/merged.xlsx' }], rows: [{ spec: H.SPEC, pieces: 10, weight: 26.03, lineId: 'l' + seq }], alloc: [], wenxiBills: [], logs: [] });
const done = { _id: 'cs9', code: 'KH-T-09', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false, truck: '晋测·A0009', zone: 'A3', rows: [L1], actualRows: [L1], wenxiBills: [{ ver: 1 }], logs: [], rev: 7 };
const MODES = [
  ['集合没建（-502005）', () => { S.__missing = ['switches']; }],
  ['文档不在', () => setGate('absent')],
  ['writeOpen 这一条读抛错', () => { wErr = 'permission denied (d352)'; }],
  ['writeOpen 这一条超时', () => { wErr = 'database request timeout (d352)'; }],
  ['switches 整个集合读错（entry、guestRead 也按停）', () => { S.__throwOn = { switches: 'database request timeout (d352)' }; }, true],
  ['字段是字符串 "true"', () => setGate({ multiCar: 'true', mergeNotice: 'true', repairLedger: 'true' })],
  ['字段是 1', () => setGate({ multiCar: 1, mergeNotice: 1, repairLedger: 1 })],
  ['别的开关全开（entry / newGate / guestRead）', () => { setGate('absent'); S.switches.push({ _id: 'entry', paused: false }, { _id: 'guestRead', open: true }, { _id: 'newGate', open: true }); }]   /* 2026-09-27 54 审查：桩默认改关后标题写的 newGate 要显式开 */
];
// 只坏 switches/writeOpen 这一条的读（别的开关照常），模拟这一条读抛错 / 超时
let wErr = '';
const P = Object.getPrototypeOf(H.stub.database().collection('x'));
const doc0 = P.doc;
P.doc = function (id) { const d = doc0.call(this, id); if (this.name === 'switches' && id === 'writeOpen') { const g = d.get; d.get = async function () { if (wErr) { const e = new Error(wErr); e.errCode = -501001; throw e; } return g.call(d); }; } return d; };
function base() {
  wErr = '';
  seed('open');
  S.customer_stock_jobs = [job(1), job(2), JSON.parse(JSON.stringify(done))];
}
(async () => {
  console.log('\n【d352】83 开关读不到一律按关');
  // 先造一个差异（开着时确认）
  base();
  await call('o-k', { action: 'confirmCustStock', id: 'cs9' });
  const DIFF = JSON.parse(JSON.stringify(S.diff_cases));
  const LED = JSON.parse(JSON.stringify(S.customer_stock_ledger));
  const JOBS = JSON.parse(JSON.stringify(S.customer_stock_jobs));
  ok(DIFF.length === 1 && DIFF[0].status === 'open', '（前提）差异 open');
  for (const [name, f, whole] of MODES) {
    const fresh = () => { base(); S.customer_stock_jobs = JSON.parse(JSON.stringify(JOBS)); S.diff_cases = JSON.parse(JSON.stringify(DIFF)); S.customer_stock_ledger = JSON.parse(JSON.stringify(LED)); f(); };
    fresh();
    let s0 = snap();
    const ra = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('rf-' + name) }, APP()));
    const rb = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
    const rc = await call('o-a', { action: 'repairCustLedger', diffId: DIFF[0]._id, reason: '核实缺账' });
    // 整个集合读错时 entry 开关也按停（E8 原规矩），A 先回「系统维护中」——照样拒、零副作用
    ok(!ra.ok && (ra.msg === '暂请一车一单' || (whole && ra.msg === '系统维护中，稍后再试')) && !rb.ok && (rb.msg === '合并通知单已停，请逐车重新生成' || (whole && rb.msg === '系统维护中，稍后再试')) && !rc.ok && (rc.msg === '补账暂停使用' || (whole && rc.msg === '系统维护中，稍后再试')) && snap() === s0,   // 2026-10-11 审核（终审修复后判据对齐）：共同停写闸后 B、C 两个动作也归入口闸，整个集合读错时同 A 一样先回「系统维护中」；照样拒、零副作用，其余读法的话术判据不变
      '★ RF-1 ' + name + '：A / B② / C 都拒、零副作用（' + [ra, rb, rc].map(say).join(' / ') + '）');
    fresh();
    S.customer_stock_jobs.forEach(j => { if (j._id !== 'cs9') { delete j.noticeFileID; j.noticeGenerated = false; j.notices = []; } });
    const c2 = JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs2'));
    const re = await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
    const j1 = S.customer_stock_jobs.find(j => j._id === 'cs1');
    // 2026-09-27 57b §4：整个 switches 读错时 entry.pause.custStockOut 也读不到，出库通知单按停——拒「系统维护中」、本车兄弟车都不动
    if (whole) ok(!re.ok && re.msg === '系统维护中，稍后再试' && !j1.noticeFileID && JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs2')) === c2, 'RF-2 ' + name + '：57b 出库按停，本车兄弟车都不动（' + say(re) + '）');
    // 2026-09-27 T5①：writeOpen 读不到 / 不在时 custOut 也按关——通知单拒、本车兄弟车都不动；只有前三项字段写歪（custOut 照开）的才照出本车
    else if (/^字段是/.test(name)) ok(re.ok && j1.noticeFileID && JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs2')) === c2, 'RF-2 ' + name + '：B① 只出本车，兄弟车不动（' + say(re) + '）');
    else ok(!re.ok && re.msg === '客户存货出库暂停办理，请联系库管' && !j1.noticeFileID && JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs2')) === c2, 'RF-2 ' + name + '：T5 出库开关同样按关，本车兄弟车都不动（' + say(re) + '）');
    fresh();
    const dv = await call('o-a', { action: 'qCustStockDoc', id: 'cs9' });
    const dg = ((dv.data && dv.data.job && dv.data.job.diffs) || [])[0] || {};
    const lst = await call('o-g', { action: 'custStockList' });
    ok(dv.ok && dg.canRepair === false && ((lst.ok && lst.data.multiCarOpen === false) || (whole && !lst.ok)), 'RF-3 ' + name + '：canRepair 假、multiCarOpen 假');
  }
  // 一项开不连带另两项
  for (const k of ['multiCar', 'mergeNotice', 'repairLedger']) {
    base();
    S.customer_stock_jobs = JSON.parse(JSON.stringify(JOBS)); S.diff_cases = JSON.parse(JSON.stringify(DIFF)); S.customer_stock_ledger = JSON.parse(JSON.stringify(LED));
    setGate({ multiCar: k === 'multiCar', mergeNotice: k === 'mergeNotice', repairLedger: k === 'repairLedger' });
    const ra = await call('o-g', { action: 'submitCustStock', reqId: RID('one-' + k), direction: 'out', trucks: [H.car('晋测B0001', 5), H.car('晋测B0002', 5)] });
    const rb = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
    const rc = await call('o-a', { action: 'repairCustLedger', diffId: DIFF[0]._id, reason: '核实缺账' });
    const got = [ra.ok, rb.ok, rc.ok].join(',');
    const want = [k === 'multiCar', k === 'mergeNotice', k === 'repairLedger'].join(',');
    ok(got === want, 'RF-4 只开 ' + k + '：A / B② / C 放行 = ' + got + '（应为 ' + want + '）' + [ra, rb, rc].map(say).join(' / '));
  }
  ok.end('d352');
})().catch(e => { console.error(e); process.exit(1); });
