'use strict';
// -*- coding: utf-8 -*-
// d5760 · 问501／问526（11-03）集采计划的付款方式、客户付款条件档案、出库记应收、应收核对（整条接口链）
//   ① 提交：集采必选先款后货／赊销，缺了拒；非集采传了也不存；赊销首单条件不全或越界拒
//   ② 批准：快照锁住付款方式、价、条件；首单条件落客户档案（留痕）；第二单起自动用档案、前端传的不认
//   ③ 档案：业务经理改不了；领导、运维改要写原因、客户须本单位有往来；改了只影响以后的新计划，已批的不动
//   ④ 批后改付款方式／条件 → 拒（只能驳回重提）；没有付款方式的集采计划批不了
//   ⑤ 出库记账（走库管确认出库单这条真钩子）：先款后货只扣客户资金、不形成应收；赊销先扣资金、差额才是应收
//      重复调一条不多；改数只追一条差额调整；历史计划（没有付款方式）不记应收、列进核对
//   ⑥ 应收核对：正常 0 张；撤掉钩子或塞一条不符的流水 → 非 0；现款单有应收也算不符
//   ⑦ 审批页带付款方式、条件、客户当前应收逾期；计划详情不整份下发快照
//   ⑧ 业务经理名下没客户不给记回款；经理授予的跨单位读库存权限不带到应收
//   反证：D5760_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5760_q501_payterm_flow.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');

