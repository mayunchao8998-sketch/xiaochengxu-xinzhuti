// 攻击：主记录已转 accepted、车还没转在办时这次执行死了（翻车那一下超时），页面重开后手里没原编号
const T = require('./i56_common');
const { ok, seed, call, APP, H, carsOf, mst, rec, say, S } = T;
(async () => {
  seed();
  const K = T.RID('acc');
  let fired = false;
  H.beforeUpd = async (name, d) => { if (name === 'customer_stock_jobs' && d && (d.status === 'keeper_export' || d.status === 'pending_approval') && !fired) { fired = true; const e = new Error('database request timeout (iso 翻车)'); e.errCode = -501001; throw e; } };
  const r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  H.beforeUpd = null;
  const code = (mst(K) || {}).applyCode;
  console.log('    提交回：' + say(r) + '；主记录 ' + (mst(K) || {}).state + '；车 ' + carsOf(K).map(j => j.status).join(',') + '；reqResults=' + rec(K).code);
  ok(fired && mst(K).state === 'accepted' && carsOf(K).every(j => j.status === 'applying'), '(前提) 主记录 accepted、两车还是 applying');
  const lk = await call('o-k', { action: 'custStockList' });
  const lg = await call('o-g', { action: 'custStockList' });
  console.log('    库管列表见这张：' + (lk.data.jobs || []).filter(j => j.applyCode === code).length + '；客户列表卡片状态：' + (lg.data.jobs || []).filter(j => j.applyCode === code).map(j => j.status).join(','));
  T.clock.skew = 61000;
  const rr = await call('o-g', { action: 'resumeCustApply', applyCode: code });
  const rw = await call('o-g', { action: 'withdrawCustApply', applyCode: code });
  console.log('    客户点「接着提交」：' + say(rr) + '；点「整张撤回」：' + say(rw));
  ok(rr.ok || (rr.msg && rr.msg !== '无权限或不存在'), '客户在自己的「没提交完」卡片上点接着提交，不许回「无权限或不存在」');
  ok(carsOf(K).every(j => j.status !== 'applying'), '已受理的整张最终要转在办（实际 ' + carsOf(K).map(j => j.status).join(',') + '）');
  const ro = await call('o-g', { action: 'reqVerifyOpen', id: K });
  const lv = await call('o-a', { action: 'qReqVerify' });
  const it = lv.ok ? (lv.data.list || [])[0] : null;
  console.log('    转核实：' + say(ro) + '；核实页：' + (it ? ('trace=' + it.trace.state + ' canVoid=' + it.canVoid + ' canWithdraw=' + it.canWithdraw) : '无件'));
  if (it) {
    const rd = await call('o-a', { action: 'reqVerifyDecide', caseId: it._id, verdict: 'done', why: '已受理' });
    console.log('    运维判已办成：' + say(rd) + '；之后车 ' + carsOf(K).map(j => j.status).join(',') + '；库管见 ' + ((await call('o-k', { action: 'custStockList' })).data.jobs || []).filter(j => j.applyCode === code).length);
  }
  // 原编号（前端还在内存里）同编号再交能不能救
  const r2 = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  console.log('    同编号再交：' + say(r2) + '；车 ' + carsOf(K).map(j => j.status).join(','));
  console.log('\n变体：不转核实，前端内存里还有原编号，同编号再交');
  seed();
  const K2 = T.RID('acc2'); let f2 = false;
  H.beforeUpd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.status === 'keeper_export' && !f2) { f2 = true; const e = new Error('timeout'); e.errCode = -501001; throw e; } };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  H.beforeUpd = null;
  const r3 = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  ok(r3.ok && carsOf(K2).every(j => j.status === 'keeper_export'), '同编号再交能补翻（' + say(r3) + '；车 ' + carsOf(K2).map(j => j.status).join(',') + '）');
  T.fin('i56_accept_then_crash');
})().catch(e => { console.error(e); process.exit(1); });
