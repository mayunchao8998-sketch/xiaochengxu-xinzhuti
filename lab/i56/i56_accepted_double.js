// 攻击：已受理但车没翻（applying）期间客户按提示「重新提交」换编号，之后旧编号再到 → 同一车、同一批存货占两遍？
const T = require('./i56_common');
const { ok, seed, call, APP, H, carsOf, mst, rec, say, S, ACTIVE } = T;
(async () => {
  seed();
  const K = T.RID('dbl'), K2 = T.RID('dbl2'); let f = false;
  H.beforeUpd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.status === 'keeper_export' && !f) { f = true; const e = new Error('timeout'); e.errCode = -501001; throw e; } };
  const r1 = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  H.beforeUpd = null;
  const lg = await call('o-g2', { action: 'custStockList' });
  const acts = ((lg.data.jobs || []).find(j => j.status === 'applying') || {}).acts;
  console.log('    同公司非提交人卡片 acts：' + JSON.stringify(acts));
  T.clock.skew = 61000;
  const rr = await call('o-g', { action: 'resumeCustApply', applyCode: mst(K).applyCode });
  console.log('    第一次：' + say(r1) + '；主记录 ' + mst(K).state + '；接着提交：' + say(rr));
  const rn = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  console.log('    按提示换编号重新提交：' + say(rn));
  const ro = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  console.log('    旧编号迟到再交：' + say(ro));
  const byT = {}; S.customer_stock_jobs.filter(j => ACTIVE.indexOf(j.status) >= 0).forEach(j => { byT[j.truck] = (byT[j.truck] || 0) + 1; });
  const pcs = S.customer_stock_jobs.filter(j => ACTIVE.indexOf(j.status) >= 0).reduce((a, j) => a + j.rows[0].pieces, 0);
  ok(Object.values(byT).every(x => x === 1), '每辆车只一条在办（' + JSON.stringify(byT) + '，占 ' + pcs + ' 件）');
  const b = await call('o-g', { action: 'custStockList' });
  console.log('    客户可用：' + JSON.stringify(b.data.balance && b.data.balance[T.SPEC]));
  T.fin('i56_accepted_double');
})().catch(e => { console.error(e); process.exit(1); });
