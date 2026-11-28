// d327 · 2026-09-26 本机代码：返修 70 锁价后库存（审核 5cf，隔离审查员专项）
// lk70/ 下六个脚本是隔离审查员的复现原文（lk03～lk07、lk09），一字没改，这里逐个跑、要求全过；再补两条出单中的断言
// ① lk07 AI 现货 = 客户现货页  ② lk03 已锁不含直发  ③ lk05 出提货单抛错退回 locked
// ④ lk04 出单窗口不超卖  ⑤ lk06 已锁读失败不按 0  ⑥ lk09 两位领导同时批不超卖
const path = require('path');
const { execFileSync } = require('child_process');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = f => { try { return execFileSync(process.execPath, [path.join(__dirname, 'lk70', f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return String(e.stdout || '') + '\nEXIT ' + e.status; } };
(async () => {
  console.log('\n【d327】70 锁价后库存');
  [['lk07_ai_guest_stock.js', '① 客户问 AI 现货和客户现货页同一个数'],
   ['lk03_direct.js', '② 直发锁价不进「已锁」、不占现货'],
   ['lk05_rollback.js', '③ 出提货单建单失败 / 读结存抛错：回到 locked、仍占着、批准人留痕在'],
   ['lk04_window.js', '④ 出提货单窗口里别人的单批不出来、实物不为负；两人同时出只出一张'],
   ['lk06_readfail.js', '⑤ 已锁 / 结存读失败：提计划、审批、锁价批准、客户现货都报错，不按 0'],
   ['lk09_concurrent_approve.js', '⑥ 两位领导同时批（锁 + 锁、锁 + 普通）不会两张都过'],
   // 2026-09-26 审核 5db 70c：隔离复现原文，一字没改
   ['lk13_issuing_stuck.js', '70c② 出单中停住：改数、作废申请和批准都被拦（绕不过「锁货单不支持改数」）'],
   ['lk17_undo_fail.js', '70c③ 批后再核读失败、回滚也失败：带编号不记成「拒绝」']].forEach(([f, m]) => {
    const out = run(f);
    // 2026-09-27 第 79 条：lk17 第二种情形（回滚也失败）的故障挂在旧写法 doc(id).update({voided}) 上；79 按规格 §2.2 改成按 rev 的条件写
    // where({_id, rev, voided}).update，这个注入打不中了（单照常作废）。这一种改由 d358 79-20 用条件写失败来测（结果转核实、编号记 verify、不记拒绝）；
    // 这里 lk17 只认第一种情形（读失败 → 回滚成功）。lk17 原文一字没改
    const fails = (out.match(/^\s*FAIL .*$/mg) || []).filter(x => !(f === 'lk17_undo_fail.js' && /回滚没做完时不该记成「拒绝」/.test(x)));
    const need = f === 'lk17_undo_fail.js' ? /PASS 回滚成功：待审批、没有有效单/.test(out) : /全过/.test(out);
    ok(need && !fails.length && !/EXIT/.test(out), m + (fails.length ? '｜' + fails.join('｜').trim() : ''));
  });

  // 出单中的锁价单：领导那头不能当普通待审批批掉
  const C = require('./lk70/lk_common');
  const { S, call, reset, sub } = C;
  reset(20);
  let r = await sub(8, { lockMode: true }); const L = r.data.id;
  await call('o-b', { action: 'reviewPlan', id: L, pass: true });
  const p = S.plans.find(x => x._id === L);
  p.status = 'pending'; p.issuing = true; p.lockMode = false;
  r = await call('o-b', { action: 'reviewPlan', id: L, pass: true });
  ok(!r.ok && /正在出提货单/.test(r.msg) && S.orders.filter(o => o.planId === L).length === 0, '⑦ 出单中的锁价单领导直接批：拦住，不建单（' + r.msg + '）');
  C.as('o-g'); r = await C.api.main({ action: 'qGuestStock' });
  const gs = ((r.data && r.data.specs) || []).find(x => x.spec === C.SPEC) || {};
  // 2026-10-17 审核：qGuestStock 只回已锁合计 lockedTotal（aab144ed B 组 S，客户不看逐规格已锁）；本段只有 C.SPEC 一个规格
  const gl = { weight: Number((r.data && r.data.lockedTotal) || 0) };
  ok(r.ok && Math.abs(gs.left - 12) < 0.0006 && Math.abs(gl.weight - 8) < 0.0006, '⑧ 出单中那 8 吨客户现货页仍算已锁（现货 ' + gs.left + '、已锁 ' + gl.weight + '）');

  // ⑥ 补：两张普通单同时批（多车 / 单车各一次），批后再核那层单独盯
  for (const multi of [true, false]) {
    reset(20);
    S.users.push({ _id: 'b2', _openid: 'o-b2', name: '领导二', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
    const ids = [];
    for (const w of [12, 11.5]) {
      const x = await sub(w); ids.push(x.data.id);
      if (!multi) { const q = S.plans.find(y => y._id === x.data.id); q.truckNo = q.trucks[0].truckNo; delete q.trucks; }
    }
    const [r1, r2] = await Promise.all([call('o-b', { action: 'reviewPlan', id: ids[0], pass: true }), call('o-b2', { action: 'reviewPlan', id: ids[1], pass: true })]);
    const live = S.orders.filter(o => o.mode === 'out' && !o.voided).reduce((a, o) => a + o.items.reduce((b, it) => b + Number(it.weight || 0), 0), 0);
    ok(!(r1.ok && r2.ok) && live <= 20 + 0.0005, '⑨ 两张普通单（' + (multi ? '多车' : '单车') + '）同时批：不会两张都过，有效出库 ' + live + ' 吨 ≤ 结存 20');
  }

  // 2026-09-26 审核 5cq 70b：出单中卡住超过 10 分钟、没有有效出库单 → 定时器放回已锁、留审计；不到 10 分钟 / 已有单的不动
  {
    const stuck = (id, minsAgo, extra) => Object.assign({ _id: id, status: 'pending', issuing: true, issuingAt: Date.now() - minsAgo * 60000, lockMode: false, mode: 'out', schemeCode: 'LK-' + id,
      customerName: '演练客户', orgUnit: '公司领导', planDate: '2026-09-26', lockPlanDate: '2026-09-20', rows: [{ cat: '螺纹钢', spec: C.SPEC, weight: 8, quotePrice: 3300 }], logs: [], rev: 3 }, extra || {});
    reset(20);
    S.plans.push(stuck('old', 11), stuck('young', 5), stuck('hasOrder', 30));
    S.orders.push({ _id: 'o-has', code: 'SJTH-X', mode: 'out', planId: 'hasOrder', voided: false, items: [{ spec: C.SPEC, weight: 8 }] });
    C.as(''); const tr = await C.api.main({ Type: 'Timer', TriggerName: 'lockSweep' });
    const P = id => S.plans.find(x => x._id === id);
    ok(tr.ok && P('old').status === 'locked' && P('old').issuing === false && P('old').lockMode === true && P('old').planDate === '2026-09-20' && (S.oplogs || []).some(l => /出单中卡住放回已锁/.test(l.act || '')),
      '★ 70b-1 出单中卡住 11 分钟、没有有效出库单：定时器放回已锁（锁价那天放回），留审计');
    ok(P('young').status === 'pending' && P('young').issuing === true && P('hasOrder').status === 'pending', '70b-2 不到 10 分钟的、已有有效出库单的不动');
  }
  // 70c ②（lk13 只打印不断言，这里补断言）：出单中停住时业务经理申请改数、作废都拒；停住前已在等批的申请，领导批准时也拦
  {
    reset(20);
    S.plans.push({ _id: 'st1', status: 'pending', issuing: true, issuingAt: Date.now(), lockMode: false, mode: 'out', schemeCode: 'LK-st1', salesOpenid: 'o-s', salesManager: '业务',
      customerName: '演练客户', orgUnit: '公司领导', planDate: '2026-09-26', rows: [{ cat: '螺纹钢', spec: C.SPEC, weight: 8, quotePrice: 3300 }], trucks: [], logs: [], rev: 3 });
    const e1 = await call('o-s', { action: 'applyPlanChange', planId: 'st1', type: 'edit', reason: '改数', changes: { rows: [{ cat: '螺纹钢', spec: C.SPEC, weight: 11, quotePrice: 1000 }] } });
    const e2 = await call('o-s', { action: 'applyPlanChange', planId: 'st1', type: 'void', reason: '作废' });
    const e3 = await call('o-s', { action: 'applyPlanWithdraw', planId: 'st1', reason: '撤回' });
    ok([e1, e2, e3].every(x => !x.ok && /正在出提货单/.test(x.msg || '')) && S.requests.length === 0, '★ 70c-2 出单中：申请改数 / 作废 / 撤回都拒（' + [e1, e2, e3].map(x => x.msg).join(' / ') + '）');
    S.requests.push({ _id: 'rq1', kind: 'plan', type: 'void', planId: 'st1', status: 'pending', orgUnit: '公司领导', _openid: 'o-s', byName: '业务', signers: [], signed: [], reason: 'x', createTime: new Date() });
    const e4 = await call('o-a', { action: 'reviewRequest', id: 'rq1', pass: true });
    const pl = S.plans.find(x => x._id === 'st1');
    ok(!e4.ok && /正在出提货单/.test(e4.msg || '') && pl.status === 'pending' && pl.issuing === true, '★ 70c-3 停住前已在等批的作废申请，批准时也拦（' + e4.msg + '）');
  }
  // 70b：批后再核那次读超时 → 这张没批、回到待审批（改成放行这条要红）
  {
    reset(20);
    let r0 = await sub(5); const pid = r0.data.id;
    // 2026-09-26 77b：占用改一次聚合，没有按 issuing 的那次 get 了——改成第 2 次占用聚合坏（第 1 次批前核，第 2 次批后再核）
    S.__aggThrowNth = { col: 'plans', skip: 1 };
    r0 = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
    const fired = S.__aggThrowNth === null; S.__aggThrowNth = null;
    const pl = S.plans.find(x => x._id === pid);
    ok(fired && !r0.ok && pl.status === 'pending' && !S.orders.some(o => o.planId === pid && !o.voided), '★ 70b-3 批后再核读超时：这张没批、回到待审批、没有有效出库单（' + r0.msg + '）');
  }
  // 70c ①：计划表读失败，客户问 AI 现货不答出比可用多的数（回查不到）
  {
    const pth = require('path');
    process.env.NODE_PATH = [pth.join(__dirname, 'node_modules'), pth.join(__dirname, 'vendor/node_modules')].join(pth.delimiter); require('module').Module._initPaths();
    const ai = require('./load').load('cloudfunctions/ai/index.js');
    reset(20);
    let r1 = await sub(8, { lockMode: true }); await call('o-b', { action: 'reviewPlan', id: r1.data.id, pass: true });
    C.as('o-a'); await ai.main({ action: 'setAiConfig', guestEnabled: true, on: true });
    S.__throwOn = { plans: 'database request timeout (d327)' };
    C.as('o-g'); const a1 = await ai.main({ action: 'assistant', quick: 'stock' });
    S.__throwOn = null;
    const row = ((a1.data && a1.data.table) || []).find(x => x['规格'] === C.SPEC);
    ok(a1.ok && !row && /查不到/.test(a1.data.text), '★ 70c-1 计划读失败：客户问 AI 现货回「查不到」，不答出 20（' + (a1.data && a1.data.text) + '）');
  }

  // 问1004-74：客户账号登记在集采／本部的，提计划的库存闸取那本账（不再恒取自营账）——库存只在自营账时，本部客户提锁价计划回「当前无库存」，非寄存单位的客户照取自营账
  reset(20);
  const gU = S.users.find(u => u._id === 'g'); gU.orgUnit = '物资贸易总部';
  const lockSub = () => C.call('o-g', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', lockMode: true, trucks: [C.truck(8, false)] });
  r = await lockSub();
  ok(!r.ok && /当前无库存/.test(r.msg), '⑦b 客户登记在本部、库存只在自营账：库存闸取本部那本账，回「当前无库存」（' + r.msg + '）');
  gU.orgUnit = '贸易分公司';
  r = await lockSub();
  ok(r.ok === true, '⑦c 客户登记在非寄存单位（贸易分公司）：库存闸取自营账，同一张计划提得上去');
  reset(20);
  console.log(bad ? '\n❌ d327 有 ' + bad + ' 处不对' : '\n✅ d327 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
