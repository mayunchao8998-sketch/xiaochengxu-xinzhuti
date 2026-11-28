// d441 · 2026-09-27 U12（第十一轮落实单；Codex X9、E2）：历史多车在五把开关全关后逐车安全处理或停止放行
// 先开着开关造历史件（多车提交、领导审、合并出一份通知单、合并导出、部分上传），再把五把全关，逐个状态核：
// 待库管导出拿着合并单 → 拒、逐车重新生成后逐车导出（闻喜库通知只带本车单号；最后一车拿着合并单也拒）
// 待闻喜库 → 按车上传只动本车；待库管确认的入库车 → 按车确认、台账一行只属本车；出库车 → 停止放行
// 待领导审 → 审一车连带同申请兄弟车一起过（现状，报审核）
const H = require('./h83_common');
const { S, RID, seed, setGate, call, exp, say, stub, SPEC, PT } = H;
const ok = H.mkOk();
const ON = { multiCar: true, mergeNotice: true, repairLedger: false, custOut: true, retake: false };
const OFF = { multiCar: false, mergeNotice: false, repairLedger: false, custOut: false, retake: false };
const R = p => ({ spec: SPEC, pieces: p, weight: Number((p * PT).toFixed(3)) });
const MSG = '合并通知单已停，请逐车重新生成';
let K = 0;
const submit = async (dir, n) => {
  const k = ++K;
  const r = await call('o-g', { action: 'submitCustStock', reqId: RID('m' + k), direction: dir,
    trucks: Array.from({ length: n }, (_, i) => ({ truck: '晋测H' + k + '00' + (i + 1), driver: '司机' + i, driverPhone: '1380000002' + i, rows: [R(i + 2)] })) });
  if (!(r && r.ok)) throw new Error('造数据失败 ' + say(r));
  return S.customer_stock_jobs.filter(j => j.applyCode && j.applyCode === S.customer_stock_jobs.filter(x => x.applyCode).slice(-1)[0].applyCode).sort((a, b) => a.carSeq - b.carSeq);
};
const up = (j, n) => call('o-w', { action: 'uploadWenxiBill', id: 'cs_' + j._id, reqId: RID('u' + j._id), pieces: [{ spec: SPEC, pieces: j.rows[0].pieces }],
  bill: ['cloud://bill-' + j.code], stamp: ['cloud://stamp-' + j.code], head: ['cloud://head-' + j.code], tail: ['cloud://tail-' + j.code] });
const sent = () => stub.__sent().filter(x => x.api === 'subscribeMessage.send').map(x => x.arg);
const codes = () => sent().map(a => a.touser + ':' + a.data.character_string4.value).join(' ');
const st = js => js.map(j => j.status).join('/');
const fp = j => JSON.stringify([j.status, j.rev, j.noticeFileID, j.wenxiBills, j.ledgered]);

