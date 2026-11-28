// 56c：已受理、车没翻（accept 后翻车那下断了）→ 客户先点「转运维核实」→ 看运维和客户各自能不能把它弄出来
const T = require('./i56_common');
const { ok, seed, call, APP, H, carsOf, mst, rec, say, S } = T;
(async () => {
  seed();
  const K = T.RID('dl');
  let fired = false;
  H.beforeUpd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.status === 'keeper_export' && !fired) { fired = true; const e = new Error('timeout'); e.errCode = -501001; throw e; } };
  const r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  H.beforeUpd = null;
  const code = mst(K).applyCode;
  console.log('    提交：' + say(r) + '；主记录 ' + mst(K).state + '；车 ' + carsOf(K).map(j => j.status) + '；rr=' + rec(K).code);
  const ro = await call('o-g', { action: 'reqVerifyOpen', id: K });
  console.log('    客户转核实：' + say(ro) + (ro.data ? JSON.stringify(ro.data) : '') + '；rr=' + rec(K).code);
  const lv = await call('o-a', { action: 'qReqVerify' });
  const it = (lv.data.list || [])[0];
  console.log('    核实页：' + (it ? 'trace=' + it.trace.state + ' canVoid=' + it.canVoid + ' canWithdraw=' + it.canWithdraw : '无件'));
  if (it) {
    const a1 = await call('o-a', { action: 'reqVerifyWithdraw', caseId: it._id, why: '客户要撤' });
    const a2 = await call('o-a', { action: 'reqVerifyDecide', caseId: it._id, verdict: 'done', why: '看过了' });
    const a3 = await call('o-a', { action: 'reqVerifyDecide', caseId: it._id, verdict: 'void', why: '没办' });
    console.log('    运维 整张撤回：' + say(a1) + '；判已办成：' + say(a2) + '；判没办：' + say(a3));
  }
  T.clock.skew = 61000;
  const c1 = await call('o-g', { action: 'resumeCustApply', applyCode: code });
  const c2 = await call('o-g', { action: 'withdrawCustApply', applyCode: code });
  const c3 = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  console.log('    客户 接着提交：' + say(c1) + '；整张撤回：' + say(c2) + '；同编号再交：' + say(c3));
  const K2 = T.RID('dl2');
  const c4 = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  const av = await call('o-g', { action: 'custStockList' });
  console.log('    换编号重交：' + say(c4) + '；可用 ' + JSON.stringify(av.data.balance) + '；车 ' + carsOf(K).map(j => j.status) + '；主记录 ' + mst(K).state);
  ok(carsOf(K).every(j => j.status !== 'applying') || c1.ok || c2.ok || /已|成/.test(String(a => a)), '已受理半翻 + 在核实：总有一方能把它弄出来（否则两头卡死、车和可用被一直占着）');
  T.fin('i56c_verify_deadlock');
})().catch(e => { console.error(e); process.exit(1); });
