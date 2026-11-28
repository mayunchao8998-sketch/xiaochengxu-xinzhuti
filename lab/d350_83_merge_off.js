// d350 · 2026-09-27 代码：第 83 条 B（规格-83 §二 B① / B②、§五 2，审核 5ev / 5ew）合并通知单开关关着
// 逐车出能过（只含本车、不读不写兄弟车）；带多车数组的要合并请求拒；两车共用一份通知单文件的转闻喜库拒、零副作用（reqResults 也不留占位）
const H = require('./h83_common');
const { S, stub, A, seed, setGate, snap, call, exp, say } = H;
const ok = H.mkOk();
const MSG = '合并通知单已停，请逐车重新生成';
const AC = 'KH-CK-20260927-009';
const job = (seq, x) => Object.assign({ _id: 'cs' + seq, code: AC + '-' + seq, applyCode: AC, applyId: 'csa_x', carSeq: seq, carTotal: 2, customerOpenid: 'o-g', companyKey: A, company: A,
  direction: 'out', status: 'keeper_export', truck: '晋测A000' + seq, driver: '司机' + seq, driverPhone: '1380000000' + seq, rev: 3,
  rows: [{ spec: H.SPEC, pieces: 10, weight: 26.03, lineId: 'l' + seq }], alloc: [], wenxiBills: [], logs: [] }, x || {});
function seedJobs(g) { seed(g); S.customer_stock_jobs = [job(1), job(2)]; }
const J = id => S.customer_stock_jobs.find(j => j._id === id);
const rq = id => S.reqResults.filter(x => x._id === id).length;

