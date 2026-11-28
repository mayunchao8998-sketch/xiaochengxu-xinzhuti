'use strict';
// -*- coding: utf-8 -*-
// d7304 · 问1004-38 指令5 戊2 分支（前半）：驳回／撤回／作废／改数 × 自营／集采／本部
//   每个分支做完：在库、占用（看板 futOut）、应收各回到手算值；驳回、撤回、作废后占用为 0；每个分支后调反查器（非库管视角）。
//   反证（一次一个）：MUT=REJ 驳回不改状态｜MUT=WD 撤回不改状态｜MUT=VOID 批准作废不落 voided｜MUT=EDIT 批准改数不落新明细 → 对应分支必红。
//   只记红不修。闻喜库填数＝直接调 uploadWenxiBill（0.02 吨一件）。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, KEEPER_OWN, GUEST, CUSTN, PRICE, probe, ok, note, r3, rid } = D;
const MUT = process.env.MUT || '';
const MUTS = { REJ: ["logs: _.push([logOf(me, '驳回计划', note)]) }", "logs: _.push([logOf(me, '驳回计划', note)]), status: 'pending' }"],
  WD: ["status: 'canceled', cancelBy: me.name, cancelTime: db.serverDate(),", "status: 'customer_submitted', cancelBy: me.name, cancelTime: db.serverDate(),"],
  VOID: ['data: { rev: _.inc(1), voided: true, voidTime: new Date(), voidBy: me.name, logs: logs }', 'data: { rev: _.inc(1), logs: logs }'],
  EDIT: ['{ const kl = keepLineIds(order.items, items, me.name, req.reason); items = kl.rows;', '{ const kl = keepLineIds(order.items, items, me.name, req.reason); items = order.items;'] };