const MUTS = [
  ['A0 集采不选付款方式也放行', 'arbook', [["if (C.PAY_TERMS.indexOf(pt) < 0) return OU.unitArLegacy(unit) && !pt ? { set: null } : { err: '请选结算：预付或赊销', missing: true };", 'if (C.PAY_TERMS.indexOf(pt) < 0) return { set: null };']]],
  ['A1 不带付款方式的单位传了也存', 'arbook', [['if (!OU.unitPayTerm(unit)) return { set: null };', "if (!OU.unitPayTerm(unit)) return { set: e && e.payTerm ? { payTerm: s_(e.payTerm), creditTerms: e.creditTerms || null } : null };"]]],
  ['A2 首单条件不校验', 'arbook', [['    if (!c.ok) return { err: c.msg };\n    return { set: { payTerm: \'credit\'', "    return { set: { payTerm: 'credit'"], ["creditTerms: c.terms, termsSource: 'first' } };", "creditTerms: src, termsSource: 'first' } };"]]],
  ['A3 档案有了还认前端传的', 'arbook', [["if (ar && ar.creditTerms) return { set: { payTerm: 'credit', creditTerms: ar.creditTerms, termsSource: 'archive' } };", '']]],
  ['A4 批准不落档案', 'api', [['if (arSn.snap) await AR.commitArchive(plan, arSn.snap, me);   // 问501：首单赊销条件落客户档案', '']]],
  ['A5 批准不锁快照', 'api', [['const arSnapSet = arSn.snap ? { arSnap: arSn.snap } : {};', 'const arSnapSet = {};']]],
  ['A6 改档案不要原因', 'arbook', [["if (reason.length < 2) return FAIL('改付款条件要写原因');", '']]],
  ['A7 业务经理也能改档案', 'arbook', [["if (!leaderLike(me)) return FAIL('只有领导和运维能改账期');", '']]],
  ['A8 改档案不查客户', 'arbook', [["if (!(await customerExists(sc.unit, ck, raw))) return FAIL('这个客户在本单位没有往来');\n    const id = termId", '    const id = termId']]],
  ['A9 批后能改付款方式', 'api', [["return fail('付款方式和付款条件批准后不能改，要改请驳回重提');", ';']]],
  ['A10 现金出库记成应收', 'arbook', [["kind: 'fund', outKey: fk, amountFen: l.amountFen, dueDate: shipDate, reason: '现金：出库扣客户资金'", "kind: 'ship', outKey: fk, amountFen: l.amountFen, dueDate: shipDate, reason: '现金：出库扣客户资金'"]]],
  ['A11 赊销不先扣客户资金', 'arbook', [['const cov = Math.min(await avail(), l.amountFen);', 'const cov = 0;']]],
  ['A12 重复调重复记', 'arbook', [['if (!se.length && !fe.length) {', 'if (true) {'], ["_id: 'ars_' + sha(key), kind: 'ship'", "_id: 'ars_' + sha(key + Math.random()), kind: 'ship'"], ["_id: 'arc_' + sha(fk), kind: 'fund', outKey: fk, amountFen: cov", "_id: 'arc_' + sha(fk + Math.random()), kind: 'fund', outKey: fk, amountFen: cov"], ["_id: 'arc_' + sha(fk), kind: 'fund', outKey: fk, amountFen: l.amountFen", "_id: 'arc_' + sha(fk + Math.random()), kind: 'fund', outKey: fk, amountFen: l.amountFen"]]],
  ['A13 改数不追差额', 'arbook', [['if (diff === 0) continue;', 'continue;']]],
  ['A14 核对不比金额', 'arbook', [['if (want !== got) mismatch.push', 'if (false) mismatch.push']]],
  ['A15 业务经理恒给记回款', 'arbook', [['canPay: leaderLike(me) || (sc.mineOnly && sc.customers.length > 0)', 'canPay: true']]],
  ['A16 跨单位读库存权限带到应收', 'arbook', [["if (me.role === 'sales') return C.AR_UNITS.filter(function (u) { return u === s_(me.orgUnit) && (d.granted(me, 'read') || []).indexOf(u) >= 0; });", "if (me.role === 'sales') return C.AR_UNITS.filter(function (u) { return (d.granted(me, 'read') || []).indexOf(u) >= 0; });"]]],
  ['A17 撤掉库管确认后的记账钩子', 'api', [['await arSyncOrder(id);   // 问451：库管确认时可能改了实发吨数，应收按差额追加调整（没改则不写）', '']]],
  ['A18 历史计划也记应收', 'arbook', [["if (!snap) return OU.unitArLegacy(unit) ? null : { skipped: true, n: 0, why: '历史计划没有付款方式' };", "if (!snap) { await addOnce(E, { _id: 'ars_h' + sha(order.code), ownerUnit: unit, kind: 'ship', planId: planId, outCode: order.code, outKey: unit + '|' + planId + '|' + order.code + '|x', customerKey: cu.key, amountFen: 100, at: now() }); return { skipped: false, n: 1 }; }"]]],
  ['A19 审批页不带付款条件', 'api', [['if (px.review && !cov) { try { const av = await AR.planArView(p);', 'if (false) { try { const av = await AR.planArView(p);'], ['try { const av = await AR.planArView(p); if (av) p.arPay = arPayFor(me, av, p); }', 'try { }']]],
  ['A20 详情整份下发快照', 'api', [['  delete out.arSnap;\n', '\n']]],
  ['A21 出库按档案现值算到期', 'arbook', [['    const snap = await snapOfPlan(planId);\n    if (!snap) return', "    const snap0 = await snapOfPlan(planId); const ar0 = snap0 && snap0.payTerm === 'credit' ? await archiveOf(JC, cu.key) : null;\n    const snap = snap0 && ar0 && ar0.creditTerms ? Object.assign({}, snap0, { creditTerms: ar0.creditTerms }) : snap0;\n    if (!snap) return"]]],
  ['A22 没有付款方式的集采计划也能批', 'arbook', [["if (C.PAY_TERMS.indexOf(plan.payTerm) < 0) return OU.unitArLegacy(unit) ? { snap: null } : { err: '这张计划没有付款方式，请驳回重提' };", '']]],
  ['A25 问1305-52 去掉计划读放开（planUnits／bookAll 领导不带 book 又被当自营）', 'api', [['!planReadOpen && event && !event.book', 'event && !event.book']]],
  ['A26 问1305-52 放开范围超出 planUnits（详情与待批列表都不按单位收）', 'api', [['function inPlanSee(me, p) { return PS.planViewOk(me, planUnit(p), p) ||', 'function inPlanSee(me, p) { return true || PS.planViewOk(me, planUnit(p), p) ||'], ["const psU = me.role === 'boss' ? (st === 'pending' ? PS.planUnitsOf(me) : PS.planViewUnitsOf(me)) : null;", "const psU = null;"]]],
  ['A24 审批页应收余额不分人', 'api', [['function arPayFor(me, av, plan) {\n  if (!av) return av;', 'function arPayFor(me, av, plan) {\n  return av;']]],
  ['A23 计划列表整份下发快照', 'api', [['labelDoc(p); delete p.arSnap; });', 'labelDoc(p); });']]]
];
const MI = process.env.D5760_MUT === undefined ? -1 : Number(process.env.D5760_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
// arbook 撤修时：先把改过的 arbook 放进 require 缓存，云函数里 require('./arbook.js') 拿到的就是它
const ABS = path.join(L.ROOT, 'cloudfunctions/api/arbook.js');
const arMod = L.load('cloudfunctions/api/arbook.js', { replace: repl('arbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = arMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', { replace: repl('api') });
const settle = L.load('cloudfunctions/settle/index.js', {});
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部';
const CA = 'FAKE_甲建司', CB = 'FAKE_丙建司';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
let seq = 0;
const rid = () => 'rq-d5760-' + String(++seq).padStart(8, '0');
async function sub(who, cust, w, owner, x) {
  const ev = Object.assign({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[who], customerName: cust, projectName: 'FAKE_项目' + seq, address: '山西省运城市', stockOwner: owner,
    trucks: [{ truckNo: 'FAKE_车Q' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.max(1, Math.round(w / 2)), weight: w, quotePrice: 3300 }] }] }, x || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true, reqId: rid() }));
  return r;
}
const planOf = id => S.plans.find(p => String(p._id) === String(id));
const orderOfPlan = id => S.orders.find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
const ents = (pred) => (S.ar_entries || []).filter(pred);
const arcOf = ck => (S.ar_terms || []).find(t => t.ownerUnit === JC && t.customerKey === ck);
function wxFill(o, w) {   // 库房传齐（只在夹具里改，pages/wxtask 一字不动）
  o.warehouseBills = [{ truck: String(o.truck || ''), at: '2026-11-03T02:00:00Z', rows: [{ spec: SPEC, weight: w }] }];
  o.wxStatus = 'done';
}

