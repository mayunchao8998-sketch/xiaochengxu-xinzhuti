// d359 · 2026-09-27 代码：第 83 条隔离尾巴（审核）——闸关着时，回话不许借来探 reqId / jobId / diffId 在不在
// A：别家的多车主记录、库管拿着别人的编号、没注册的 → 和「编号不存在」同一句、零写；本公司客户续交照常放行
// B②：客户、业务经理、没注册的拿着合并件 jobId 和不存在的 jobId → 回话一样、零写；库管照旧回「合并已停」
// C：非运维拿着挂收尾标的 diffId 和不存在的 → 同一句、零写；运维拿不存在的和没挂标的 → 同一句
const H = require('./h83_common');
const { S, stub, A, B, APP, RID, seed, setGate, snap, call, say } = H;
const ok = H.mkOk();
const P = Object.getPrototypeOf(stub.database().collection('x'));
let car2Fail = 0;
const add0 = P.add;
P.add = async function (o) { const d = o && o.data; if (car2Fail > 0 && this.name === 'customer_stock_jobs' && d && Number(d.carSeq) === 2 && d.applyCode) { car2Fail--; const e = new Error('timeout (d359)'); e.errCode = -501001; throw e; } return add0.call(this, o); };
S.users = [];
const same = (a, b) => JSON.stringify([a.ok, a.msg]) === JSON.stringify([b.ok, b.msg]);
// 业务集合快照（不含 users：业务经理、领导、闻喜库回原流程时照常记「本月进过」seenYm，和单号在不在无关）
const biz = () => JSON.stringify(['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'reqResults', 'oplogs', 'exports', 'switches'].map(c => S[c] || null)) + '|' + stub.__sent().length + '|' + H.uploads();
(async () => {
  console.log('\n【d359】83 闸关着不许借回话探单号');
  // A
  seed('open');
  S.users.push(H.U('g2', 'guest', { company: A, companyKey: A, companyRole: 'member' }));
  const K = RID('probe-a');
  car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  ok(!!(S.cust_stock_applies || []).find(x => x._id === 'csa_' + K), '（前提）甲公司客户开着时交了半张，有主记录');
  setGate('closed');
  for (const who of ['o-h', 'o-k', 'o-a', 'o-nobody']) {
    let s0 = snap();
    const rHit = await call(who, Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
    const z1 = snap() === s0;
    s0 = snap();
    const rNo = await call(who, Object.assign({ action: 'submitCustStock', reqId: RID('nope-' + who) }, APP()));
    ok(same(rHit, rNo) && rHit.msg === '暂请一车一单' && z1 && snap() === s0, '★ A-P ' + who + '：拿别人有主记录的编号和不存在的编号，回话一样（' + say(rHit) + ' / ' + say(rNo) + '）、零写');
  }
  let r = await call('o-g2', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  ok(r.msg !== '暂请一车一单', 'A-P2 同公司另一个客户账号：83 的闸按公司认、放过（后面编号是别人的，F11 照旧拒）（' + say(r) + '）');
  // B②
  seed('open');
  const AC = 'KH-CK-20260927-031';
  const job = seq => ({ _id: 'cs' + seq, code: AC + '-' + seq, applyCode: AC, applyId: 'csa_x', carSeq: seq, carTotal: 2, customerOpenid: 'o-g', companyKey: A, company: A,
    direction: 'out', status: 'keeper_export', truck: '晋测A00' + (40 + seq), rev: 3, noticeGenerated: true, noticeFileID: 'cloud://lab/m.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/m.xlsx' }],
    rows: [{ spec: H.SPEC, pieces: 10, weight: 26.03, lineId: 'l' + seq }], alloc: [], wenxiBills: [], logs: [] });
  S.customer_stock_jobs = [job(1), job(2)];
  setGate('closed');
  for (const who of ['o-g', 'o-h', 'o-s', 'o-bt', 'o-w', 'o-nobody']) {
    let s0 = biz();
    const rHit = await call(who, { action: 'exportCustStock', id: 'cs1' });
    const z1 = biz() === s0;
    s0 = biz();
    const rNo = await call(who, { action: 'exportCustStock', id: 'cs_nope' });
    ok(same(rHit, rNo) && !rHit.ok && rHit.msg !== '合并通知单已停，请逐车重新生成' && z1 && biz() === s0, '★ B-P ' + who + '：合并件 jobId 和不存在的 jobId 回话一样（' + say(rHit) + '）、业务集合零写');
  }
  let s0 = snap();
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '合并通知单已停，请逐车重新生成' && snap() === s0, 'B-P2 库管照旧回「合并已停」、零写');
  // C
  seed('open');
  S.customer_stock_jobs = [{ _id: 'cs9', code: 'KH-T-09', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false, truck: '晋测·A0009', zone: 'A3',
    rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], wenxiBills: [{ ver: 1 }], logs: [], rev: 7 }];
  S.customer_stock_ledger = [];
  await call('o-k', { action: 'confirmCustStock', id: 'cs9' });
  const D = S.diff_cases[0];
  D.repairRevertPending = true; D.revertIds = [];
  setGate('closed');
  for (const who of ['o-k', 'o-g', 'o-h', 'o-s', 'o-bt', 'o-w', 'o-nobody']) {
    let s1 = snap();
    const rHit = await call(who, { action: 'repairCustLedger', diffId: D._id, reason: '试试' });
    const z1 = snap() === s1;
    s1 = snap();
    const rNo = await call(who, { action: 'repairCustLedger', diffId: 'dnope', reason: '试试' });
    ok(same(rHit, rNo) && rHit.msg === '补账暂停使用' && z1 && snap() === s1, '★ C-P ' + who + '：挂收尾标的 diffId 和不存在的回话一样（' + say(rHit) + '）、零写');
  }
  D.repairRevertPending = false;
  s0 = snap();
  const ra = await call('o-a', { action: 'repairCustLedger', diffId: D._id, reason: '试试' });
  const rb = await call('o-a', { action: 'repairCustLedger', diffId: 'dnope', reason: '试试' });
  ok(same(ra, rb) && ra.msg === '补账暂停使用' && snap() === s0, 'C-P2 运维：没挂标的和不存在的同一句、零写');
  ok.end('d359');
})().catch(e => { console.error(e); process.exit(1); });