const rep = MUT ? [{ from: MUTS[MUT][0], to: MUTS[MUT][1] }] : [];
const env = K.load(rep), call = env.call;
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
const CN = (b, k) => CUSTN(b) + k;
const msg = r => String((r && (r.msg || (r.ok ? 'ok' : ''))) || '').slice(0, 40);
const planOf = id => (S.plans || []).find(p => String(p._id) === String(id));
const outOf = id => (S.orders || []).find(o => o.mode === 'out' && String(o.planId || '') === String(id));
const trucksOf = (b, k, w) => [{ truckNo: 'FAKE_车' + TAG[b] + k, driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.round(w / 0.02), weight: w, quotePrice: PRICE[b] }] }];
const subBy = (who, b, k, w, extra) => call(who, Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: CN(b, k), projectName: 'FAKE_项目' + TAG[b] + k, address: '山西省运城市', trucks: trucksOf(b, k, w) }, extra || {}));
const extraOf = b => b ? { stockOwner: b, payTerm: 'credit', creditTerms: T1 } : {};
const wxFill = (o, w) => { const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg']; return call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t'), pieces: [{ spec: SPEC, pieces: Math.round(w / 0.02) }] }); };
const arOf = (b, k) => (S.ar_entries || []).filter(e => e.customerKey === D.CK(CN(b, k)));
const arSum = (b, k) => arOf(b, k).reduce((n, e) => n + (Number(e.amountFen) || 0), 0);
const reqOf = oid => (S.requests || []).filter(q => String(q.orderId) === String(oid)).slice(-1)[0];
const DW = { '': 0, [JC]: 0.30, [HQ]: 0.80 }, W = (b, x) => r3(x + DW[b]);   // 三家吨数错开，反查器按吨数认得出谁家的
const other = b => FAM.filter(x => x !== b)[0];
// 一张已批、库管已确认的单（用于作废、改数）：返回 { pid, o }
async function approved(b, k, w, fill) {
  const r = await subBy(SALES[b], b, k, w, extraOf(b)); const pid = r && r.data && r.data.id;
  ok(r && r.ok === true && !!pid, NAME[b] + '·' + k + '：业务经理提 ' + w + ' 吨计划　' + msg(r));
  const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true }); const o = outOf(pid);
  ok(r2 && r2.ok === true && !!o, NAME[b] + '·' + k + '：领导批准、出库单已生成　' + msg(r2));
  if (o && fill) {
    const x = await call(KEEPER_OWN[b], { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }); if (!(x && x.ok)) o.exported = true;
    const rf = await wxFill(o, fill); ok(rf && rf.ok === true, NAME[b] + '·' + k + '：闻喜库填 ' + fill + '　' + msg(rf));
    const rc = await call(KEEPER_OWN[b], { action: 'keeperConfirmBill', id: String(o._id) }); ok(rc && rc.ok === true, NAME[b] + '·' + k + '：库管确认出库　' + msg(rc));
  }
  if (process.env.DBG) for (const bb of FAM) { const q = await call('FAKE_admin', { action: 'qStock', book: bb }); console.log('DBG', NAME[bb], JSON.stringify(q.data && { spec: q.data.specAgg, fut: q.data.futOut }), o && JSON.stringify({ d: o.date, st: o.status, so: o.stockOwner, ou: o.orgUnit })); }
  return { pid, o };
}
// 分支收尾：在库／占用／应收回到手算值，再调反查器
async function settleCheck(b, k, tag, want) {
  const bd = await env.board(b);
  ok(bd.left === want.left, NAME[b] + '·' + tag + '：在库 ' + bd.left + ' ＝ 手算 ' + want.left);
  ok(bd.fut === want.fut, NAME[b] + '·' + tag + '：占用 ' + bd.fut + ' ＝ ' + want.fut);
  if (b) ok(arSum(b, k) === want.arFen, NAME[b] + '·' + tag + '：应收净额 ' + arSum(b, k) + ' 分 ＝ 手算 ' + want.arFen + ' 分');
  else ok(arOf(b, k).length === 0, NAME[b] + '·' + tag + '：自营无应收分录（实 ' + arOf(b, k).length + ' 条）');
}
async function probeIt(b, k, tag, sig) {
  // 2026-11-15 问1081-45-04：按问1025／问1026（b8ac85948，审核裁 11-13，twobooks.js）重钉——贸易分公司同岗在本部账读本部算「本家」，
  //   只放三个口（d7300 probe 的 twoBooks）：贸易分公司领导（含自营领导账号）qStock(book)、qOrders(stockOwner＝本部)，自营业务经理 qStock(book)，共五条「谁|接口」；
  //   零命中断言照旧，放行口之外一律算泄露；集采账、自营账上这些口都不放行（allowed 必须为空）；本部账放行集合只许落在这五条之内，活单在库的分支须恰好等于这五条。
  const pr = await probe(env, b, Object.assign({ names: [CN(b, k)] }, sig), { twoBooks: true }); const lk = pr.leaks.filter(x => !/库管/.test(x.who));
  const AUTH = ['另家业务经理（自营）|qStock', '另家领导（自营）|qOrders', '另家领导（自营）|qStock', '贸易分公司领导|qOrders', '贸易分公司领导|qStock'];
  const got = pr.allowed.map(x => x.who + '|' + x.how).filter((v, i, a) => a.indexOf(v) === i).sort();
  ok(got.every(v => b === HQ && AUTH.indexOf(v) >= 0), NAME[b] + '·' + tag + '：放行口只落在问1025 五条授权内（实 ' + JSON.stringify(got) + '）');
  if (b === HQ && tag === '改数后') ok(got.join(',') === AUTH.slice().sort().join(','), NAME[b] + '·' + tag + '：放行口恰好等于五条授权（问1025／问1026）');
  ok(lk.length === 0, NAME[b] + '·' + tag + '：反查器（非库管视角）零命中' + (lk.length ? '　' + JSON.stringify(lk.slice(0, 3)) : ''));
}
(async () => {
  console.log('\n【d7304】问1004-38 戊2 分支：驳回／撤回／作废／改数' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
  D.seedAll(X => { X.cust_books = X.cust_books.concat([].concat.apply([], [JC, HQ].map((b, i) => ['驳', '撤', '废', '早', '改'].map((k, j) => ({ _id: 'cb7304' + i + j, ownerUnit: b, customerKey: D.CK(CN(b, k)), customerName: CN(b, k), limitFen: 1e9, mgrOpenid: SALES[b] }))))); });
  // 2026-11-13 问1004-74：客户计划现按所属账本取货源、先款后货——集采、本部客户要有预付才能提，这里给「探」「撤」两个客户各打一笔款（原来客户计划恒走自营账，不查预付）
  for (const b of [JC, HQ]) for (const nm of [CN(b, '探'), CN(b, '撤'), D.CUSTN(b)]) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: nm, amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ7304' + TAG[b] + nm });
  // 前置探针：集采客户提计划（客户计划没有货源字段），库存按哪本账校验？集采在库 11 吨、自营 7 吨，提 8.000 吨：按集采账应受理，按自营账会被拒
  { const r = await subBy(GUEST[JC], JC, '探', 8.000); const pid = r && r.data && r.data.id;
    ok(r && r.ok === true, '集采客户提 8.000 吨计划：按集采账（11 吨）应受理（现状：' + (r.ok ? '受理' : '被拒「' + msg(r) + '」，疑按自营账 7 吨校验') + '）');
    if (pid) await call(GUEST[JC], { action: 'cancelMyPlan', planId: pid, reason: '探针收尾' }); }
  for (const b of [JC, HQ, ''] ) {
    const base = D.calc(b, []).left, w1 = W(b, 5.10), w2 = W(b, 5.12), w3 = W(b, 5.14), w4 = W(b, 5.18), w5 = W(b, 4.98), w6 = W(b, 4.90), NEW = W(b, 4.50), w7 = W(b, 5.16), N = x => String(x);
    console.log('\n━━ ' + NAME[b] + '（期初在库 ' + base + ' 吨）━━');
    // 一、驳回
    console.log('\n一、驳回');
    { const r = await subBy(SALES[b], b, '驳', w1, extraOf(b)); const pid = r && r.data && r.data.id; ok(r && r.ok === true, '业务经理提 ' + w1 + ' 吨计划　' + msg(r));
      const bdP = await env.board(b); note(NAME[b] + ' 待批时在库 ' + bdP.left + '、占用 ' + bdP.fut + '（领导批准前）');
      const r0 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: false }); ok(!r0.ok, '驳回不写原因：被拒「' + msg(r0) + '」');
      const rx = await call(BOSS[other(b)], { action: 'reviewPlan', id: pid, pass: false, note: '越权驳回' }); ok(!rx.ok && planOf(pid).status === 'pending', '另一家领导驳回：被拒且计划仍待批「' + msg(rx) + '」');
      const r1 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: false, note: '数量要改' }); ok(r1 && r1.ok === true, '本单位领导驳回（写原因）　' + msg(r1));
      ok(planOf(pid).status === 'rejected', '计划状态＝rejected（实 ' + planOf(pid).status + '）'); ok(!outOf(pid), '驳回后没有生成出库单');
      await settleCheck(b, '驳', '驳回后', { left: base, fut: 0, arFen: 0 });
      await probeIt(b, '驳', '驳回后', { codes: [planOf(pid).code, planOf(pid).schemeCode].filter(Boolean), nums: [N(w1)] }); }
    // 二、撤回（客户本人）
    console.log('\n二、撤回');
    { const r = await subBy(GUEST[b], b, '撤', w2); const pid = r && r.data && r.data.id; ok(r && r.ok === true && planOf(pid).status === 'customer_submitted', '客户提 ' + w2 + ' 吨计划，状态 customer_submitted　' + msg(r));
      const bdP = await env.board(b); ok(bdP.fut === 0 && bdP.left === base, '客户提交未确认：不占库存（在库 ' + bdP.left + '、占用 ' + bdP.fut + '）');
      const rx = await call(GUEST[other(b)], { action: 'cancelMyPlan', planId: pid, reason: '越权撤回' }); ok(!rx.ok && planOf(pid).status === 'customer_submitted', '另一家客户撤回：被拒且状态不变「' + msg(rx) + '」');
      const r1 = await call(GUEST[b], { action: 'cancelMyPlan', planId: pid, reason: '不要了' }); ok(r1 && r1.ok === true, '客户本人撤回　' + msg(r1));
      ok(planOf(pid).status === 'canceled', '计划状态＝canceled（实 ' + planOf(pid).status + '）'); ok(!outOf(pid), '撤回后没有出库单');
      const r2 = await call(GUEST[b], { action: 'cancelMyPlan', planId: pid, reason: '再撤一次' }); ok(!r2.ok, '已撤回的再撤：被拒「' + msg(r2) + '」');
      await settleCheck(b, '撤', '撤回后', { left: base, fut: 0, arFen: 0 });
      await probeIt(b, '撤', '撤回后', { codes: [planOf(pid).code, planOf(pid).schemeCode].filter(Boolean), nums: [N(w2)] });
      // 业务经理已确认之后，客户不能再撤
      const r3x = await subBy(GUEST[b], b, '撤', w7); const p3 = r3x && r3x.data && r3x.data.id; ok(!!p3, '客户再提 ' + w7 + ' 吨计划（待业务经理确认）　' + msg(r3x));
      const rc = p3 ? await call(SALES[b], Object.assign({ action: 'confirmPlan', planId: p3, customerName: CN(b, '撤'), projectName: 'FAKE_项目' + TAG[b] + '撤', address: '山西省运城市', trucks: trucksOf(b, '撤', w7) }, extraOf(b))) : { ok: false, msg: '无计划' };
      note(NAME[b] + ' 业务经理确认客户计划：' + (rc.ok ? '成功，状态 ' + planOf(p3).status : '失败「' + msg(rc) + '」'));
      if (rc.ok) { const r4 = await call(GUEST[b], { action: 'cancelMyPlan', planId: p3, reason: '确认后撤' }); ok(!r4.ok && planOf(p3).status !== 'canceled', '业务经理确认后客户再撤：被拒「' + msg(r4) + '」'); const rr = await call(BOSS[b], { action: 'reviewPlan', id: p3, pass: false, note: '收尾驳回' }); ok(rr.ok === true, '收尾：领导驳回这张确认过的计划，占用释放　' + msg(rr)); }
      await settleCheck(b, '撤', '撤回分支全部收尾后', { left: base, fut: 0, arFen: 0 }); }
    // 三、作废（两个时点：批准后未出库／已出库）
    console.log('\n三、作废');
    { const a = await approved(b, '早', w3, 0);
      if (a.o) { const bdP = await env.board(b); ok(r3(bdP.left - bdP.fut) === r3(base - w3), '批准未出库：可用（在库−占用）＝ ' + r3(base - w3) + '（实 在库 ' + bdP.left + '、占用 ' + bdP.fut + '）'); note(NAME[b] + ' 批准未出库的呈现：' + (bdP.fut > 0 ? '进「占用」栏、在库不变' : '直接核减在库、占用为 0') + '（三本账口径是否一致，见回执）');
        const ra = await call(SALES[b], { action: 'applyRequest', type: 'void', orderId: String(a.o._id), reason: '客户取消提货' }); ok(ra && ra.ok === true, '业务经理申请作废（未出库的单）　' + msg(ra));
        const q = reqOf(a.o._id); const rx = q ? await call(BOSS[other(b)], { action: 'reviewRequest', id: String(q._id), pass: true }) : { ok: true, msg: '无申请' }; ok(!rx.ok, '另一家领导批准这条作废：被拒「' + msg(rx) + '」');
        const rv = q ? await call(BOSS[b], { action: 'reviewRequest', id: String(q._id), pass: true }) : null; ok(rv && rv.ok === true, '本单位领导批准作废　' + msg(rv));
        ok(a.o.voided === true, '出库单 voided＝true（实 ' + a.o.voided + '）');
        await settleCheck(b, '早', '作废（未出库）后', { left: base, fut: 0, arFen: 0 });
        await probeIt(b, '早', '作废（未出库）后', { codes: [a.o.code], nums: [N(w3)], docId: a.o._id }); }
      const c = await approved(b, '废', w4, w5);
      if (c.o) { const rf0 = D.calc(b, [w5]); const bd0 = await env.board(b); ok(bd0.left === rf0.left, '已出库：在库 ' + bd0.left + ' ＝ 手算 ' + rf0.left);
        if (b) ok(arSum(b, '废') === Math.round(w5 * PRICE[b] * 100), '已出库：应收 ' + arSum(b, '废') + ' 分 ＝ ' + w5 + '×' + PRICE[b]);
        const ra = await call(SALES[b], { action: 'applyRequest', type: 'void', orderId: String(c.o._id), reason: '整单退货' }); note(NAME[b] + ' 已出库单申请作废：' + (ra.ok ? '受理' : '被拒「' + msg(ra) + '」'));
        const q = reqOf(c.o._id); const rv = ra.ok && q ? await call(BOSS[b], { action: 'reviewRequest', id: String(q._id), pass: true }) : null;
        ok(rv && rv.ok === true, '本单位领导批准作废已出库单　' + msg(rv || ra));
        ok(c.o.voided === true, '已出库单 voided＝true（实 ' + c.o.voided + '）');
        await settleCheck(b, '废', '作废（已出库）后', { left: base, fut: 0, arFen: 0 });
        await probeIt(b, '废', '作废（已出库）后', { codes: [c.o.code], nums: [N(w5)], docId: c.o._id }); } }
    // 四、改数（已出库后改闻喜库数）
    console.log('\n四、改数');
    { const e = await approved(b, '改', w4, w6);
      if (e.o) {
        const bd0 = await env.board(b); ok(bd0.left === D.calc(b, [w6]).left, '改前：在库 ' + bd0.left + ' ＝ 手算 ' + D.calc(b, [w6]).left);
        const ra = await call(SALES[b], { action: 'applyRequest', type: 'edit', orderId: String(e.o._id), reason: '实发数核对', changes: { items: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', weight: NEW, pieces: Math.round(NEW / 0.02), salePrice: PRICE[b] }] } });
        ok(ra && ra.ok === true, '业务经理申请改数 ' + w6 + '→' + NEW + '　' + msg(ra));
        const q = reqOf(e.o._id); const rx = q ? await call(BOSS[other(b)], { action: 'reviewRequest', id: String(q._id), pass: true }) : { ok: true }; ok(!rx.ok, '另一家领导批准这条改数：被拒「' + msg(rx) + '」');
        const rv = q ? await call(BOSS[b], { action: 'reviewRequest', id: String(q._id), pass: true }) : null; ok(rv && rv.ok === true, '本单位领导批准改数　' + msg(rv));
        const w = r3((e.o.items || []).reduce((n, x) => n + Number(x.weight || 0), 0)); ok(w === NEW, '单据吨数改为 ' + NEW + '（实 ' + w + '）');
        await settleCheck(b, '改', '改数后', { left: D.calc(b, [NEW]).left, fut: 0, arFen: Math.round(NEW * PRICE[b] * 100) });
        await probeIt(b, '改', '改数后', { codes: [e.o.code], nums: [N(w6), N(NEW)], docId: e.o._id }); } }
  }
  K.finish('d7304' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
