// d355 · 2026-09-27 代码：第 83 条 已受理的历史件照走（规格-83 §五 7，审核 5ev / 5ew）
// 三项全关时：开着时受理的多车申请各车可查、可审、可撤、可逐车出通知单转闻喜库、可上传、可确认；
// 历史合并件（两车同一份文件还没转）逐车重新生成后可转；已补账等复核的可复核通过 / 退回
// 2026-10-04 C21：删差异复核——补账核齐即 closed；reviewDiff 已删（调用回未知操作）；库里旧的 review（已补账等复核）按已结案对待
const H = require('./h83_common');
const { S, A, APP, RID, seed, setGate, call, exp, say } = H;
const ok = H.mkOk();
const carsOf = k => S.customer_stock_jobs.filter(j => j.reqId === k || (Array.isArray(j.reqTrail) && j.reqTrail[0] === k)).sort((a, b) => a.carSeq - b.carSeq);
const J = id => S.customer_stock_jobs.find(j => j._id === id);
const UP = (id, rid) => ({ action: 'uploadWenxiBill', id: 'cs_' + id, reqId: rid, pieces: [{ spec: H.SPEC, pieces: 10 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] });

(async () => {
  console.log('\n【d355】83 三项全关时历史件照走');
  seed('open');
  const K = RID('hist');
  let r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  const [c1, c2] = carsOf(K);
  ok(r.ok && c1 && c2 && c1.status === 'keeper_export', '（前提）开着时受理两车出库申请，待库管导出（' + say(r) + '）');
  setGate('closed');
  r = await call('o-g', { action: 'qCustStockDoc', id: c1._id });
  const r2 = await call('o-k', { action: 'qCustStockDoc', id: c2._id });
  ok(r.ok && r2.ok, 'H-1 客户、库管各车可查');
  r = await call('o-g', { action: 'cancelCustStock', id: c2._id, reason: '第二车不来了' });
  ok(r.ok && J(c2._id).status === 'canceled', '★ H-3 客户撤第 2 车（' + say(r) + '）');
  r = await exp('o-k', { type: 'custstocknotice', jobId: c1._id });
  ok(r.ok && J(c1._id).noticeFileID, 'H-4 第 1 车逐车出通知单（' + say(r) + '）');
  r = await call('o-k', { action: 'exportCustStock', id: c1._id });
  ok(r.ok && J(c1._id).status === 'wenxi_pending', '★ H-5 第 1 车转闻喜库（' + say(r) + '）');
  r = await call('o-w', UP(c1._id, 'r83hist000000000000000000001'));
  ok(r.ok && J(c1._id).status === 'keeper_confirm', 'H-6 闻喜库上传（' + say(r) + '）');
  r = await call('o-k', { action: 'confirmCustStock', id: c1._id });
  ok(r.ok && J(c1._id).status === 'completed', '★ H-7 库管确认完成（' + say(r) + '）');

  // 历史合并件：开着时两车同一份文件、还没转；关着逐车重新生成后各自可转
  seed('open');
  const K2 = RID('merged');
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  const [m1, m2] = carsOf(K2);
  await exp('o-k', { type: 'custstocknotice', jobId: m1._id });
  ok(J(m1._id).noticeFileID && J(m1._id).noticeFileID === J(m2._id).noticeFileID, '（前提）开着时两车同一份文件');
  setGate('closed');
  r = await call('o-k', { action: 'exportCustStock', id: m1._id });
  ok(!r.ok && J(m1._id).status === 'keeper_export', 'H-8 关着直接转合并件：拒（' + say(r) + '）');
  await exp('o-k', { type: 'custstocknotice', jobId: m1._id });
  await exp('o-k', { type: 'custstocknotice', jobId: m2._id });
  r = await call('o-k', { action: 'exportCustStock', id: m1._id });
  const rr = await call('o-k', { action: 'exportCustStock', id: m2._id });
  ok(r.ok && rr.ok && J(m1._id).status === 'wenxi_pending' && J(m2._id).status === 'wenxi_pending' && J(m1._id).noticeFileID !== J(m2._id).noticeFileID, '★ H-9 逐车重新生成后各自转闻喜库（' + say(r) + ' / ' + say(rr) + '）');

  // 已补账等复核：关着可复核通过 / 退回
  const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 };
  for (const pass of [true, false]) {
    seed('open');
    S.customer_stock_jobs = [{ _id: 'cs9', code: 'KH-T-09', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false, truck: '晋测·A0009', zone: 'A3', rows: [L1], actualRows: [L1], wenxiBills: [{ ver: 1 }], logs: [], rev: 7 }];
    S.customer_stock_ledger = [];
    await call('o-k', { action: 'confirmCustStock', id: 'cs9' });
    const D = S.diff_cases[0];
    r = await call('o-a', { action: 'repairCustLedger', diffId: D._id, reason: '核实缺账' });
    // 2026-10-04 C21：补账核齐即结案（closed），不再等复核
    ok(r.ok && S.diff_cases[0].status === 'closed', '（前提）开着时补账，核齐即 closed（C21：原「等复核」）');
    // 2026-10-04 C21：第二轮把这件改回库里旧数据的样子（C21 之前补的、还挂在 review 等复核）——按已结案对待
    if (!pass) S.diff_cases[0].status = 'review';
    setGate('closed');
    const s0 = JSON.stringify([S.diff_cases, S.customer_stock_ledger, S.customer_stock_jobs]);
    r = await call('o-k', { action: 'reviewDiff', id: D._id, pass: pass, note: pass ? '' : '再核' });
    const st = S.diff_cases[0].status;
    const dv = await call('o-k', { action: 'qCustStockDoc', id: 'cs9' });
    const dd = ((dv.data && dv.data.job && dv.data.job.diffs) || []).find(x => x._id === D._id) || {};
    ok(!r.ok && /未知操作/.test(r.msg) && JSON.stringify([S.diff_cases, S.customer_stock_ledger, S.customer_stock_jobs]) === s0 && dv.ok && dd.status === 'closed' && !dd.canResolve && !('canReview' in dd),
      '★ H-10 关着时调「复核' + (pass ? '通过」（新补的 closed 件）' : '退回」（旧 review 件）') + '：reviewDiff 已删被拒、状态和台账不变；详情按已结案（status closed、无处置 / 复核按钮）（' + say(r) + '，库里 ' + st + '，详情 ' + dd.status + '）');
  }
  ok.end('d355');
})().catch(e => { console.error(e); process.exit(1); });
