'use strict';
// d725 · V1-5 链路⑥：内部单位寄存货（unitstock）入库 → 出库一整趟，走真实 api 路由
//   入库：业务经理提交 → 物采核对 → 库管确认（账面加、流水一条）
//   出库：业务经理提交 → 本单位领导批（占用）→ 库管导出（转在途）→ 闻喜库只做三件事：收任务、拍四张单据、填数量 → 库管确认（账面减、流水一条）
//   每步核：单据状态、余额四栏（账面/占用/在途/可用）、流水条数、越权岗全拒且库不变、按单位隔离；自营库存（看板、客户可见余量、出库单）一吨不动。
const C = require('./v15chain');
const { S, ok, call, seed, denyAll, finish, UNIT } = C;
const SPEC = 'Φ16×9000';
let n = 0; const rq = () => 'FAKE-d725-' + (++n) + '-000000000000000000';
const job = id => S.unit_stock_jobs.find(j => j._id === id);
const bal = () => S.unit_stock_bal.find(b => b.unit === UNIT && b.spec === SPEC);
const balOf = async who => { const r = await call(who, { action: 'qUnitStockBal', unit: UNIT, spec: SPEC }); return r.ok ? r.data : null; };
const rev = async (who, id) => { const r = await call(who, { action: 'qUnitStockDoc', id }); return r.ok ? r.data.rev : null; };
async function own() {
  const a = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
  const g = await call('FAKE_guest', { action: 'qGuestStock' });
  return JSON.stringify([(a.data.specAgg || []).find(x => x._id === SPEC) || null, ((g.data || {}).specs || []).find(x => x.spec === SPEC) || null, S.orders.length, S.plans.length]);
}
(async () => {
  console.log('\n【d725】内部单位寄存货一整趟');
  seed(s => { s.unit_stock_bal = []; s.unit_stock_ledger = []; });
  const own0 = await own();
  let r;

  console.log('\n① 入库：业务经理提交 → 物采核对 → 库管确认');
  const inEv = { action: 'submitUnitIn', reqId: rq(), unit: UNIT, date: '2026-10-04', truck: 'FAKE_车U', driver: 'FAKE_司机', driverPhone: '', rows: [{ spec: SPEC, pieces: 40, weight: 20 }] };
  await denyAll(Object.assign({}, inEv, { reqId: rq() }), ['FAKE_sales', 'FAKE_admin'], '提交寄存入库（外单位业务经理也拒）');
  r = await call('FAKE_sales', inEv);
  const inId = r.data && r.data.id;
  ok(r.ok && job(inId).status === 'purchase_check' && /^DW-RK-/.test(job(inId).code), '提交落库：待物采核对、DW-RK 号　' + (r.msg || ''));
  r = await call('FAKE_sales', inEv);
  ok(r.ok && r.data.id === inId && S.unit_stock_jobs.length === 1, '同一请求重放不多建');
  await denyAll({ action: 'checkUnitIn', reqId: rq(), id: inId, rev: job(inId).rev }, ['FAKE_purchase', 'FAKE_admin'], '核对寄存入库');
  r = await call('FAKE_purchase', { action: 'checkUnitIn', reqId: rq(), id: inId, rev: await rev('FAKE_purchase', inId) });
  ok(r.ok && job(inId).status === 'keeper_confirm', '物采核对 → 待库管确认　' + (r.msg || ''));
  const cin = { action: 'confirmUnitIn', reqId: rq(), id: inId, rev: job(inId).rev, actualRows: [{ spec: SPEC, pieces: 40, weight: 20 }] };
  await denyAll(cin, ['FAKE_keeper', 'FAKE_admin'], '确认寄存入库');
  r = await call('FAKE_keeper', Object.assign({}, cin, { reqId: rq(), rev: await rev('FAKE_keeper', inId) }));
  ok(r.ok && job(inId).status === 'completed', '库管确认 → 完成　' + (r.msg || ''));
  ok(bal() && bal().book === 20 && bal().bookPieces === 40 && S.unit_stock_ledger.length === 1, '账面 40 件 20 吨、流水一条');
  ok(await own() === own0, '自营库存一吨不动（看板、客户可见、出库单、计划）');

  console.log('\n② 按单位隔离');
  const b1 = await balOf('FAKE_sales');
  ok(b1 && b1.book === 20 && b1.available === 20, '本单位业务经理看到账面 20、可用 20');
  ok(await balOf('FAKE_bossU') && await balOf('FAKE_boss') && await balOf('FAKE_keeper'), '本单位领导、公司领导、库管能看');
  for (const who of ['FAKE_sales2', 'FAKE_bossX', 'FAKE_guest', 'FAKE_wenxi', 'FAKE_purchase']) {
    const x = await call(who, { action: 'qUnitStockBal', unit: UNIT, spec: SPEC });
    ok(!x.ok, who + ' 看不到本单位寄存余额');
  }
  r = await call('FAKE_sales2', { action: 'qUnitStockLedger', unit: UNIT });
  ok(!r.ok, '外单位业务经理看不到本单位流水');

  console.log('\n③ 出库：提交 → 本单位领导批 → 库管导出');
  const outEv = { action: 'submitUnitOut', reqId: rq(), unit: UNIT, date: '2026-10-04', truck: 'FAKE_车V', driver: 'FAKE_司机', driverPhone: '', rows: [{ spec: SPEC, pieces: 10, weight: 5 }] };
  r = await call('FAKE_sales', outEv);
  const outId = r.data && r.data.id;
  ok(r.ok && job(outId).status === 'pending_approval', '提交出库 → 待领导批　' + (r.msg || ''));
  r = await call('FAKE_sales', { action: 'submitUnitOut', reqId: rq(), unit: UNIT, date: '2026-10-04', truck: 'FAKE_车W', driver: 'FAKE_司机', driverPhone: '', rows: [{ spec: SPEC, pieces: 36, weight: 18 }] });
  ok(r.ok, '再提一张 18 吨（提交时可用 20）　' + (r.msg || ''));
  const bigId = r.data && r.data.id;
  const rv = { action: 'reviewUnitOut', reqId: rq(), id: outId, rev: job(outId).rev, approve: true };
  await denyAll(rv, ['FAKE_bossU', 'FAKE_boss', 'FAKE_admin'], '批寄存出库（外单位领导、业务经理、库管都拒）');
  r = await call('FAKE_bossU', Object.assign({}, rv, { reqId: rq(), rev: await rev('FAKE_bossU', outId) }));
  ok(r.ok && job(outId).status === 'keeper_export', '本单位领导批 → 待库管导出　' + (r.msg || ''));
  ok(bal().reserved === 5 && bal().book === 20, '占用 5 吨，账面不动');
  r = await call('FAKE_bossU', { action: 'reviewUnitOut', reqId: rq(), id: bigId, rev: await rev('FAKE_bossU', bigId), approve: true });
  ok(!r.ok && job(bigId).status === 'pending_approval' && bal().reserved === 5, '超可用的批不了：' + r.msg);
  r = await call('FAKE_bossU', { action: 'reviewUnitOut', reqId: rq(), id: bigId, rev: await rev('FAKE_bossU', bigId), approve: false, reviewNote: 'FAKE_超了' });
  ok(r.ok && job(bigId).status === 'rejected' && bal().reserved === 5, '驳回 → rejected、不占用');
  const ex = { action: 'exportUnitOut', reqId: rq(), id: outId, rev: job(outId).rev };
  await denyAll(ex, ['FAKE_keeper', 'FAKE_admin'], '导出寄存提货通知单');
  r = await call('FAKE_keeper', Object.assign({}, ex, { reqId: rq(), rev: await rev('FAKE_keeper', outId) }));
  ok(r.ok && job(outId).status === 'wenxi_pending' && job(outId).exported === true, '库管导出 → 待闻喜库　' + (r.msg || ''));
  ok(bal().reserved === 0 && bal().inTransit === 5 && bal().book === 20, '占用转在途 5 吨，账面不动');
  r = await call('FAKE_sales', { action: 'cancelUnitOut', reqId: rq(), id: outId, rev: job(outId).rev });
  ok(!r.ok && job(outId).status === 'wenxi_pending', '导出后业务经理撤不了');

  console.log('\n④ 闻喜库三件事：收任务、拍四张单据、填数量');
  r = await call('FAKE_wenxi', { action: 'qWenxiTasks' });
  const task = r.ok && r.data.find(x => x._id === 'us_' + outId);
  ok(task, '闻喜库收到任务');
  const code = job(outId).code, ph = k => ['cloud://env/FAKE/wenxi/' + code + '/' + k + '.jpg'];
  const up = { action: 'uploadWenxiBill', reqId: rq(), id: 'us_' + outId, truck: 'FAKE_车V', bill: ph('bill'), stamp: ph('stamp'), head: ph('head'), tail: ph('tail'), pieces: [{ spec: SPEC, pieces: 10 }], weights: [{ spec: SPEC, weight: 5 }] };
  r = await call('FAKE_wenxi', Object.assign({}, up, { reqId: rq(), tail: [] }));
  ok(!r.ok && job(outId).status === 'wenxi_pending', '缺车尾照被拒');
  r = await call('FAKE_wenxi', Object.assign({}, up, { reqId: rq(), truck: 'FAKE_别的车' }));
  ok(!r.ok && job(outId).status === 'wenxi_pending', '车号不是本单被拒');
  await denyAll(Object.assign({}, up, { reqId: rq() }), ['FAKE_wenxi', 'FAKE_admin'], '闻喜库上传');
  r = await call('FAKE_wenxi', Object.assign({}, up, { reqId: rq() }));
  ok(r.ok && job(outId).status === 'keeper_confirm', '拍四张、填 10 件 5 吨 → 待库管确认　' + (r.msg || ''));
  ok(S.unit_stock_ledger.length === 1 && bal().book === 20, '现场上传不入账');
  for (const act of ['submitUnitOut', 'reviewUnitOut', 'exportUnitOut', 'confirmUnitOut', 'confirmUnitQty']) {
    const x = await call('FAKE_wenxi', { action: act, reqId: rq(), id: outId, unit: UNIT, rev: job(outId).rev, approve: true, rows: [] });
    if (x.ok) ok(false, '闻喜库竟能 ' + act);
  }
  ok(true, '闻喜库调其它寄存动作全拒');

  console.log('\n⑤ 库管确认出库');
  const co = { action: 'confirmUnitOut', reqId: rq(), id: outId, rev: job(outId).rev };
  await denyAll(co, ['FAKE_keeper', 'FAKE_admin'], '确认寄存出库');
  r = await call('FAKE_keeper', Object.assign({}, co, { reqId: rq(), rev: await rev('FAKE_keeper', outId) }));
  ok(r.ok && job(outId).status === 'completed', '库管确认 → 完成　' + (r.msg || ''));
  ok(bal().book === 15 && bal().bookPieces === 30 && bal().inTransit === 0 && S.unit_stock_ledger.length === 2, '账面 30 件 15 吨、在途清零、流水两条');
  const b2 = await balOf('FAKE_sales');
  ok(b2 && b2.book === 15 && b2.available === 15, '业务经理读到的余额与库里一致');
  r = await call('FAKE_bossU', { action: 'qUnitStockLedger', unit: UNIT, spec: SPEC });
  const lrows = r.ok ? (r.data.list || r.data.rows || r.data) : [];
  const net = (Array.isArray(lrows) ? lrows : []).reduce((s, l) => s + (l.direction === 'out' ? -1 : 1) * Number(l.weight || 0), 0);
  ok(Array.isArray(lrows) && lrows.length === 2 && Math.abs(net - bal().book) < 1e-9, '流水合计 ' + net + ' = 账面 ' + bal().book);
  ok(await own() === own0, '整趟下来自营库存一吨不动');
  finish('d725');
})().catch(e => { console.error(e); process.exit(2); });