(async () => {
  console.log('\n【d350】83 B 合并通知单开关关着');
  // B① 逐车出
  seedJobs('closed');
  const c2before = JSON.stringify(J('cs2'));
  let up0 = H.uploads();
  let r = await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  ok(r.ok && H.uploads() - up0 === 1 && J('cs1').noticeFileID && JSON.stringify(J('cs2')) === c2before, '★ B-1 关着导 car1：出一份、car2 字段一格不动（' + say(r) + '）');
  r = await exp('o-k', { type: 'custstocknotice', jobId: 'cs2' });
  ok(r.ok && J('cs2').noticeFileID && J('cs2').noticeFileID !== J('cs1').noticeFileID, 'B-2 再导 car2：各自一份，两车 noticeFileID 不同');
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  ok(r.ok && J('cs1').status === 'wenxi_pending' && J('cs2').status === 'keeper_export' && r.data.cars === 1, '★ B-3 car1 转闻喜库：只转本车，car2 仍待导出（' + say(r) + '）');
  r = await call('o-k', { action: 'exportCustStock', id: 'cs2' });
  ok(r.ok && J('cs2').status === 'wenxi_pending', 'B-4 car2 各自转闻喜库照常（' + say(r) + '）');
  // B① 逐车出时兄弟车不读：兄弟车那次查询坏掉也照样出
  seedJobs('closed');
  S.__throwNth = { col: 'customer_stock_jobs', when: w => !!(w && w.applyCode) };
  r = await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  ok(r.ok && S.__throwNth !== null, 'B-5 关着导 car1 不读兄弟车（按申请号查那一下没发生，照样出）（' + say(r) + '）');
  S.__throwNth = null;
  // B① 带多车数组的（要合并）拒
  for (const k of ['jobIds', 'ids', 'cars']) {
    seedJobs('closed');
    const s0 = snap();
    r = await exp('o-k', { type: 'custstocknotice', jobId: 'cs1', [k]: ['cs1', 'cs2'] });
    ok(!r.ok && r.msg === MSG && snap() === s0, '★ B-6 关着带 ' + k + ' 两车：回「' + MSG + '」、uploadFile 0 次、库不动（' + say(r) + '）');
  }
  seedJobs('open');
  r = await exp('o-k', { type: 'custstocknotice', jobId: 'cs1', jobIds: ['cs1', 'cs2'] });
  ok(r.ok, 'B-7 开着带多车数组照常（服务端自己合并）（' + say(r) + '）');

  // B② 两车共用一份文件（开着时生成的合并件），关闸后转闻喜库拒
  seedJobs('open');
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  ok(J('cs1').noticeFileID && J('cs1').noticeFileID === J('cs2').noticeFileID, 'B-8（前提）开着时生成：两车同一份文件');
  const cases = [['新前端', { _fv: 2, reqId: 'r83merge000000000000000001' }], ['旧前端（没 _fv）', { _fv: undefined, reqId: undefined }], ['换 reqId', { _fv: 2, reqId: 'r83merge000000000000000002' }]];
  for (const [name, ev] of cases) {
    setGate('closed');
    const s0 = snap();
    r = await call('o-k', Object.assign({ action: 'exportCustStock', id: 'cs1' }, ev));
    ok(!r.ok && r.msg === MSG && snap() === s0 && J('cs1').status === 'keeper_export' && J('cs2').status === 'keeper_export' && (!ev.reqId || rq(ev.reqId) === 0),
      '★ B-9 ' + name + '：共用文件的 car1 转闻喜库回「' + MSG + '」，两车不动、没通知、reqResults 无占位（' + say(r) + '）');
  }
  // 运维顶班同样拒
  let s0 = snap();
  r = await call('o-a', { action: 'exportCustStock', id: 'cs2' });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'B-10 运维导 car2 同样拒、零变化（' + say(r) + '）');
  // 读失败：本车读错 / 兄弟车查询错 → 拒
  setGate('closed');
  S.__throwNth = { col: 'customer_stock_jobs', when: w => !!(w && w.applyCode) };
  s0 = snap();
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'B-11 兄弟车查询读错：拒、零变化（' + say(r) + '）');
  S.__throwNth = null;
  S.__throwOn = { customer_stock_jobs: 'timeout (d350)' };
  s0 = snap();
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'B-12 本车读错：拒、零变化（' + say(r) + '）');
  S.__throwOn = null;
  // 逐车重新生成后可以转（历史合并件的出路）
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs2' });
  ok(J('cs1').noticeFileID !== J('cs2').noticeFileID, 'B-13 关着逐车重新生成：两车文件分开');
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  const r2 = await call('o-k', { action: 'exportCustStock', id: 'cs2' });
  ok(r.ok && r2.ok && J('cs1').status === 'wenxi_pending' && J('cs2').status === 'wenxi_pending', '★ B-14 逐车重新生成后各自转闻喜库照常（' + say(r) + ' / ' + say(r2) + '）');
  // 开着时合并转照旧（护栏）
  seedJobs('open');
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  ok(r.ok && r.data.cars === 2 && J('cs2').status === 'wenxi_pending', 'B-15 开着时合并件一次转两车（护栏）（' + say(r) + '）');
  // 单车（没申请号）不受影响
  seed('closed');
  S.customer_stock_jobs = [job(1, { applyCode: undefined, applyId: undefined, code: 'KH-CK-T-1', carSeq: undefined, carTotal: undefined })];
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  ok(r.ok && J('cs1').status === 'wenxi_pending', 'B-16 关着时单车单照常导出、转闻喜库（' + say(r) + '）');
  // B② 第二道：分派处查兄弟车时恰好还没写上（竞态），函数里兄弟车循环关着整块不进——只转本车
  seedJobs('open');
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  setGate('closed');
  const Pq = Object.getPrototypeOf(H.stub.database().collection('x'));
  const where0 = Pq.where;
  let hid = 1;
  Pq.where = function (w) { const q = where0.call(this, w); if (this.name === 'customer_stock_jobs' && w && w.applyCode && !w.status && hid > 0) { hid--; const empty = { get: async () => ({ data: [] }) }; q.get = empty.get; q.limit = () => empty; } return q; };
  r = await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  Pq.where = where0;
  ok(hid === 0 && r.ok && r.data.cars === 1 && J('cs1').status === 'wenxi_pending' && J('cs2').status === 'keeper_export', 'B-17 分派处没看到兄弟车（竞态）：函数里第二道只转本车，兄弟车不动（' + say(r) + '）');
  ok.end('d350');
})().catch(e => { console.error(e); process.exit(1); });