(async () => {
  console.log('\n【d441】U12 历史多车：开关全关后逐车处理或停止放行');
  seed(ON);
  // ── 造历史件（开关开着）
  const m1 = await submit('in', 3);                                                    // 待库管导出、拿着合并单
  await call('o-bt', { action: 'reviewCustStock', id: m1[0]._id, pass: true });
  await exp('o-k', { type: 'custstocknotice', jobId: m1[0]._id });
  const m2 = await submit('in', 3);                                                    // 合并导出后：一车待库管确认、两车待闻喜库
  await call('o-bt', { action: 'reviewCustStock', id: m2[0]._id, pass: true });
  await exp('o-k', { type: 'custstocknotice', jobId: m2[0]._id });
  await call('o-k', { action: 'exportCustStock', id: m2[0]._id });
  await up(m2[0]);
  const m3 = await submit('out', 2);                                                   // 出库两车都待库管确认
  await exp('o-k', { type: 'custstocknotice', jobId: m3[0]._id });
  await call('o-k', { action: 'exportCustStock', id: m3[0]._id });
  await up(m3[0]); await up(m3[1]);
  const m4 = await submit('in', 2);                                                    // 待领导审
  const f1 = m1[0].noticeFileID;
  ok(m1.every(j => j.status === 'keeper_export' && j.noticeFileID === f1) && st(m2) === 'keeper_confirm/wenxi_pending/wenxi_pending' && m2.every(j => j.noticeFileID === m2[0].noticeFileID)
    && st(m3) === 'keeper_confirm/keeper_confirm' && st(m4) === 'pending_approval/pending_approval',
    '441-0 历史件造好：甲 ' + st(m1) + ' 共用一份单；乙 ' + st(m2) + '；丙（出库）' + st(m3) + '；丁 ' + st(m4));

  setGate(OFF);
  const L0 = S.customer_stock_ledger.length;
  console.log('\n一、待库管导出、拿着合并单（甲）');
  let b = m1.map(fp); stub.__clearSent();
  let r = await call('o-k', { action: 'exportCustStock', id: m1[0]._id });
  ok(r && !r.ok && r.msg === MSG && m1.every((j, i) => fp(j) === b[i]) && !sent().length, '★ 441-1 拿合并单导出 → 拒「' + (r && r.msg) + '」，三车不动、不发通知');
  r = await exp('o-k', { type: 'custstocknotice', jobId: m1[0]._id, jobIds: m1.map(j => j._id) });
  ok(r && !r.ok && r.msg === MSG, '441-2 再合并生成 → 拒「' + (r && r.msg) + '」');
  b = m1.map(fp);
  r = await exp('o-k', { type: 'custstocknotice', jobId: m1[0]._id });
  ok(r && r.ok && m1[0].noticeFileID !== f1 && m1[0].noticeFileName.indexOf(m1[0].code) >= 0 && m1[0].noticeCars === 1 && fp(m1[1]) === b[1] && fp(m1[2]) === b[2],
    '441-3 第 1 车逐车重新生成：新文件只属本车（' + m1[0].noticeFileName + '），兄弟车不动');
  stub.__clearSent(); b = m1.map(fp);
  r = await call('o-k', { action: 'exportCustStock', id: m1[0]._id });
  ok(r && r.ok && m1[0].status === 'wenxi_pending' && codes() === 'o-w:' + m1[0].code && fp(m1[1]) === b[1] && fp(m1[2]) === b[2],
    '★ 441-4 第 1 车导出：只本车转闻喜库，通知 [' + codes() + ']（原来报整张申请号），兄弟车 ' + st(m1.slice(1)));
  await exp('o-k', { type: 'custstocknotice', jobId: m1[1]._id });
  stub.__clearSent(); await call('o-k', { action: 'exportCustStock', id: m1[1]._id });
  ok(m1[1].status === 'wenxi_pending' && codes() === 'o-w:' + m1[1].code && m1[2].status === 'keeper_export', '441-5 第 2 车同样逐车办：通知 [' + codes() + ']');
  b = fp(m1[2]); stub.__clearSent();
  r = await call('o-k', { action: 'exportCustStock', id: m1[2]._id });
  ok(r && !r.ok && r.msg === MSG && fp(m1[2]) === b && !sent().length && m1[2].noticeFileID === f1,
    '★ 441-6 兄弟车都走了、第 3 车手里还是那份合并单 → 照样拒「' + (r && r.msg) + '」（原来放过去）');
  await exp('o-k', { type: 'custstocknotice', jobId: m1[2]._id });
  stub.__clearSent(); r = await call('o-k', { action: 'exportCustStock', id: m1[2]._id });
  ok(r && r.ok && codes() === 'o-w:' + m1[2].code && new Set(m1.map(j => j.noticeFileID)).size === 3, '441-7 第 3 车重新生成后导出：通知 [' + codes() + ']，三车三份文件');

  console.log('\n二、待闻喜库（乙 2、3 车，手里是导出过的合并单）');
  b = m2.map(fp); stub.__clearSent();
  r = await up(m2[1]);
  ok(r && r.ok && m2[1].status === 'keeper_confirm' && codes().split(' ').every(x => x.endsWith(':' + m2[1].code)) && sent().length === 2 && fp(m2[0]) === b[0] && fp(m2[2]) === b[2]
    && (m2[1].wenxiBills || []).length === 1 && JSON.stringify(m2[1].wenxiBills).indexOf(m2[2].code) < 0,
    '★ 441-8 按车上传只动本车：' + st(m2) + '，通知 [' + codes() + ']');

  console.log('\n三、待库管确认');
  const L1 = S.customer_stock_ledger.length; stub.__clearSent(); b = m2.map(fp);
  r = await call('o-k', { action: 'confirmCustStock', id: m2[0]._id });
  const lr = S.customer_stock_ledger.slice(L1);
  ok(r && r.ok && m2[0].status === 'completed' && lr.length === 1 && lr[0].jobId === m2[0]._id && lr[0].code === m2[0].code && lr[0].truck === m2[0].truck && lr[0].pieces === m2[0].rows[0].pieces
    && codes() === 'o-g:' + m2[0].code && fp(m2[1]) === b[1] && fp(m2[2]) === b[2],
    '★ 441-9 入库车按车确认：台账一行只属本车（' + lr.map(x => x.code + ' ' + x.truck + ' ' + x.pieces + ' 件').join('') + '），通知 [' + codes() + ']');
  b = m3.map(fp); const L2 = S.customer_stock_ledger.length; stub.__clearSent();
  const rs = [await call('o-k', { action: 'confirmCustStock', id: m3[0]._id }), await call('o-k', { action: 'confirmCustStock', id: m3[1]._id })];
  ok(rs.every(x => x && !x.ok) && m3.every((j, i) => fp(j) === b[i]) && S.customer_stock_ledger.length === L2 && !sent().length,
    '★ 441-10 出库车（客户出库关）→ 停止放行：' + rs.map(x => '拒「' + (x && x.msg) + '」').join('、') + '，不写台账、不发通知');

  console.log('\n四、待领导审（丁）');
  stub.__clearSent();
  r = await call('o-bt', { action: 'reviewCustStock', id: m4[0]._id, pass: true });
  ok(r && r.ok && st(m4) === 'keeper_export/keeper_export' && codes().split(' ').every(x => x.endsWith(':' + m4[0].code)),
    '441-11 现状（报审核）：审第 1 车，同申请的第 2 车一起过（' + st(m4) + '），通知只带第 1 车单号 [' + codes() + ']；之后逐车生成、导出照一');
  ok(S.customer_stock_ledger.length === L0 + 1, '441-12 全关以后台账只多乙 1 车那一行（新增 ' + (S.customer_stock_ledger.length - L0) + '）');
  ok.end('d441');
})().catch(e => { console.error(e); process.exit(1); });
