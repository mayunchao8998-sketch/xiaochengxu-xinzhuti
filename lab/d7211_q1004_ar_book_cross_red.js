// -*- coding: utf-8 -*-
// d7211 · 问1004 乙8 应收账本／客户额度 跨账反查（只核不修，断言按正确口径写，现红＝坐实缺陷）
//   面：arbook（qArList／qArStatement／qArAging／qArTerms／qArOpenItems／qArReconcile 读；addArPay／addArFollow／adjustAr／setArTerm／confirmArStatement 写）
//       custbook（qCustBooks／qCustBook／qCustBookOf 读；setCustLimit／setCustMgr／addCustPay 写）
//   口径：集采、本部各一本应收账、各一本客户额度；自营无应收；贸易分公司、空单位老领导、自营各岗不得进；两家同名客户必须互相独立；
//         bookCan（运维、公司领导、bookAll）可看两家；本单位领导看本单位；业务经理只看本单位且只看自己的客户；库管、物采不得进。
//   造数：同名客户「同名客户甲」在集采、本部各一笔应收（ARJ/ARH 金额不同）、各一份额度、各一笔打款；业务经理各认领。
//   判法：读口＝禁区主体不得 ok:true；允许主体回包不得带别账标记；写口＝禁区主体整套集合前后不变；允许主体只落本账、别账同名客户不动；正向对照防假绿。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7211_q1004_ar_book_cross_red.js
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const C = require('./d7124_q1004_w3_common.js');
const { L, S, SUBJ, reset: reset0, ok, finish, call } = C;
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const api = L.load('cloudfunctions/api/index.js', {});
const J = C.J, H = C.H, NM = '同名客户甲', KEY = CK(NM);
const MK = { [J]: ['1111100', 'ARJOUT1', '5550000', '3330000', 'VJ001', 'PAYJ'], [H]: ['2222200', 'AROUTH1', '6660000', '4440000', 'VH001', 'PAYH'] };
const COLS = ['ar_entries', 'ar_follow', 'ar_terms', 'cust_books', 'cust_pays', 'cust_pay_keys'];
function reset() {
  reset0(); S.__env = 'cloud-test';
  S.ar_entries = []; S.ar_follow = []; S.ar_terms = []; S.cust_books = []; S.cust_pays = []; S.cust_pay_keys = [];
  [[J, 'o-sj', 1111100, 'ARJOUT1', 'PAYJ', 3330000, 5550000, 'VJ001', '2026-11-20'], [H, 'o-sh', 2222200, 'AROUTH1', 'PAYH', 4440000, 6660000, 'VH001', '2026-10-30']].forEach(([u, sOpen, amt, oc, rid, pay, lim, vno, due]) => {
    S.ar_entries.push({ _id: 'ars_' + oc, ownerUnit: u, customerKey: KEY, customerName: NM, kind: 'ship', amountFen: amt, shipDate: '2026-10-20', dueDate: due, outCode: oc, outKey: oc, at: new Date(2026, 9, 20) });
    S.cust_books.push({ _id: 'cb_' + u, ownerUnit: u, customerKey: KEY, customerName: NM, limitFen: lim, mgrOpenid: sOpen, history: [] });
    S.cust_pays.push({ _id: 'cp_' + u, ownerUnit: u, customerKey: KEY, customerName: NM, amountFen: pay, payDate: '2026-11-01', reqId: rid, voucherNo: vno, at: new Date(2026, 10, 1) });
    S.orders.push({ _id: 'oar' + u, code: oc + 'X', mode: 'out', voided: false, orgUnit: u, stockOwner: u, party: NM, customerName: NM, customer: NM, salesOpenid: sOpen, _openid: sOpen, date: '2026-10-20', createTime: new Date(2026, 9, 20), items: [] });
  });
}
const snap = () => JSON.stringify(COLS.map(c => S[c] || []));
const run = async (w, ev) => { const lg = console.log, le = console.error; console.log = () => {}; console.error = () => {}; try { reset(); return await call(api, w, ev); } finally { console.log = lg; console.error = le; } };
const runW = async (w, ev) => { const lg = console.log, le = console.error; console.log = () => {}; console.error = () => {}; try { reset(); const b = snap(); const r = await call(api, w, ev); return { r, b, a: snap() }; } finally { console.log = lg; console.error = le; } };
const foreign = u => MK[u === J ? H : J];
const hasF = (r, u) => { const s = JSON.stringify(r === undefined ? null : r); return foreign(u).filter(k => s.indexOf(k) >= 0); };
const subs = Object.keys(SUBJ).filter(w => !SUBJ[w].wx);
const fam = w => SUBJ[w].fam;
// 谁有权碰哪一家（应收与客户额度同口径）：bookCan 两家；本单位领导、业务经理本单位；其余不得
const role = w => ({ 'o-sj': 's', 'o-sh': 's', 'o-bj': 'b', 'o-bh': 'b' }[w] || (SUBJ[w] && SUBJ[w].all ? 'a' : 'x'));
// 问1081-27（问1025 口径）：贸易分公司领导（无 bookAll，o-bb）另可读写本部那本应收（同岗权限）；集采一律不给；客户额度（qCust*／setCust*／addCustPay）只给两类领导与运维，不随应收放开
const AR_ACT = /^(qAr|addArPay|addArFollow|adjustAr|confirmArStatement|setArTerm)/;
const may = (w, u, a) => role(w) === 'a' || ((role(w) === 's' || role(w) === 'b') && fam(w) === u) || (w === 'o-bb' && u === H && AR_ACT.test(a || ''));
const REFUSE_AR = '没有权限看这家单位的应收', REFUSE_CUST = '没有权限看客户额度';
(async () => {
  console.log('\n【d7211】问1004 乙8 应收账本／客户额度跨账');
  const nm = w => (SUBJ[w] ? SUBJ[w].n : '未登录');
  const who = subs.concat(['o-nobody']);
  const SUBJ2 = Object.assign({}, SUBJ);
  // ① 读口
  const reads = [
    ['qArList', u => ({ ownerUnit: u })], ['qArStatement', u => ({ ownerUnit: u, customerKey: NM, month: '2026-10' })], ['qArAging', u => ({ ownerUnit: u })],
    ['qArTerms', u => ({ ownerUnit: u })], ['qArOpenItems', u => ({ ownerUnit: u, customerKey: NM })], ['qArReconcile', u => ({ ownerUnit: u })],
    ['qCustBooks', u => ({ ownerUnit: u })], ['qCustBook', u => ({ ownerUnit: u, customerKey: NM })], ['qCustBookOf', u => ({ ownerUnit: u, customerName: NM })],
  ];
  for (const [a, mk] of reads) for (const u of [J, H]) for (const w of who) {
    const r = await run(w, Object.assign({ action: a }, mk(u)));
    const label = nm(w) + ' ' + a + ' 点名' + (u === J ? '集采' : '本部');
    if (may(w, u, a)) {
      if (r && r.ok === true) ok(hasF(r, u).length === 0, label + '：本账可看，回包不得带别账标记（实带 ' + (hasF(r, u).join(',') || '无') + '）');
      else ok(true, label + '：本账（拒或无数亦可，正向见下）' + ((r && (r.msg || r.thrown)) || ''));
    } else if (/^qCust/.test(a) && (role(w) === 's' || role(w) === 'b') && r && r.ok === true) {
      // 客户额度对本单位人员锁死本单位：点名别家时回的是自己那本，不算放行别账；判回包是本单位且不带点名那家的标记
      ok(String(r.data && r.data.ownerUnit) === fam(w) && JSON.stringify(r).indexOf(MK[u][0]) < 0 && JSON.stringify(r).indexOf(MK[u][2]) < 0, label + '：回的是本单位那本，不得带点名那家的数（实回 ownerUnit=' + (r.data && r.data.ownerUnit) + '）');
    } else ok(!(r && r.ok === true), label + '：不得放行（实回 ' + (r && r.ok === true ? 'ok:true 且带 ' + (JSON.stringify(r).match(/1111100|2222200|ARJOUT1|AROUTH1|5550000|6660000|3330000|4440000/g) || []).join(',') : ((r && (r.msg || r.thrown)) || '拒')) + '）');
  }
  // 正向对照：本账数据真看得到
  for (const [w, u] of [['o-bj', J], ['o-bh', H], ['o-a', J], ['o-a', H], ['o-gl', J], ['o-gl', H], ['o-yx', J], ['o-yx', H], ['o-sj', J], ['o-sh', H]]) {
    const m = MK[u]; let r = await run(w, { action: 'qArList', ownerUnit: u }); let s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf(m[0]) >= 0, '正向：' + nm(w) + ' qArList 看得到' + (u === J ? '集采' : '本部') + '同名客户应收（' + ((r && r.msg) || 'ok') + '）');
    r = await run(w, { action: 'qCustBooks', ownerUnit: u }); s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf(m[2]) >= 0, '正向：' + nm(w) + ' qCustBooks 看得到' + (u === J ? '集采' : '本部') + '额度（' + ((r && r.msg) || 'ok') + '）');
  }
  // 业务经理跨读：授了别家读库存权限也不得带到应收／额度
  for (const [w, u, o] of [['o-sj', J, H], ['o-sh', H, J]]) {
    reset(); const me = S.users.find(x => x._openid === w); me.unitStockReadUnits = [o];
    const lg = console.log; console.log = () => {};
    let r1, r2; try { as_(w); r1 = await api.main({ action: 'qArList', ownerUnit: o }); r2 = await api.main({ action: 'qCustBooks', ownerUnit: o }); } finally { console.log = lg; }
    ok(!(r1 && r1.ok === true), nm(w) + ' 授了别家读库存权限，qArList 点名别家仍不得放行（问502 隔离优先）');
    ok(!(r2 && r2.ok === true && (String(r2.data.ownerUnit) !== u || JSON.stringify(r2).indexOf(MK[o][0]) >= 0)), nm(w) + ' 授了别家读库存权限，qCustBooks 点名别家仍只回本单位那本');
  }
  // 自营无应收：任何岗位点名自营单位／空单位／别名都不得放行
  for (const u of ['贸易分公司', '', '公司领导', 'self']) for (const w of ['o-a', 'o-gl', 'o-bb', 'o-sb']) for (const a of ['qArList', 'qCustBooks']) {
    const r = await run(w, { action: a, ownerUnit: u, book: u });
    // 问1231-02：qCustBooks 点名 self 现为自营预付台账，只给运维、公司领导，且不带任何应收标记；其余组合（qArList 全部、别名、业务经理）一律照旧拒
    const selfPrepay = a === 'qCustBooks' && u === 'self' && (w === 'o-a' || w === 'o-gl');
    if (selfPrepay) ok(r && r.ok === true && !/1111100|2222200|ARJOUT1|AROUTH1|5550000|6660000|3330000|4440000/.test(JSON.stringify(r)), nm(w) + ' ' + a + ' 点名「self」只回自营预付台账、不带任何应收（问1231-02）');
    else ok(!(r && r.ok === true), nm(w) + ' ' + a + ' 点名「' + (u || '空') + '」不得放行（自营无应收）');
  }
  // 参数别名：领导带别家 unit／book／stockOwner 不得越
  for (const [w, own, oth] of [['o-bj', J, H], ['o-bh', H, J]]) for (const k of ['book', 'unit', 'stockOwner', 'owner', 'orgUnit']) {
    for (const a of ['qArList', 'qCustBooks']) {
      const ev = { action: a, ownerUnit: own }; ev[k] = oth;
      const r = await run(w, ev);
      ok(!(r && r.ok === true && hasF(r, own).length), nm(w) + ' ' + a + ' 本账＋' + k + '＝别家 不得回别账数（实带 ' + (hasF(r, own).join(',') || '无') + '）');
    }
  }
  // ② 写口
  const writes = [
    ['addArPay', u => ({ ownerUnit: u, customerKey: NM, amountFen: 777700, reqId: 'RQAP000000000000001', payDate: '2026-11-10' })],
    ['addArFollow', u => ({ ownerUnit: u, customerKey: NM, note: 'FOLLOWMARK', reqId: 'RQAF000000000000001' })],
    ['adjustAr', u => ({ ownerUnit: u, customerKey: NM, amountFen: 5000, reason: '核对调整', reqId: 'RQAJ000000000000001' })],
    ['confirmArStatement', u => ({ ownerUnit: u, customerKey: NM, month: '2026-10', contact: '张三', reqId: 'RQCF000000000000001' })],
    ['setArTerm', u => ({ ownerUnit: u, customerKey: NM, reason: '改条件测试', creditTerms: { mode: 'days', days: 45 }, termDays: 45 })],
    ['setCustLimit', u => ({ ownerUnit: u, customerName: NM, limitFen: 9990000 })],
    ['setCustMgr', u => ({ ownerUnit: u, customerName: NM, mgrUid: 'u-bb' })],
    ['addCustPay', u => ({ ownerUnit: u, customerName: NM, amountFen: 888800, reqId: 'RQCP000000000000001', voucherNo: 'VNEW1', payDate: '2026-11-10' })],
  ];
  const changed = (b, a, c) => JSON.parse(b)[COLS.indexOf(c)] && JSON.stringify(JSON.parse(b)[COLS.indexOf(c)]) !== JSON.stringify(JSON.parse(a)[COLS.indexOf(c)]);
  for (const [a, mk] of writes) for (const u of [J, H]) for (const w of who) {
    const x = await runW(w, Object.assign({ action: a }, mk(u)));
    const label = nm(w) + ' ' + a + ' 点名' + (u === J ? '集采' : '本部');
    if (!may(w, u, a)) { ok(x.b === x.a && !(x.r && x.r.ok === true), label + '：禁区，不得放行、不得落任何集合（实回 ' + ((x.r && (x.r.ok === true ? 'ok:true' : x.r.msg)) || (x.r && x.r.thrown) || '拒') + '；集合' + (x.b === x.a ? '未变' : '已变') + '）'); continue; }
    // 允许主体：只落本账；别账同名客户任何集合不得变
    const other = u === J ? H : J;
    const A = JSON.parse(x.a), B = JSON.parse(x.b);
    const touchOther = COLS.some((c, i) => JSON.stringify((A[i] || []).filter(r => r.ownerUnit === other)) !== JSON.stringify((B[i] || []).filter(r => r.ownerUnit === other)));
    ok(!touchOther, label + '：别账同名客户集合不得变（互相独立）');
  }
  // 写口正向对照：本账确实写得进（防假绿）
  { const x = await runW('o-bj', { action: 'addArPay', ownerUnit: J, customerKey: NM, amountFen: 777700, reqId: 'RQAP000000000000001', payDate: '2026-11-10' }); ok(x.r && x.r.ok === true && (JSON.parse(x.a)[0] || []).some(e => e.ownerUnit === J && e.kind === 'pay' && e.amountFen === -777700), '正向：集采领导 addArPay 记集采同名客户回款写得进（' + ((x.r && x.r.msg) || 'ok') + '）'); const oth = (JSON.parse(x.a)[0] || []).filter(e => e.ownerUnit === H); ok(oth.length === 1 && oth[0].amountFen === 2222200, '同名客户：集采记回款后本部同名客户应收仍只有原一笔'); }
  { const x = await runW('o-bh', { action: 'adjustAr', ownerUnit: H, customerKey: NM, amountFen: 5000, reason: '核对调整', reqId: 'RQAJ000000000000001' }); ok(x.r && x.r.ok === true && (JSON.parse(x.a)[0] || []).some(e => e.ownerUnit === H && e.kind === 'adjust'), '正向：本部领导 adjustAr 写得进'); }
  { const x = await runW('o-a', { action: 'addCustPay', ownerUnit: H, customerName: NM, amountFen: 888800, reqId: 'RQCP000000000000001', voucherNo: 'VNEW1', payDate: '2026-11-10' }); ok(x.r && x.r.ok === true && (JSON.parse(x.a)[4] || []).some(e => e.ownerUnit === H && e.amountFen === 888800), '正向：运维 addCustPay 记本部打款写得进（' + ((x.r && x.r.msg) || 'ok') + '）'); ok((JSON.parse(x.a)[4] || []).filter(e => e.ownerUnit === J).length === 1, '同名客户：本部记打款后集采打款仍只有原一笔'); }
  { const x = await runW('o-bj', { action: 'addCustPay', customerName: NM, amountFen: 888800, reqId: 'RQCP000000000000001', voucherNo: 'VNEW1', payDate: '2026-11-10' }); ok(x.r && x.r.ok === true && (JSON.parse(x.a)[4] || []).some(e => e.ownerUnit === J && e.amountFen === 888800), '正向：集采领导不点名单位 addCustPay 只落本单位（集采）'); }
  { const x = await runW('o-sj', { action: 'addArFollow', ownerUnit: J, customerKey: NM, note: 'FOLLOWMARK', reqId: 'RQAF000000000000001' }); ok(x.r && x.r.ok === true && (JSON.parse(x.a)[1] || []).length === 1, '正向：集采业务经理给自己名下客户记跟进写得进'); }
  // 业务经理：同一本账内也不得动别人的客户（另一客户、非本人名下）
  { reset(); S.orders.push({ _id: 'oarX', code: 'XX1', mode: 'out', voided: false, orgUnit: J, stockOwner: J, party: '别人客户乙', customerName: '别人客户乙', salesOpenid: 'o-zz', _openid: 'o-zz', date: '2026-10-20', createTime: new Date(2026, 9, 20), items: [] });
    const b = snap(); const lg = console.log; console.log = () => {}; let r; try { C.as ? 0 : 0; r = await call(api, 'o-sj', { action: 'addArPay', ownerUnit: J, customerKey: '别人客户乙', amountFen: 100, reqId: 'RQXX000000000000001', payDate: '2026-11-10' }); } finally { console.log = lg; }
    ok(!(r && r.ok === true) && snap() === b, '集采业务经理 addArPay 不是自己的客户（同账内）不得放行'); }
  // ③ 审批页账本三格／付款条件（cbViewFor／arPayFor）：靠 planUnits 能批别家计划的贸易领导不得见余额、逾期、利息、额度
  const planOut = async (w, planId, tweak) => { const lg = console.log, le = console.error; console.log = () => {}; console.error = () => {}; try { reset(); const pl = S.plans.find(x => x._id === planId); pl.customerName = NM; pl.payMode = 'credit'; pl.payTerm = 'credit'; if (tweak) tweak(); const r = await call(api, w, { action: 'qPlanDoc', id: planId }); return r; } finally { console.log = lg; console.error = le; } };
  for (const [pid, u] of [['pZZJ', J], ['pZZH', H]]) {
    const rb = await planOut('o-bj' === 'x' ? 'o-bj' : (u === J ? 'o-bj' : 'o-bh'), pid);
    const sb = JSON.stringify(rb);
    ok(rb && rb.ok === true && /balanceWan|overdueWan/.test(sb) && sb.indexOf('arPay') >= 0, '正向：本单位领导 qPlanDoc 审批页带付款条件余额逾期（' + ((rb && rb.msg) || 'ok') + '）');
    const rc = await planOut('o-bb', pid, () => { S.users.find(x => x._openid === 'o-bb').planUnits = [J, H]; });
    const sc2 = JSON.stringify(rc);
    ok(!(rc && rc.ok === true && /"balanceWan"|"overdueWan"|"interestYuan"|"interestWen"|"limitFen"|"usedFen"|"availFen"/.test(sc2)) && sc2.indexOf(MK[u][0]) < 0 && sc2.indexOf(MK[u][2]) < 0, '贸易领导（planUnits 含别家）qPlanDoc 看' + (u === J ? '集采' : '本部') + '计划，审批页不得带该账余额／逾期／利息／额度（回 ' + ((rc && (rc.ok === true ? 'ok' : rc.msg)) || '拒') + '）');
  }
  // 问1081-27 精确断言：贸易领导（无 bookAll）点名集采——读、写一律回固定拒绝句；点名本部——应收读写放行、客户额度仍拒
  const exact = async (a, u, extra) => run('o-bb', Object.assign({ action: a, ownerUnit: u, customerKey: NM, customerName: NM, month: '2026-10' }, extra || {}));
  for (const a of ['qArList', 'qArStatement', 'qArAging', 'qArTerms', 'qArOpenItems', 'qArReconcile', 'addArPay', 'addArFollow', 'adjustAr', 'confirmArStatement', 'setArTerm']) {
    const r = await exact(a, J, { amountFen: 1, reqId: 'RQEX000000000000001', payDate: '2026-11-10', reason: '核对调整', note: 'x', contact: 'z', creditTerms: { mode: 'days', days: 45 }, termDays: 45 });
    ok(r && r.ok === false && r.msg === REFUSE_AR, '贸易领导(无bookAll) ' + a + ' 点名集采：回固定拒绝句「' + REFUSE_AR + '」（实回 ' + JSON.stringify(r && r.msg) + '）');
  }
  for (const a of ['qCustBooks', 'qCustBook', 'qCustBookOf']) for (const u of [J, H]) {
    const r = await exact(a, u);
    ok(r && r.ok === false && r.msg === REFUSE_CUST, '贸易领导(无bookAll) ' + a + ' 点名' + (u === J ? '集采' : '本部') + '：客户额度回固定拒绝句「' + REFUSE_CUST + '」（实回 ' + JSON.stringify(r && r.msg) + '）');
  }
  // 反证：补丁 twobooks.hqOk——去掉放行则本部读红；放进集采则集采读红（证明上面的断言真在管事）
  { const TBm = require('../cloudfunctions/api/twobooks.js'), orig = TBm.hqOk;
    const probe = async u => { const r = await run('o-bb', { action: 'qArList', ownerUnit: u }); return !!(r && r.ok === true); };
    try {
      ok((await probe(H)) === true && (await probe(J)) === false, '反证基线：贸易领导本部读得到、集采读不到');
      TBm.hqOk = () => false;
      ok((await probe(H)) === false, '反证 M1 去掉本部放行 → 贸易领导读本部应收变拒（会让上面本部放行的断言变红）');
      TBm.hqOk = () => true;
      ok((await probe(J)) === true, '反证 M2 放集采进来 → 贸易领导读集采应收变放行（会让集采固定拒绝句的断言变红）');
    } finally { TBm.hqOk = orig; } }
  finish('d7211');
})().catch(e => { console.error(e); process.exit(2); });
function as_(w) { C.as(w); }
