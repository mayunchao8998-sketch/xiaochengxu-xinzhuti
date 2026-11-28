// d333 · 2026-09-26 本机代码：审核 5cx 第 56c 条——多车申请撤回和正在跑的提交互斥、已受理卡住能出来、报错不带内部 id、运维依据不回客户、撤回只限本人、判「已办成」先核不变量
// lab/i56/ 下两个脚本是隔离审查员的复现原文（i56_accept_then_crash、i56_accepted_double），一字没改，逐个跑要求没有 FAIL；其余断言在本文件
const path = require('path');
const { execFileSync } = require('child_process');
const T = require('./i56/i56_common');
const { seed, call, APP, H, carsOf, mst, rec, gate, S, ACTIVE } = T;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = f => { try { return execFileSync(process.execPath, [path.join(__dirname, 'i56', f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return String(e.stdout || '') + '\nEXIT ' + e.status; } };
(async () => {
  console.log('\n【d333】56c 多车申请撤回互斥与卡住出路');
  [['i56_accept_then_crash.js', '② 受理后翻车前断了：客户点「接着提交」照原编号补翻，最终两车在办'],
   ['i56_accepted_double.js', '② 受理后翻车前断了、换编号同内容重交：不双占（每车一条在办）']].forEach(([f, m]) => {
    const out = run(f); const fails = out.match(/^\s*FAIL .*$/mg) || [];
    ok(/PASS/.test(out) && !fails.length && !/EXIT/.test(out), m + (fails.length ? '｜' + fails.join('｜').trim() : ''));
  });

  // ① 提交还在跑（卡在第二车前）时另一部手机点整张撤回：拒；提交跑完是完整两车，没有孤车
  seed();
  const K1 = T.RID('race'); const g1 = gate(); let hit = false;
  H.beforeAdd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.carSeq === 2 && !hit) { hit = true; await g1.p; } };
  const pSub = call('o-g', Object.assign({ action: 'submitCustStock', reqId: K1 }, APP()));
  for (let i = 0; i < 50 && !hit; i++) await T.tick();
  const rw = await call('o-g', { action: 'withdrawCustApply', applyCode: (mst(K1) || {}).applyCode });
  H.beforeAdd = null; g1.open();
  const rs = await pSub;
  const act = carsOf(K1).filter(j => ACTIVE.indexOf(j.status) >= 0).length;
  ok(hit && !rw.ok && /正在处理|刚被处理过/.test(rw.msg || '') && rs.ok && act === 2 && mst(K1).state === 'accepted' && !carsOf(K1).some(j => j.status === 'applying' || j.status === 'canceled'), '★ 56c-1 提交还在跑时点整张撤回：拒；提交照常办成两车，没有孤车（撤回回「' + rw.msg + '」）');

  // ② 受理后翻车前断了、不点接着提交，直接换编号同内容重交：已受理的 applying 车算在办 → 拦；客户可用按占用算
  seed();
  const K0 = T.RID('acc0'); let f0 = 0;
  H.beforeUpd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.status === 'keeper_export' && !f0) { f0 = 1; const e = new Error('database request timeout (d333)'); e.errCode = -501001; throw e; } };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K0 }, APP()));
  H.beforeUpd = null;
  const K0b = T.RID('acc0b');
  const rn = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K0b }, APP()));
  const lg0 = await call('o-g', { action: 'custStockList' });
  const bal0 = lg0.ok && lg0.data.balance && lg0.data.balance[T.SPEC];
  ok(f0 && mst(K0).state === 'accepted' && carsOf(K0).every(j => j.status === 'applying') && !rn.ok && carsOf(K0b).length === 0 && bal0 && Number(bal0.reservedPieces) === 20,
    '★ 56c-2c 已受理、车还没翻：换编号重交被拦（' + rn.msg + '），可用按 20 件占用算（占 ' + (bal0 && bal0.reservedPieces) + '）');

  // ⑤ 同公司别的账号不能撤；④ 运维撤的依据不回给客户
  seed();
  const K2 = T.RID('half'); let f2 = 0;
  H.beforeAdd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.carSeq === 2 && !f2) { f2 = 1; const e = new Error('database request timeout (d333)'); e.errCode = -501001; throw e; } };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  H.beforeAdd = null;
  const code2 = (mst(K2) || {}).applyCode;
  const rc = await call('o-g2', { action: 'withdrawCustApply', applyCode: code2 });
  ok(f2 && !rc.ok && rc.msg === '无权限或不存在' && mst(K2).state === 'writing', '★ 56c-5 同公司别的账号点整张撤回：「无权限或不存在」，原样不动');
  T.clock.skew = 61000;
  await call('o-g', { action: 'reqVerifyOpen', id: K2 });
  const lv = await call('o-a', { action: 'qReqVerify' });
  const it = lv.ok ? (lv.data.list || [])[0] : null;
  const rd = await call('o-a', { action: 'reqVerifyDecide', caseId: it ? it._id : '', verdict: 'done', why: '看着办成了' });
  ok(!!it && !rd.ok && /没写齐/.test(rd.msg || '') && rec(K2).code === 'verify', '★ 56c-2b 半张的件运维判「已办成」：先核不变量，拒（' + rd.msg + '）');
  const ro = await call('o-a', { action: 'reqVerifyWithdraw', caseId: it ? it._id : '', why: '内部备注：张经理说不要了' });
  const rr = await call('o-g', { action: 'resumeCustApply', applyCode: code2 });
  ok(ro.ok && !rr.ok && rr.msg === '这张申请已整张撤回，请重新提交' && !/张经理|内部备注/.test(JSON.stringify(rr)), '★ 56c-4 运维撤的：客户再点只看到固定句，不看到运维写的依据（' + rr.msg + '）');

  // ③ 出错不走 diagFail：内部 id 不弹到客户手机
  seed();
  const K3 = T.RID('err'); let f3 = 0;
  H.beforeAdd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.carSeq === 2 && !f3) { f3 = 1; const e = new Error('database request timeout (d333)'); e.errCode = -501001; throw e; } };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K3 }, APP()));
  H.beforeAdd = null; T.clock.skew = 61000;
  H.beforeUpd = async (name) => { if (name === 'customer_stock_jobs') { const e = new Error('database request timeout csj_' + K3); e.errCode = -501001; throw e; } };
  const re = await call('o-g', { action: 'withdrawCustApply', applyCode: (mst(K3) || {}).applyCode });
  H.beforeUpd = null;
  ok(!re.ok && (re.unknown || /刚被处理过/.test(re.msg || '')) && !/csj_|csa_|timeout|database/.test(JSON.stringify(re)), '★ 56c-3 整张撤回中途出错：回结果未明 / 刚被处理过，不带内部 id（' + re.msg + '）');
  ok(['voiding', 'writing'].indexOf(mst(K3).state) >= 0, '56c-3b 撤到一半主记录停在 voiding（或没动），不是 accepted（' + mst(K3).state + '）');
  const re2 = await call('o-g', { action: 'withdrawCustApply', applyCode: (mst(K3) || {}).applyCode });
  ok(re2.ok && mst(K3).state === 'voided' && carsOf(K3).every(j => j.status === 'canceled'), '56c-3c 再点一次接着撤完：主记录 voided、车全取消');

  console.log(bad ? '\n❌ d333 有 ' + bad + ' 处不对' : '\n✅ d333 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