(async () => {
  if (MI < 0) console.log('\n【d5760】集采付款方式、条件档案、出库记应收、应收核对');
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const [oid, role, unit, ex] of [['FAKE_Js', 'sales', JC], ['FAKE_Js2', 'sales', JC, { unitStockReadUnits: [BB] }], ['FAKE_Jp', 'purchase', JC], ['FAKE_Jk', 'keeper', JC], ['FAKE_Jb', 'boss', JC],
      ['FAKE_Ss', 'sales', '贸易分公司'], ['FAKE_Bs', 'sales', BB], ['FAKE_Bp', 'purchase', BB], ['FAKE_Bb', 'boss', BB], ['FAKE_Tb', 'boss', '贸易分公司'], ['FAKE_Nb', 'boss', ''], ['FAKE_Yb', 'boss', '贸易分公司', { bookAll: true }], ['FAKE_Pb', 'boss', '贸易分公司', { planUnits: [JC] }]]) {
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }, ex || {}));
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 问597 重钉（11-06）：集采、本部提计划要过客户账本闸（本单落进所选账本后可用不许为负）。本演练测的是付款方式、条件档案、应收，
    //   不是账本，故夹具里先给这几家客户足额的赊销额度和预付打款（1000 万元），账本闸本身照常走（d599x 专测账本）。
    X.cust_books = (X.cust_books || []).concat([[JC, CA], [JC, CB], [BB, CB]].map(([u, n]) => ({ _id: 'cb_d5760_' + u + n, ownerUnit: u, customerKey: n, customerName: n, limitFen: 1e9, mgrOpenid: u === BB ? 'FAKE_Bs' : 'FAKE_Js' })));   // 问716：补负责业务经理（问597 名下客户闸），断言不动
    X.cust_pays = (X.cust_pays || []).concat([[JC, CA], [JC, CB], [BB, CB]].map(([u, n]) => ({ _id: 'cp_d5760_' + u + n, ownerUnit: u, customerKey: n, customerName: n, amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5760' + u + n })));
  });
  const row = (tk, w) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: Math.round(w / 2), weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
  let r = await st('FAKE_Jp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [row('FH-D5760-J', 60)] });
  ok2(r.ok === true, '入库 集采 60 吨　' + msg(r));
  r = await st('FAKE_Bp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: BB, rows: [row('FH-D5760-B', 30)] });
  ok2(r.ok === true, '入库 本部 30 吨　' + msg(r));
  r = await st('FAKE_purchase', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: '', rows: [row('FH-D5760-S', 30)] });
  ok2(r.ok === true, '入库 山晋国贸自营 30 吨　' + msg(r));

  // ① 提交
  const n0 = S.plans.length;
  r = await sub('FAKE_Js', CA, 5, JC);
  ok2(r.ok === false && /请选结算：预付或赊销/.test(msg(r)) && S.plans.length === n0, '① 集采不选付款方式：拒、不落计划　' + msg(r));   // 问597 重钉：旧「请选付款方式」→ 新「请选结算：预付或赊销」（整句钉死，只严不松）
  r = await sub('FAKE_Bs', CB, 3, BB, { payTerm: 'credit', creditTerms: T1 });
  const pB = planOf(r.data && r.data.id);
  ok2(r.ok === true && pB && pB.payTerm === 'credit' && pB.creditTerms && pB.creditTerms.days === 30, '① 本部计划传了赊销：按配置存付款方式和条件（问499 E1，实得 ' + (pB && pB.payTerm) + '）　' + msg(r));
  r = await sub('FAKE_Ss', 'FAKE_丁建司', 3, '', { payTerm: 'credit', creditTerms: T1 });
  const pS = planOf(r.data && r.data.id);
  ok2(r.ok === false && /山晋国贸只能先款后货/.test(msg(r)) && !pS, '① 山晋国贸自营计划传了赊销：服务端硬拒（问1305-22，取代问499 E1 的静默不存）　' + msg(r));
  r = await sub('FAKE_Js', CA, 5, JC, { payTerm: 'credit' });
  ok2(r.ok === false, '① 集采赊销首单不填条件：拒　' + msg(r));
  r = await sub('FAKE_Js', CA, 5, JC, { payTerm: 'credit', creditTerms: Object.assign({}, T1, { days: 400 }) });
  ok2(r.ok === false, '① 集采赊销天数 400：拒　' + msg(r));
  r = await sub('FAKE_Js', CA, 5, JC, { payTerm: 'credit', creditTerms: { days: 30, rateUnit: 'day', rate: 0.5 } });
  ok2(r.ok === false, '① 集采赊销不填起算方式：拒　' + msg(r));
  r = await sub('FAKE_Js', CA, 5, JC, { payTerm: 'credit', creditTerms: Object.assign({}, T1, { rate: 12 }) });
  ok2(r.ok === false, '① 集采赊销日息 12‰：拒　' + msg(r));
  r = await sub('FAKE_Js', CA, 5, JC, { payTerm: 'credit', creditTerms: T1 });
  const id1 = r.data && r.data.id, p1 = planOf(id1);
  ok2(r.ok === true && p1 && p1.payTerm === 'credit' && p1.termsSource === 'first' && p1.creditTerms && p1.creditTerms.days === 30 && p1.creditTerms.overdueRate === 0.5, '① 赊销首单 30 天、日息 0.5‰：成功，逾期利率缺省＝利率　' + msg(r));
  // ⑦ 待审卡带付款方式、条件、客户当前应收
  r = await call('FAKE_Jb', { action: 'qPlans', status: 'pending' });
  const card = ((r.data && (r.data.list || r.data.plans || r.data)) || []).find ? ((r.data && (r.data.list || r.data.plans || r.data)) || []).find(p => String(p._id) === String(id1)) : null;
  ok2(!!(card && card.arPay && card.arPay.payTerm === 'credit' && card.arPay.terms && card.arPay.terms.days === 30 && typeof card.arPay.balanceWan === 'number' && typeof card.arPay.overdueWan === 'number'), '⑦ 领导待审卡带付款方式、条件、客户当前应收与逾期（万元）');
  // 问499 复查6：付款方式、条件照给，余额、逾期、利息只给本单位或 bookCanOf（公司领导单位、bookAll 名单）的人
  for (const [who, full, vis0] of [['FAKE_Jb', true], ['FAKE_Yb', false], ['FAKE_Tb', false], ['FAKE_Nb', false], ['FAKE_Pb', false, true]]) {
    r = await call(who, { action: 'qPlans', status: 'pending' });
    const ls6 = (r.data && (r.data.list || r.data.plans || r.data)) || [];
    const c6 = Array.isArray(ls6) ? ls6.find(p => String(p._id) === String(id1)) : null;
    const vis = vis0 === undefined ? full : vis0;
    ok2(vis === !!c6, '⑦ 问532 待审卡（' + who + '）：集采计划' + (vis ? '看得到' : '看不到（别家领导，连计划都不给）'));
    if (full || c6) ok2(!!(c6 && c6.arPay && c6.arPay.payTerm === 'credit' && c6.arPay.terms && c6.arPay.termsText && ('locked' in c6.arPay) && (('balanceWan' in c6.arPay) === full) && (('overdueWan' in c6.arPay) === full) && (('interestYuan' in c6.arPay) === full)), '⑦ 复查6 待审卡（' + who + '）：付款方式、条件照给；余额、逾期、利息' + (full ? '给' : '剥掉'));
    const d6 = await call(who, { action: 'qPlanDoc', id: id1 });
    const pp6 = d6.data && d6.data.plan;
    const visDoc = who === 'FAKE_Yb' ? true : vis;   // 问746（d81da6b46）：bookAll 名单的贸易领导「看」集采全部（详情读得到）、「批」仍按本人单位（待审卡仍看不到）；只此一人放开，其余照旧恰好等于 vis
    ok2(visDoc === !!(d6.ok && pp6), '⑦ 问746 审批详情（' + who + '）：集采计划' + (visDoc ? '读得到' : '读不到'));
    if (full || (pp6 && pp6.arPay)) ok2(!!(pp6 && pp6.arPay && pp6.arPay.payTerm === 'credit' && (('balanceWan' in pp6.arPay) === full) && (('overdueWan' in pp6.arPay) === full) && (('interestYuan' in pp6.arPay) === full)), '⑦ 复查6 审批详情（' + who + '）：余额、逾期、利息' + (full ? '给' : '剥掉'));
    console.log('    · ' + who + ' 可见待审卡:' + !!c6 + ' 详情arPay:' + !!(pp6 && pp6.arPay));
  }
  // 问1305-52：放开只到各自 planUnits／bookAll；范围外的人（FAKE_Nb、FAKE_Tb）读不到由上面 ⑦ 循环钉（反证 A26 靠它们变红），这里补 bookAll 读本部计划
  { const idB = String(pB && pB._id);
    r = await call('FAKE_Yb', { action: 'qPlanDoc', id: idB });
    ok2(!!(r.ok && r.data && r.data.plan), '⑦ 问1305-52 bookAll 领导：本部计划详情读得到（放开到全部）'); }
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: id1, pass: true });
  ok2(r.ok === true, '② 集采领导批准首单　' + msg(r));
  const s1 = planOf(id1).arSnap;
  ok2(!!(s1 && s1.payTerm === 'credit' && s1.creditTerms && s1.creditTerms.days === 30 && s1.rows && s1.rows[0] && s1.rows[0].price === 3300), '② 批准锁快照：付款方式、条件 30 天、单价 3300');
  const a1 = arcOf(CA);
  ok2(!!(a1 && a1.creditTerms && a1.creditTerms.days === 30 && (a1.history || []).length === 1 && a1.history[0].kind === 'first' && String(a1.history[0].planId) === String(id1)), '② 首单条件落客户档案、留痕（谁、哪张计划）');
  for (const who of ['FAKE_Jb', 'FAKE_Js']) {
    r = await call(who, { action: 'qPlans', status: 'approved' });
    const ls = (r.data && (r.data.list || r.data.plans || r.data)) || [];
    const hit = Array.isArray(ls) ? ls.find(p => String(p._planId || p._id) === String(id1)) : null;
    ok2(!!hit && !('arSnap' in hit), '⑦ 计划列表（' + C.ROLE_OF[who] + '）不整份下发快照');
  }
  r = await call('FAKE_Jb', { action: 'qPlanDoc', id: id1 });
  const pd1 = r.data && r.data.plan;
  ok2(r.ok === true && pd1 && pd1._id && !('arSnap' in pd1) && pd1.payTerm === 'credit', '⑦ 计划详情不整份下发快照（付款方式照给）　' + msg(r));
  // ② 第二单起用档案
  r = await sub('FAKE_Js', CA, 4, JC, { payTerm: 'credit', creditTerms: { days: 90, startBy: 'invoice', rateUnit: 'year', rate: 0 } });
  const id2 = r.data && r.data.id, p2 = planOf(id2);
  ok2(r.ok === true && p2 && p2.termsSource === 'archive' && p2.creditTerms && p2.creditTerms.days === 30 && p2.creditTerms.startBy === 'ship', '② 第二单自动用档案 30 天，前端传的 90 天不认（实得 ' + (p2 && p2.creditTerms && p2.creditTerms.days) + '）　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qPlanDoc', id: id2 });
  const pd2 = r.data && r.data.plan;
  ok2(r.ok === true && pd2 && pd2.arPay && pd2.arPay.termsSource === 'archive' && pd2.arPay.terms && pd2.arPay.terms.days === 30, '⑦ 审批页详情带付款条件（来自档案）');
  // ④ 没有付款方式的集采计划批不了
  r = await sub('FAKE_Js', CB, 2, JC, { payTerm: 'cash' });
  const idX = r.data && r.data.id;
  delete planOf(idX).payTerm;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idX, pass: true });
  ok2(r.ok === false && /没有付款方式/.test(msg(r)), '④ 集采计划没有付款方式：批准被拒　' + msg(r));
  planOf(idX).status = 'canceled';
  // ③ 档案修改
  r = await call('FAKE_Js', { action: 'setArTerm', ownerUnit: JC, customerKey: CA, reason: '客户要求', creditTerms: Object.assign({}, T1, { days: 45 }) });
  ok2(r.ok === false, '③ 业务经理改档案：拒　' + msg(r));
  r = await call('FAKE_Jb', { action: 'setArTerm', ownerUnit: JC, customerKey: CA, creditTerms: Object.assign({}, T1, { days: 45 }) });
  ok2(r.ok === false && /原因/.test(msg(r)), '③ 领导改档案不写原因：拒　' + msg(r));
  r = await call('FAKE_Jb', { action: 'setArTerm', ownerUnit: JC, customerKey: 'FAKE_没往来的客户', reason: '客户要求', creditTerms: T1 });
  ok2(r.ok === false && /没有往来/.test(msg(r)), '③ 档案改给本单位没往来的客户：拒　' + msg(r));
  r = await call('FAKE_Jb', { action: 'setArTerm', ownerUnit: JC, customerKey: CA, reason: '客户协商延期', creditTerms: Object.assign({}, T1, { days: 45 }) });
  const a2 = arcOf(CA);
  ok2(r.ok === true && a2 && a2.creditTerms.days === 45 && (a2.history || []).length === 2 && a2.history[1].reason === '客户协商延期', '③ 领导写原因改成 45 天：成功、留痕 2 条　' + msg(r));
  ok2(planOf(id1).arSnap.creditTerms.days === 30, '③ 已批计划快照不动：仍 30 天');
  r = await sub('FAKE_Js', CA, 2, JC, { payTerm: 'credit' });
  const p4 = planOf(r.data && r.data.id);
  ok2(r.ok === true && p4 && p4.creditTerms && p4.creditTerms.days === 45, '③ 改后的新计划用 45 天　' + msg(r));
  // ④ 批后改付款方式
  r = await call('FAKE_Js', { action: 'applyPlanChange', reqId: rid(), type: 'edit', planId: id1, reason: '客户要改现款', changes: { head: { payTerm: 'cash' } } });
  ok2(r.ok === false && msg(r) === '付款方式和付款条件批准后不能改，要改请驳回重提', '④ 批后申请改付款方式：拒　' + msg(r));
  r = await call('FAKE_Js', { action: 'applyPlanChange', reqId: rid(), type: 'edit', planId: id1, reason: '改条件', changes: { head: { creditTerms: Object.assign({}, T1, { days: 90 }) } } });
  ok2(r.ok === false && msg(r) === '付款方式和付款条件批准后不能改，要改请驳回重提', '④ 批后申请改付款条件：拒　' + msg(r));

  // ⑤ 出库记账：客户甲先回款 10000.00 元进客户资金，首单 5 吨×3300＝16500.00 元
  r = await call('FAKE_Jb', { action: 'addArPay', ownerUnit: JC, customerKey: CA, amountFen: 1000000, reqId: rid(), payDate: '2026-11-01' });
  ok2(r.ok === true, '⑤ 甲回款 10000.00 元（客户资金）　' + msg(r));
  const o1 = orderOfPlan(id1);
  ok2(!!o1 && ents(e => e.outCode === (o1 && o1.code)).length === 0, '⑤ 批准后库房没填：不记应收');
  wxFill(o1, 5);
  r = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(o1._id) });
  const e1 = ents(e => e.outCode === o1.code && e.kind !== 'pay');
  const f1 = e1.filter(e => e.kind === 'fund').reduce((a, e) => a + e.amountFen, 0), sh1 = e1.filter(e => e.kind === 'ship').reduce((a, e) => a + e.amountFen, 0);
  ok2(r.ok === true && f1 === 1000000 && sh1 === 650000, '⑤ 库管确认后赊销：先扣资金 10000.00、差额 6500.00 才是应收（实得 资金 ' + f1 / 100 + '、应收 ' + sh1 / 100 + '）　' + msg(r));
  const sp1 = e1.find(e => e.kind === 'ship');
  ok2(!!(sp1 && sp1.planId === String(id1) && sp1.payTerm === 'credit' && sp1.terms && sp1.terms.days === 30), '⑤ 应收带计划号、付款条件（快照 30 天）');
  const AR2 = arMod.create({ db: C.stub.database(), granted: (me, p) => [me.orgUnit] });
  const fresh = id => S.orders.find(o => String(o._id) === String(id));
  r = await AR2.syncOrder(fresh(o1._id));
  ok2(r.n === 0 && ents(e => e.outCode === o1.code && e.kind !== 'pay').length === e1.length, '⑤ 重复回调：一条不多（n=' + r.n + '）');
  const o1x = Object.assign({}, fresh(o1._id), { items: (fresh(o1._id).items || []).map(it => Object.assign({}, it, { weight: 5.2 })) });
  r = await AR2.syncOrder(o1x);
  const adj = ents(e => e.outCode === o1.code && e.kind === 'adjust');
  ok2(r.n === 1 && adj.length === 1 && adj[0].amountFen === 66000, '⑤ 库房改成 5.2 吨：只追一条差额 +660.00（实得 ' + adj.map(e => e.amountFen).join(',') + '）');
  const due30 = adj[0] && adj[0].dueDate, ship1 = sp1 && sp1.shipDate;
  ok2(!!(sp1 && due30 && due30 === sp1.dueDate), '③ 档案改成 45 天后，已批计划的改数调整仍按快照 30 天到期（' + ship1 + ' → ' + due30 + '）');
  Object.assign(fresh(o1._id), { items: o1x.items });
  // 先款后货
  r = await sub('FAKE_Js', CB, 2, JC, { payTerm: 'cash' });
  const id3 = r.data && r.data.id;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: id3, pass: true });
  const o3 = orderOfPlan(id3);
  wxFill(o3, 2);
  r = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(o3._id) });
  const e3 = ents(e => e.outCode === o3.code && e.kind !== 'pay');
  ok2(e3.length === 1 && e3[0].kind === 'fund' && e3[0].amountFen === 660000 && !e3.some(e => e.kind === 'ship'), '⑤ 先款后货 2 吨：只扣客户资金 6600.00、不形成应收（实得 ' + e3.map(e => e.kind + e.amountFen).join(',') + '）');
  // 历史计划（没有付款方式）
  S.plans.push({ _id: 'PH5760', schemeCode: 'JH-H5760', stockOwner: JC, status: 'approved', customerName: CB, rows: [] });
  S.orders.push({ _id: 'OH5760', planId: 'PH5760', code: 'CK-H5760', mode: 'out', date: '2026-10-20', stockOwner: JC, orgUnit: JC, voided: false, party: CB, wxStatus: 'done', items: [{ spec: SPEC, weight: 1, salePrice: 3300 }], totalWeight: 1 });
  r = await AR2.syncOrder(S.orders.find(o => o._id === 'OH5760'));
  ok2(r.skipped === true && ents(e => e.outCode === 'CK-H5760').length === 0, '⑤ 历史计划没有付款方式：不记应收');
  // ⑥ 核对
  r = await call('FAKE_Jb', { action: 'qArReconcile' });
  const rc = r.data || {};
  ok2(r.ok === true && rc.count === 0 && rc.line === '应收核对：不符 0 张', '⑥ 正常：' + (rc.line || msg(r)) + JSON.stringify({ m: rc.mismatch, c: rc.cashWithAr, s: rc.snapDiff }));
  ok2(!!(rc.noPayTerm && rc.noPayTerm.some(x => x.planId === 'PH5760')), '⑥ 历史计划列进核对（没有付款方式）');
  S.ar_entries.push({ _id: 'ars_stray5760', ownerUnit: JC, kind: 'ship', planId: String(id1), outCode: o1.code, outKey: 'x', customerKey: CA, amountFen: 100, at: new Date() });
  r = await call('FAKE_Jb', { action: 'qArReconcile' });
  ok2(r.ok === true && r.data.count === 1 && r.data.mismatch.length === 1, '⑥ 塞一条不符的流水：' + (r.data && r.data.line));
  S.ar_entries = S.ar_entries.filter(e => e._id !== 'ars_stray5760');
  S.ar_entries.push({ _id: 'ars_stray5760c', ownerUnit: JC, kind: 'ship', planId: String(id3), outCode: o3.code, outKey: 'y', customerKey: C.stub ? CB : CB, amountFen: 100, at: new Date() });
  r = await call('FAKE_Jb', { action: 'qArReconcile' });
  ok2(r.ok === true && r.data.cashWithAr.length === 1, '⑥ 先款后货计划有应收：列为不符');
  S.ar_entries = S.ar_entries.filter(e => e._id !== 'ars_stray5760c');
  r = await call('FAKE_Js', { action: 'qArReconcile' });
  ok2(r.ok === false, '⑥ 业务经理看不了核对　' + msg(r));
  // ⑧ 记回款按钮、跨单位
  r = await call('FAKE_Js2', { action: 'qArList', ownerUnit: JC });
  ok2(r.ok === true && r.data.canPay === false, '⑧ 名下没客户的业务经理：不给记回款（canPay=' + (r.data && r.data.canPay) + '）');
  r = await call('FAKE_Js2', { action: 'qArList', ownerUnit: BB });
  ok2(r.ok === false, '⑧ 经理授予读本部库存的集采业务经理：看不了本部应收　' + msg(r));

  if (MI >= 0 || process.env.D5760_ONLY) C.finish(MI >= 0 ? 'd5760〔反证 ' + MUTS[MI][0] + '〕' : 'd5760');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5760_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d5760');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
