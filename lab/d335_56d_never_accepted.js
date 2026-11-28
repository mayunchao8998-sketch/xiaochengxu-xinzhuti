// d335 · 2026-09-26 本机代码：审核 5dk / 5dm / 5dn 第 56d 条——从没受理过的车撤掉后对内部照样不出；卡片按钮只给该给的；voiding / 核实件卡住的出路；孤车顺手撤；撤回锁带调用方
// lab/i56/ 下 i56b_six_roles（六个身份 × 各条路看不看得到车）、i56c_verify_deadlock（已受理半翻 + 在核实能弄出来）是隔离审查员的复现原文，一字没改，逐个跑要求没有 FAIL
const path = require('path');
const { execFileSync } = require('child_process');
const T = require('./i56/i56_common');
const { seed, call, APP, H, carsOf, mst, rec, S } = T;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = f => { try { return execFileSync(process.execPath, [path.join(__dirname, 'i56', f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return String(e.stdout || '') + '\nEXIT ' + e.status; } };
async function half(tag) {
  const K = T.RID(tag); let f = 0;
  H.beforeAdd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.carSeq === 2 && !f) { f = 1; const e = new Error('database request timeout (d335)'); e.errCode = -501001; throw e; } };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  H.beforeAdd = null;
  return K;
}
const actsOf = (lg, code) => ((lg.data && lg.data.jobs) || []).filter(j => j.applyCode === code).map(j => j.acts || []);
(async () => {
  console.log('\n【d335】56d 从没受理过的车与卡住的出路');
  [['i56b_six_roles.js', '5dk 撤掉的从没受理过的车：库管、运维在车辆记录、查车、列表、详情、同车牌提醒、导出、AI 都看不到'],
   ['i56c_verify_deadlock.js', '⑤ 已受理半翻 + 转了核实：客户「接着提交」能把车翻完，核实件自动结清']].forEach(([f, m]) => {
    const out = run(f); const fails = out.match(/^\s*FAIL .*$/mg) || [];
    ok(/PASS/.test(out) && !fails.length && !/EXIT/.test(out), m + (fails.length ? '｜' + fails.slice(0, 3).join('｜').trim() : ''));
  });

  // ① 同公司非提交人的卡片上没有「接着提交」「整张撤回」
  seed(); T.clock.skew = 0;
  let K = await half('acts');
  const code = mst(K).applyCode;
  const a1 = actsOf(await call('o-g', { action: 'custStockList' }), code), a2 = actsOf(await call('o-g2', { action: 'custStockList' }), code);
  ok(a1.length && a1.every(x => x.indexOf('withdrawCustApply') >= 0 && x.indexOf('resumeCustApply') >= 0) && a2.length && a2.every(x => x.indexOf('withdrawCustApply') < 0 && x.indexOf('resumeCustApply') < 0),
    '★ 56d-1 提交人卡片有「接着提交」「整张撤回」，同公司别的账号卡片上两个都没有');

  // ② 已受理、车还没翻：提交人卡片不下发「整张撤回」，「接着提交」照给
  seed();
  K = T.RID('acc'); let f2 = 0;
  H.beforeUpd = async (name, d) => { if (name === 'customer_stock_jobs' && d && d.status === 'keeper_export' && !f2) { f2 = 1; const e = new Error('timeout'); e.errCode = -501001; throw e; } };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  H.beforeUpd = null;
  const a3 = actsOf(await call('o-g', { action: 'custStockList' }), mst(K).applyCode).filter(x => x.length);
  const dj = carsOf(K).find(j => j.status === 'applying');
  const dd = await call('o-g', { action: 'qCustStockDoc', id: dj ? dj._id : '' });
  ok(f2 && mst(K).state === 'accepted' && a3.length && a3.every(x => x.indexOf('withdrawCustApply') < 0 && x.indexOf('resumeCustApply') >= 0) && dd.ok && (dd.data.job.acts || []).indexOf('withdrawCustApply') < 0,
    '★ 56d-2 已受理、车还没翻：列表和详情都不下发「整张撤回」，「接着提交」照给');

  // ③ ⑥ ⑦：停在 voiding
  seed(); T.clock.skew = 0;
  K = await half('voiding');
  const m0 = mst(K);
  m0.state = 'voiding'; m0.voidWhy = '客户整张撤回'; m0.voidBy = 'o-g'; m0.voidByRole = 'guest';
  const g2r = await call('o-g2', { action: 'resumeCustApply', applyCode: m0.applyCode });
  ok(!g2r.ok && g2r.msg === '无权限或不存在' && mst(K).state === 'voiding', '★ 56d-6 同公司别的账号在 voiding 上点「接着提交」：「无权限或不存在」，拿不到撤销原话');
  T.clock.skew = 61000;
  await call('o-g', { action: 'reqVerifyOpen', id: K });
  const lv = await call('o-a', { action: 'qReqVerify' });
  const it = lv.ok ? (lv.data.list || [])[0] : null;
  ok(!!it && it.canWithdraw === true, '★ 56d-7 主记录停在 voiding：核实页给运维「整张撤回」（接着撤完）');
  seed(); T.clock.skew = 0;
  K = await half('voiding2');
  Object.assign(mst(K), { state: 'voiding', voidWhy: '客户整张撤回', voidBy: 'o-g', voidByRole: 'guest' });
  const rr = await call('o-g', { action: 'resumeCustApply', applyCode: mst(K).applyCode });
  ok(!rr.ok && mst(K).state === 'voided' && carsOf(K).every(j => j.status === 'canceled' && j.neverAccepted === true), '★ 56d-3 提交人在 voiding 上点「接着提交」：接着把撤回做完、车带 neverAccepted（' + rr.msg + '）');

  // ⑧a：主记录已 voided，还挂着 applying 孤车（晚到的写）→ 客户列表碰到就撤掉，卡片不再是「没提交完」
  seed(); T.clock.skew = 0;
  K = await half('orphan');
  mst(K).state = 'voided'; mst(K).voidWhy = '客户整张撤回'; mst(K).voidByRole = 'guest';
  const lg = await call('o-g', { action: 'custStockList' });
  const cards = ((lg.data && lg.data.jobs) || []).filter(j => j.applyCode === mst(K).applyCode);
  ok(cards.length && cards.every(j => j.status === 'canceled') && carsOf(K).every(j => j.status === 'canceled' && j.neverAccepted === true), '★ 56d-8a voided 主记录下的 applying 孤车：客户列表碰到就撤成取消，不再出「没提交完」卡片');

  // ⑧b：撤回锁带调用方——客户撤回拿着锁时，运维撤回被挡
  seed(); T.clock.skew = 0;
  K = await half('lock');
  T.clock.skew = 61000;
  await call('o-g', { action: 'reqVerifyOpen', id: K });
  const lv2 = await call('o-a', { action: 'qReqVerify' });
  const it2 = lv2.ok ? (lv2.data.list || [])[0] : null;
  const crypto = require('crypto'), ck = t => 'cslock_truck_' + crypto.createHash('sha1').update(t).digest('hex').slice(0, 20);
  S.counters.push({ _id: ck('晋测A0001'), kind: 'csLock', owner: 'wd:o-g:' + K, t: Date.now() });
  const ra = await call('o-a', { action: 'reqVerifyWithdraw', caseId: it2 ? it2._id : '', why: '运维撤' });
  ok(!!it2 && !ra.ok && mst(K).state === 'writing', '★ 56d-8b 客户撤回正拿着锁时，运维撤回被挡（owner 带调用方，不当成同一把锁）（' + ra.msg + '）');

  console.log(bad ? '\n❌ d335 有 ' + bad + ' 处不对' : '\n✅ d335 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
