'use strict';
// -*- coding: utf-8 -*-
// d5801 · 问499 收尾-B（11-03）应收裁定落地：D1 多收回客户资金、D2 现金单资金不足照旧只记、D3 客户不能自选赊销、D4 批后改价走快照、
//   D5 扣客户资金串行（租约锁）、D6 历史单不计核对数、D7 首单条件批准后才写档案、E1 付款方式按配置开给本部、E2 文案「现金」、E3 补后端缺口
//   反证：D5801_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5801_q499b_ar_rulings.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const fs = require('fs');

const MUTS = [
  ['B0 付款方式写死集采（计划）', 'arbook', [['const unit = s_(stockOwner);\n    if (!OU.unitPayTerm(unit))', "const unit = s_(stockOwner);\n    if (unit !== JC)"]]],
  ['B1 老路撤掉：本部无付款方式计划也被跳过', 'arbook', [['return OU.unitArLegacy(unit) ? null : { skipped: true', 'return { skipped: true']]],
  ['B2 撤掉预付文案：还是先款后货', 'arcalc', [["return '预付'", "return '先款后货'"]]],   // 问597 重钉：原文「现金」改「预付」，旧撤修找不到原文只靠抛错变红
  ['B3 多收的钱不回客户资金', 'arcalc', [['pool += c.amt', 'pool += 0']]],
  ['B4 客户重提可自选赊销', 'api', [["return fail('赊销要由业务经理录入');", ';']]],
  ['B5 批后改价不进快照', 'api', [['pu.arSnap = AR.snapWithRows(plan.arSnap, pu.rows);', ';']]],
  ['B6 快照换价时丢条件', 'arbook', [['return Object.assign({}, snap, { rows:', 'return Object.assign({}, { rows:']]],
  ['B7 资金扣减不加锁', 'arbook', [['return withLock(unit, cu.key, function () { return syncPTLocked(order, cu, unit, planId, snap); });', 'return syncPTLocked(order, cu, unit, planId, snap);']]],
  ['B8 过期锁不接手', 'arbook', [['if (cur && Number(cur.until) <= t) {', 'if (false) {']]],
  ['B9 活锁也敢抢', 'arbook', [['if (cur && Number(cur.until) <= t) {', 'if (cur) {']]],
  ['B10 回滚后档案不撤', 'arbook', [["if (!old || s_(old.setPlanId) !== s_(plan && plan._id) || (old.history || []).length > 1) return { n: 0 };\n    await db.collection(T).doc(id).remove();", "return { n: 0 };\n    await db.collection(T).doc(id).remove();"]]],
  ['B11 撤档案不看是不是这张计划落的', 'arbook', [["s_(old.setPlanId) !== s_(plan && plan._id) || ", '']]],
  ['B12 回滚点不调撤档案', 'api', [['      if (arSn.snap) await AR.undoArchive(plan, arSn.snap).catch(function () {});', '']]],
  ['B13 核对把无付款方式单算进不符数', 'arbook', [['noPayTerm', 'noPayTermX']]],
  ['B14 档案列表不分经理', 'arbook', [["if (!ck && sc.mineOnly) arcs = arcs.filter", "if (false) arcs = arcs.filter"]]],
  ['B15 档案单查不看是不是自己的客户', 'arbook', [["if (ck && sc.mineOnly && sc.customers.indexOf(ck) < 0) return FAIL('不是你的客户');\n    let arcs", "let arcs"]]],
  ['B16 可冲项不看是不是自己的客户', 'arbook', [["const rows = await entriesOf(sc, ck); if (rows === null) return FAIL('不是你的客户');\n    const cs = C.customerState(rows, today(), await optsOf(sc.unit, rows));\n    const items", "const rows = await entriesOf(sc, ck) || [];\n    const cs = C.customerState(rows, today(), await optsOf(sc.unit, rows));\n    const items"]]],
  ['B17 可冲项带上已结清的', 'arbook', [['cs.open.filter(function (it) { return it.shipId; })', 'cs.items.filter(function (it) { return it.shipId; })']]],
  ['B18 客户确认不看是不是自己的客户', 'arbook', [["if (sc.mineOnly && sc.customers.indexOf(ck) < 0) return FAIL('不是你的客户');\n    const month = s_(e.month);", "const month = s_(e.month);"]]],
  ['B19 客户确认不要确认人', 'arbook', [["if (!contact) return FAIL('请填客户方确认人');", '']]],
  ['B20 客户确认月份不校验', 'arbook', [["if (!/^\\d{4}-(0[1-9]|1[0-2])$/.test(month)) return FAIL('请选对账月份');", '']]],
  ['B21 客户确认重复提交记多条', 'arbook', [["'|' + s_(e.reqId));", "'|' + s_(e.reqId) + Math.random());"]]],
  ['B22 对账单不标确认后又变', 'arbook', [['changedSince: cf.closingFen !== st.closingFen', 'changedSince: false']]],
  ['B23 催收记录最近一条不带内容', 'arbook', [['x.lastNote = f ? s_(f.note) : \'\';', "x.lastNote = '';"]]],
  ['B24 确认记录混进催收', 'arbook', [["fol.filter(function (x) { return x.kind !== 'confirm'; })", 'fol']]],
  ['B25 汇总不带累计应收', 'arcalc', [['totalArFen: ta, totalPayFen: tp,', 'totalArFen: 0, totalPayFen: 0,']]],
  ['B26 逾期行不带最早到期日', 'arcalc', [['earliestDue: dues[0] || \'\'', "earliestDue: ''"]]]
];
const MI = process.env.D5801_MUT === undefined ? -1 : Number(process.env.D5801_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const ABS_C = path.join(L.ROOT, 'cloudfunctions/api/arcalc.js');
const db0 = () => C.stub.database();
const calcMod = L.load('cloudfunctions/api/arcalc.js', { replace: repl('arcalc') });
{ const mm = new Module(ABS_C, null); mm.filename = ABS_C; mm.exports = calcMod; mm.loaded = true; require.cache[ABS_C] = mm; }
const ABS = path.join(L.ROOT, 'cloudfunctions/api/arbook.js');
const arMod = L.load('cloudfunctions/api/arbook.js', { replace: repl('arbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = arMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', { replace: repl('api') });
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };

const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
let seq = 0;
const rid = () => 'rq-d5801-' + String(++seq).padStart(8, '0');
async function sub(who, cust, w, owner, x) {
  const ev = Object.assign({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[who], customerName: cust, projectName: 'FAKE_项目' + seq, address: '山西省运城市', stockOwner: owner,
    trucks: [{ truckNo: 'FAKE_车R' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.max(1, Math.round(w / 2)), weight: w, quotePrice: 3300 }] }] }, x || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true, reqId: rid() }));
  return r;
}
const planOf = id => S.plans.find(p => String(p._id) === String(id));
const orderOfPlan = id => S.orders.find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
const ents = (pred) => (S.ar_entries || []).filter(pred);
const arcOf = (unit, ck) => (S.ar_terms || []).find(t => t.ownerUnit === unit && t.customerKey === ck);
const fresh = id => S.orders.find(o => String(o._id) === String(id));
function wxFill(o, w) { o.warehouseBills = [{ truck: String(o.truck || ''), at: '2026-11-03T02:00:00Z', rows: [{ spec: SPEC, weight: w }] }]; o.wxStatus = 'done'; }
const sum = (es, k) => es.reduce((a, e) => a + (k ? e[k] : e.amountFen), 0);
async function approveFill(approver, keeper, id, w) {
  let r = await call(approver, { action: 'reviewPlan', id, pass: true });
  const o = orderOfPlan(id);
  if (!o) return { r, o: null };
  wxFill(o, w);
  r = await call(keeper, { action: 'keeperConfirmBill', id: String(o._id) });
  return { r, o };
}

(async () => {
  if (MI < 0) console.log('\n【d5801】问499 应收裁定：D1～D7、E1～E3');
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const [oid, role, unit, ex] of [['FAKE_Js', 'sales', JC], ['FAKE_Js2', 'sales', JC], ['FAKE_Jp', 'purchase', JC], ['FAKE_Jk', 'keeper', JC], ['FAKE_Jb', 'boss', JC],
      ['FAKE_Bs', 'sales', BB], ['FAKE_Bp', 'purchase', BB], ['FAKE_Bk', 'keeper', BB], ['FAKE_Bb', 'boss', BB],
      ['FAKE_Jg', 'guest', JC, { company: 'FAKE_客户甲有限公司', companyKey: 'FAKE_客户甲有限公司', companyRole: 'owner' }]]) {
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: role === 'guest' ? undefined : C.IC, orgUnit: unit }, ex || {}));
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 问597 重钉（11-06）：集采、本部提计划要过客户账本闸。本演练测的是问499 应收裁定，不是账本，故夹具里先给要提计划的客户
    //   足额赊销额度和预付打款（1000 万元，cust_books／cust_pays，与应收 ar_entries 的资金互不相干），账本闸照常走（d599x 专测账本）
    const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
    const cbs = [];
    ['FAKE_本部客户一', 'FAKE_本部客户二', 'FAKE_本部客户三'].forEach(nm => cbs.push([BB, nm]));
    ['FAKE_集采客户零', 'FAKE_集采客户一', 'FAKE_集采客户二', 'FAKE_集采客户三', 'FAKE_集采客户四', 'FAKE_集采客户五', 'FAKE_集采客户六', 'FAKE_集采客户七', 'FAKE_客户甲有限公司'].forEach(nm => cbs.push([JC, nm]));
    X.cust_books = (X.cust_books || []).concat(cbs.map(([u, nm]) => ({ _id: 'cb_d5801_' + u + nm, ownerUnit: u, customerKey: CK(nm), customerName: nm, limitFen: 1e9, mgrOpenid: u === BB ? 'FAKE_Bs' : 'FAKE_Js' })));   // 问716：补负责业务经理（问597 名下客户闸），断言不动
    X.cust_pays = (X.cust_pays || []).concat(cbs.map(([u, nm]) => ({ _id: 'cp_d5801_' + u + nm, ownerUnit: u, customerKey: CK(nm), customerName: nm, amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5801' + u + nm })));
  });
  const row = (tk, w) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: Math.round(w / 2), weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
  const settle = L.load('cloudfunctions/settle/index.js', {});
  const st = async (who, ev) => { as(who); return settle.main(ev); };
  let r = await st('FAKE_Jp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [row('FH-D5801-J', 90)] });
  ok2(r.ok === true, '入库 集采 90 吨　' + msg(r));
  r = await st('FAKE_Bp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: BB, rows: [row('FH-D5801-B', 60)] });
  ok2(r.ok === true, '入库 本部 60 吨　' + msg(r));
  const AR2 = arMod.create({ db: C.stub.database(), granted: (me, p) => [me.orgUnit] });

  // ===== E1：付款方式按配置开给本部 =====
  r = await sub('FAKE_Bs', 'FAKE_本部客户一', 3, BB, { payTerm: 'cash' });
  const pb1 = planOf(r.data && r.data.id);
  ok2(r.ok === true && pb1 && pb1.payTerm === 'cash', 'E1 本部现金计划：存付款方式 cash　' + msg(r));
  r = await sub('FAKE_Bs', 'FAKE_本部客户二', 4, BB, { payTerm: 'credit', creditTerms: T1 });
  const pb2id = r.data && r.data.id, pb2 = planOf(pb2id);
  ok2(r.ok === true && pb2 && pb2.payTerm === 'credit' && pb2.creditTerms && pb2.creditTerms.days === 30, 'E1 本部赊销首单：存付款方式和条件　' + msg(r));
  r = await sub('FAKE_Bs', 'FAKE_本部客户三', 2, BB);
  const pb3id = r.data && r.data.id, pb3 = planOf(pb3id);
  ok2(r.ok === true && pb3 && pb3.payTerm === undefined, 'E1 本部不选付款方式（老计划形态）：照旧放行、不存　' + msg(r));
  r = await sub('FAKE_Js', 'FAKE_集采客户零', 2, JC);
  ok2(r.ok === false && /请选结算：预付或赊销/.test(msg(r)), 'E1 集采不选付款方式：仍拒　' + msg(r));   // 问597 重钉：旧「请选付款方式」→ 新整句「请选结算：预付或赊销」
  r = await call('FAKE_Bb', { action: 'reviewPlan', id: pb2id, pass: true });
  ok2(r.ok === true && planOf(pb2id).arSnap && planOf(pb2id).arSnap.payTerm === 'credit' && arcOf(BB, planOf(pb2id).arSnap.customerKey) && arcOf(BB, planOf(pb2id).arSnap.customerKey).creditTerms.days === 30, 'E1 本部批准：锁快照、首单条件落本部客户档案　' + msg(r));
  const bo2 = orderOfPlan(pb2id); wxFill(bo2, 4);
  r = await call('FAKE_Bk', { action: 'keeperConfirmBill', id: String(bo2._id) });
  const be2 = ents(e => e.outCode === bo2.code && e.kind === 'ship');
  ok2(r.ok === true && be2.length === 1 && be2[0].ownerUnit === BB && be2[0].amountFen === 1320000 && be2[0].payTerm === 'credit', 'E1 本部赊销出库：记 13200.00 元应收，属本部（实得 ' + be2.map(e => e.ownerUnit + e.amountFen).join(',') + '）　' + msg(r));
  // 老路（D6）：本部没付款方式的计划，批准后出库仍走老的 30 天应收，不计入核对不符
  r = await call('FAKE_Bb', { action: 'reviewPlan', id: pb3id, pass: true });
  ok2(r.ok === true && !planOf(pb3id).arSnap, 'E1 本部老形态计划批准：不锁快照　' + msg(r));
  const bo3 = orderOfPlan(pb3id); wxFill(bo3, 2);
  r = await call('FAKE_Bk', { action: 'keeperConfirmBill', id: String(bo3._id) });
  const be3 = ents(e => e.outCode === bo3.code && e.kind !== 'pay');
  ok2(r.ok === true && be3.length >= 1 && sum(be3) === 660000 && be3.every(e => e.ownerUnit === BB), 'E1 本部老形态出库：走老路仍记应收 6600.00 元（实得 ' + sum(be3) / 100 + '）　' + msg(r));
  r = await call('FAKE_Bb', { action: 'qArReconcile', ownerUnit: BB });
  ok2(r.ok === true && r.data.count === 0, 'D6 本部核对：老形态单不计入不符数（' + (r.data ? r.data.line : msg(r)) + '）');
  S.plans.push({ _id: 'PH5801', schemeCode: 'JH-H5801', stockOwner: JC, status: 'approved', customerName: 'FAKE_历史客户', rows: [] });
  S.orders.push({ _id: 'OH5801', planId: 'PH5801', code: 'CK-H5801', mode: 'out', date: '2026-10-20', stockOwner: JC, orgUnit: JC, voided: false, party: 'FAKE_历史客户', wxStatus: 'done', items: [{ spec: SPEC, weight: 1, salePrice: 3300 }], totalWeight: 1 });
  r = await AR2.syncOrder(S.orders.find(o => o._id === 'OH5801'));
  ok2(r.skipped === true && ents(e => e.outCode === 'CK-H5801').length === 0, 'D6 集采历史单（没付款方式）：不记应收');
  r = await call('FAKE_Jb', { action: 'qArReconcile' });
  ok2(r.ok === true && r.data.count === 0 && r.data.noPayTerm.some(x => x.planId === 'PH5801') && r.data.line === '应收核对：不符 0 张', 'D6 集采核对：历史单列进「无付款方式」、不计入不符数（' + (r.data && r.data.line) + '）');
  // E2 文案
  const t2 = calcMod.termsText('cash');
  ok2(t2 === '预付' && !/先款后货|现金/.test(t2), 'E2 现金文案：' + t2);   // 问597 重钉：旧判据「现金」→ 新「预付」，并加反证不得出「现金」

  // ===== D1 / D2：多收回客户资金；现金单资金不足只记 =====
  r = await sub('FAKE_Js', 'FAKE_集采客户一', 5, JC, { payTerm: 'credit', creditTerms: T1 });
  const idC = r.data && r.data.id, CK = planOf(idC) && C.stub ? null : null;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idC, pass: true });
  const ck1 = planOf(idC).arSnap.customerKey;
  r = await call('FAKE_Jb', { action: 'addArPay', ownerUnit: JC, customerKey: ck1, amountFen: 1000000, reqId: rid(), payDate: '2026-11-01' });
  const oC = orderOfPlan(idC); wxFill(oC, 5);
  r = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(oC._id) });
  const sh = ents(e => e.outCode === oC.code && e.kind === 'ship')[0];
  ok2(!!sh && sh.amountFen === 650000, 'D1 前置：赊销先扣资金，应收 6500.00 元');
  r = await call('FAKE_Jb', { action: 'addArPay', ownerUnit: JC, customerKey: ck1, amountFen: 800000, reqId: rid(), payDate: '2026-11-02', allocTo: [sh._id] });
  r = await call('FAKE_Jb', { action: 'qArOpenItems', ownerUnit: JC, customerKey: ck1 });
  ok2(r.ok === true && r.data.items.length === 0 && r.data.prepaidFen === 150000, 'D1 多收的 1500.00 元回到客户资金、没有可冲项（实得 prepaid ' + (r.data && r.data.prepaidFen) + '）　' + msg(r));
  r = await sub('FAKE_Js', 'FAKE_集采客户二', 2, JC, { payTerm: 'cash' });
  const idD2 = r.data && r.data.id;
  const d2 = await approveFill('FAKE_Jb', 'FAKE_Jk', idD2, 2);
  const e2 = ents(e => d2.o && e.outCode === d2.o.code && e.kind !== 'pay');
  ok2(e2.length === 1 && e2[0].kind === 'fund' && e2[0].amountFen === 660000 && e2[0].reason === '现金：出库扣客户资金', 'D2 现金单客户没钱：照旧只记资金扣款 6600.00、不拦不形成应收（实得 ' + e2.map(e => e.kind + e.amountFen).join(',') + '）');

  // ===== D3：客户重提不能自选赊销 =====
  r = await sub('FAKE_Js', 'FAKE_客户甲有限公司', 1, JC, { payTerm: 'credit', creditTerms: T1 });
  await call('FAKE_Jb', { action: 'reviewPlan', id: r.data && r.data.id, pass: true });
  ok2(!!arcOf(JC, planOf(r.data && r.data.id).arSnap.customerKey), 'D3 前置：客户甲已有赊销档案（业务经理录的）');
  const gP = { _id: 'PG5801', schemeCode: 'JH-G5801', stockOwner: JC, status: 'rejected', mode: 'plan', _openid: 'FAKE_Jg', companyKey: 'FAKE_客户甲有限公司', company: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', salesManager: C.NAME_OF.FAKE_Js, salesOpenid: 'FAKE_Js',
    payTerm: 'cash', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 1, pieces: 1, quotePrice: 3300 }], totalWeight: 1, logs: [], createdAt: new Date() };
  S.plans.push(gP);
  const gRows = [{ truckNo: 'FAKE_车G', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 1, quotePrice: 3300 }] }];
  r = await call('FAKE_Jg', { action: 'resubmitPlan', planId: 'PG5801', id: 'PG5801', trucks: gRows, payTerm: 'credit', creditTerms: T1 });
  ok2(r.ok === false && /赊销要由业务经理录入/.test(msg(r)) && planOf('PG5801').payTerm === 'cash', 'D3 客户重提传赊销：拒，计划付款方式不变（' + msg(r) + '）');
  r = await call('FAKE_Jg', { action: 'resubmitPlan', planId: 'PG5801', id: 'PG5801', trucks: gRows, payTerm: 'cash' });
  ok2(r.ok === true, 'D3 对照：客户重提现金放行　' + msg(r));

  // ===== D4：批后改价（经 reviewRequest）→ 快照价跟着变，付款条件不变，出库按新价 =====
  r = await sub('FAKE_Js', 'FAKE_集采客户三', 3, JC, { payTerm: 'credit', creditTerms: T1, trucks: undefined, truckNo: 'FAKE_车P', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', delivery: 'self', planDate: '2026-11-03', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 2, weight: 3, quotePrice: 3300 }] });
  const idP = r.data && r.data.id;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idP, pass: true });
  const s0 = planOf(idP).arSnap;
  r = await call('FAKE_Js', { action: 'applyPlanChange', reqId: rid(), planId: idP, type: 'edit', reason: '改价', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2, quotePrice: 3400 }] } });
  const qid = r.data && String(r.data.id);
  ok2(r.ok === true && !!qid, 'D4 批后申请改吨数和单价：进再审批　' + msg(r));
  const rq = S.requests.find(x => String(x._id) === qid);
  r = await call('FAKE_Jb', { action: 'reviewRequest', id: qid, pass: true, seenRev: Number(rq && rq.rev || 0), reqId: rid() });
  const s1 = planOf(idP).arSnap;
  ok2(r.ok === true && s1 && s1.rows[0].price === 3400 && s1.rows[0].weight === 2 && s1.payTerm === 'credit' && s1.creditTerms.days === s0.creditTerms.days && s1.customerKey === s0.customerKey, 'D4 再审批通过：快照单价 3300→3400，付款条件不变（实得 ' + (s1 && s1.rows[0].price) + '）　' + msg(r));
  const oP = orderOfPlan(idP); wxFill(oP, 2);
  r = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(oP._id) });
  ok2(sum(ents(e => e.outCode === oP.code && e.kind !== 'pay')) === 680000, 'D4 出库按新价记账 2 吨×3400＝6800.00（实得 ' + sum(ents(e => e.outCode === oP.code && e.kind !== 'pay')) / 100 + '）');

  // ===== D5：同客户资金扣减串行 =====
  r = await sub('FAKE_Js', 'FAKE_集采客户四', 5, JC, { payTerm: 'credit', creditTerms: T1 });
  const idQ1 = r.data && r.data.id;
  r = await sub('FAKE_Js', 'FAKE_集采客户四', 5, JC, { payTerm: 'credit', creditTerms: T1 });
  const idQ2 = r.data && r.data.id;
  ok2(r.ok === true, 'D5 前置：同客户第二张计划　' + msg(r));
  await call('FAKE_Jb', { action: 'reviewPlan', id: idQ1, pass: true });
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idQ2, pass: true });
  ok2(r.ok === true, 'D5 前置：两张都批准　' + msg(r));
  const ck4 = planOf(idQ1).arSnap.customerKey;
  await call('FAKE_Jb', { action: 'addArPay', ownerUnit: JC, customerKey: ck4, amountFen: 1000000, reqId: rid(), payDate: '2026-11-01' });
  const oQ1 = orderOfPlan(idQ1), oQ2 = orderOfPlan(idQ2); wxFill(oQ1, 5); wxFill(oQ2, 5);
  const rr = await Promise.all([AR2.syncOrder(fresh(oQ1._id)), AR2.syncOrder(fresh(oQ2._id))]);
  const fq = ents(e => e.customerKey === ck4 && e.kind === 'fund'), sq = ents(e => e.customerKey === ck4 && e.kind === 'ship');
  ok2(sum(fq) === 1000000 && sum(sq) === 2 * 1650000 - 1000000, 'D5 两张单同时核销：客户资金 10000.00 只扣一次（资金 ' + sum(fq) / 100 + '、应收 ' + sum(sq) / 100 + '）');
  const lkId = 'lk_' + require('crypto').createHash('sha1').update(JC + '|' + ck4).digest('hex').slice(0, 32);
  const lk = (S.ar_terms || []).find(t => t._id === lkId);
  ok2(!!lk && lk.until === 0, 'D5 锁用完即放（until=0）');
  const oQ3 = { ...fresh(oQ1._id), code: 'CK-LK5801' };
  lk.until = Date.now() + 3600e3;
  let threw = false; const t0 = Date.now();
  try { await AR2.syncOrder(oQ3); } catch (e) { threw = /正在核算/.test(String(e && e.message)); }
  ok2(threw && Date.now() - t0 >= 1000, 'D5 别人持着活锁：等一等仍抢不到就报错，不硬冲（用时 ' + (Date.now() - t0) + 'ms）');
  lk.until = 1;
  let okTake = true; try { await AR2.syncOrder(oQ3); } catch (e) { okTake = false; }
  ok2(okTake && lk.until === 0, 'D5 锁过期可接手，用完放回');

  // ===== D7：首单条件批准后才写档案 =====
  const ckN = x => planOf(x).customerName;
  r = await sub('FAKE_Js', 'FAKE_集采客户五', 4, JC, { payTerm: 'credit', creditTerms: T1 });
  const idW = r.data && r.data.id;
  ok2(!(S.ar_terms || []).some(t => t.setPlanId === String(idW)), 'D7 提交后：档案还没写');
  r = await sub('FAKE_Js', 'FAKE_集采客户六', 4, JC, { payTerm: 'credit', creditTerms: T1 });
  const idV = r.data && r.data.id;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idV, pass: false, note: '价格不对', reason: '价格不对' });
  ok2(r.ok === true && planOf(idV).status === 'rejected' && !(S.ar_terms || []).some(t => String(t.setPlanId) === String(idV)), 'D7 驳回后：档案不写　' + msg(r));
  r = await sub('FAKE_Js', 'FAKE_集采客户七', 4, JC, { payTerm: 'credit', creditTerms: T1 });
  const idU = r.data && r.data.id;
  await call('FAKE_Jb', { action: 'reviewPlan', id: idU, pass: true });
  ok2((S.ar_terms || []).some(t => String(t.setPlanId) === String(idU)), 'D7 批准后：档案写入');
  const snapU = planOf(idU).arSnap;
  r = await AR2.undoArchive(planOf(idU), snapU);
  ok2(r.n === 1 && !(S.ar_terms || []).some(t => String(t.setPlanId) === String(idU)), 'D7 批准中途回滚：撤掉刚落的档案');
  r = await AR2.undoArchive(planOf(idU), snapU);
  ok2(r.n === 0, 'D7 撤档案重复调用：无副作用');
  await AR2.commitArchive(planOf(idU), snapU, { name: 'x' });
  await call('FAKE_Jb', { action: 'setArTerm', ownerUnit: JC, customerKey: snapU.customerKey, reason: '协商延期', creditTerms: Object.assign({}, T1, { days: 60 }) });
  r = await AR2.undoArchive(planOf(idU), snapU);
  ok2(r.n === 0 && arcOf(JC, snapU.customerKey) && arcOf(JC, snapU.customerKey).creditTerms.days === 60, 'D7 档案已被领导改过：回滚不撤');
  r = await AR2.commitArchive(planOf(idU), snapU, { name: 'x' });
  await db0().collection('ar_terms').doc(arcOf(JC, snapU.customerKey)._id).remove();
  await AR2.commitArchive(planOf(idU), snapU, { name: 'x' });
  r = await AR2.undoArchive({ _id: 'PLAN_OTHER', stockOwner: JC }, snapU);
  ok2(r.n === 0 && !!arcOf(JC, snapU.customerKey), 'D7 档案是别的计划落的：这张计划回滚不撤');
  let ixsrc = fs.readFileSync(path.join(L.ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  repl('api').forEach(x => { ixsrc = ixsrc.split(x.from).join(x.to); });
  ok2((ixsrc.match(/AR\.undoArchive\(/g) || []).length >= 5, 'D7 批准路径所有 5 个回滚点都调撤档案（实得 ' + (ixsrc.match(/AR\.undoArchive\(/g) || []).length + '）');

  // ===== E3：补后端缺口 =====
  r = await call('FAKE_Jb', { action: 'qArTerms', ownerUnit: JC });
  ok2(r.ok === true && r.data.canEdit === true && r.data.defaultDays > 0 && r.data.rows.some(x => x.customerKey === ck1 && x.days === 30), 'E3 qArTerms 领导：全单位档案、可改（' + r.data.rows.length + ' 户）');
  r = await call('FAKE_Js', { action: 'qArTerms', ownerUnit: JC });
  const mine = r.data && r.data.rows.map(x => x.customerKey);
  ok2(r.ok === true && r.data.canEdit === false && mine.length > 0 && mine.indexOf(snapU.customerKey) >= 0, 'E3 qArTerms 业务经理：只读、回自己的客户（' + mine.length + ' 户）');
  r = await call('FAKE_Js2', { action: 'qArTerms', ownerUnit: JC });
  ok2(r.ok === true && r.data.rows.length === 0, 'E3 qArTerms 别的业务经理：看不到别人的客户档案');
  r = await call('FAKE_Js2', { action: 'qArTerms', ownerUnit: JC, customerKey: ck1 });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)), 'E3 qArTerms 别的业务经理指名查：拒　' + msg(r));
  r = await call('FAKE_Bb', { action: 'qArTerms', ownerUnit: JC });
  ok2(r.ok === false, 'E3 qArTerms 本部领导看集采：拒　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qArTerms', ownerUnit: BB });
  ok2(r.ok === false, 'E3 qArTerms 集采领导看本部：拒　' + msg(r));

  r = await call('FAKE_Jb', { action: 'qArList', ownerUnit: JC });
  const lr = r.data && r.data.rows.find(x => x.customerKey === ck1);
  ok2(r.ok === true && lr && lr.totalArFen === 1650000 && lr.totalPayFen === 1800000 && r.data.summary.totalArFen >= lr.totalArFen && r.data.summary.totalPayFen >= lr.totalPayFen, 'E3 qArList 每客户累计应收 16500.00、累计回款 18000.00（实得 ' + (lr && lr.totalArFen / 100) + '／' + (lr && lr.totalPayFen / 100) + '）');

  r = await call('FAKE_Jb', { action: 'qArOpenItems', ownerUnit: JC, customerKey: ck4 });
  ok2(r.ok === true && r.data.items.length === 3 && r.data.items.every(x => x.allocId && x.leftFen > 0 && x.dueDate) && r.data.items.some(x => x.allocId === ents(e => e.outCode === oQ1.code && e.kind === 'ship')[0]._id && x.leftFen === 650000), 'E3 qArOpenItems 未结清项带编号、剩余、到期日（' + r.data.items.length + ' 笔，含上面锁测试补记的一笔）');
  const ocode = r.data.items[0] && r.data.items[0].outCode;
  ok2(ocode && /^CK|^SJ|^/.test(ocode), 'E3 qArOpenItems 带出库单号');
  r = await call('FAKE_Js', { action: 'qArOpenItems', ownerUnit: JC, customerKey: ck4 });
  const myCust = new Set((S.plans || []).filter(p => p.salesOpenid === 'FAKE_Js' || p.salesManager === C.NAME_OF.FAKE_Js).map(p => p.customerName));
  ok2(r.ok === true, 'E3 qArOpenItems 业务经理看自己的客户（FAKE_集采客户四 是他提的）　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qArOpenItems', ownerUnit: JC, customerKey: ck4 });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)), 'E3 qArOpenItems 别的业务经理：拒　' + msg(r));
  r = await call('FAKE_Bb', { action: 'qArOpenItems', ownerUnit: JC, customerKey: ck4 });
  ok2(r.ok === false, 'E3 qArOpenItems 跨单位：拒　' + msg(r));

  // 逾期行 + 催收内容
  S.ar_entries.push({ _id: 'ars_seed5801', ownerUnit: JC, kind: 'ship', customerKey: 'fake_逾期客户', customerName: 'FAKE_逾期客户', planId: 'PX', outCode: 'CK-SEED', outKey: 'seed', amountFen: 500000, shipDate: '2026-08-01', dueDate: '2026-08-31', payTerm: 'credit', terms: Object.assign({ overdueRate: 0.5 }, T1), at: new Date('2026-08-01') });
  r = await call('FAKE_Jb', { action: 'addArFollow', ownerUnit: JC, customerKey: 'fake_逾期客户', note: '客户说月底前付', way: '电话', nextAt: '2026-11-20', reqId: rid() });
  r = await call('FAKE_Jb', { action: 'qArAging', ownerUnit: JC });
  const ag = r.data && r.data.overdue.find(x => x.customerKey === 'fake_逾期客户');
  ok2(r.ok === true && ag && ag.lastNote === '客户说月底前付' && ag.lastFollowWay === '电话' && ag.nextFollowAt === '2026-11-20' && ag.earliestDue === '2026-08-31', 'E3 qArAging 带最近催收内容、最早到期日（实得 ' + JSON.stringify(ag && { n: ag.lastNote, d: ag.earliestDue }) + '）');

  // 客户确认
  const mon = '2026-11', RC1 = rid();
  r = await call('FAKE_Jb', { action: 'confirmArStatement', ownerUnit: JC, customerKey: ck1, month: mon, contact: '张会计', way: '微信', reqId: RC1 });
  ok2(r.ok === true && r.data.duplicate === false, 'E3 客户确认对账单：记一条　' + msg(r));
  const meJb = S.users.find(u => u._openid === 'FAKE_Jb');
  r = await AR2.confirmArStatement(meJb, { ownerUnit: JC, customerKey: ck1, month: mon, contact: '张会计', way: '微信', reqId: RC1 });
  ok2(r.ok === true && r.data.duplicate === true && (S.ar_follow || []).filter(x => x.kind === 'confirm').length === 1, 'E3 同一份确认重复提交：不重复记（走账本模块直调，绕开接口层的提交编号去重）');
  r = await call('FAKE_Jb', { action: 'confirmArStatement', ownerUnit: JC, customerKey: ck1, month: mon, contact: '', reqId: rid() });
  ok2(r.ok === false && /确认人/.test(msg(r)), 'E3 不填确认人：拒　' + msg(r));
  r = await call('FAKE_Jb', { action: 'confirmArStatement', ownerUnit: JC, customerKey: ck1, month: '2026-13', contact: '张会计', reqId: rid() });
  ok2(r.ok === false && /月份/.test(msg(r)), 'E3 月份不合法：拒　' + msg(r));
  r = await call('FAKE_Js2', { action: 'confirmArStatement', ownerUnit: JC, customerKey: ck1, month: mon, contact: '张会计', reqId: rid() });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)), 'E3 别的业务经理替人确认：拒　' + msg(r));
  r = await call('FAKE_Bb', { action: 'confirmArStatement', ownerUnit: JC, customerKey: ck1, month: mon, contact: '张会计', reqId: rid() });
  ok2(r.ok === false, 'E3 跨单位确认：拒　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qArStatement', ownerUnit: JC, customerKey: ck1, month: mon });
  ok2(r.ok === true && r.data.confirm && r.data.confirm.contact === '张会计' && r.data.confirm.changedSince === false, 'E3 对账单带确认记录，金额没变：changedSince=false　' + msg(r));
  await call('FAKE_Jb', { action: 'addArPay', ownerUnit: JC, customerKey: ck1, amountFen: 12300, reqId: rid(), payDate: '2026-11-03' });
  r = await call('FAKE_Jb', { action: 'qArStatement', ownerUnit: JC, customerKey: ck1, month: mon });
  ok2(r.ok === true && r.data.confirm && r.data.confirm.changedSince === true, 'E3 确认之后又回款：changedSince=true');
  r = await call('FAKE_Jb', { action: 'confirmArStatement', ownerUnit: JC, customerKey: 'fake_逾期客户', month: '2026-11', contact: '李会计', note: '确认备注不是催收', reqId: rid() });
  ok2(r.ok === true, 'E3 逾期客户也记一条确认　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qArAging', ownerUnit: JC });
  const ag2 = r.data && r.data.overdue.find(x => x.customerKey === 'fake_逾期客户');
  ok2(ag2 && ag2.lastNote === '客户说月底前付', 'E3 确认记录不混进催收记录');

  if (MI >= 0 || process.env.D5801_ONLY) C.finish(MI >= 0 ? 'd5801〔反证 ' + MUTS[MI][0] + '〕' : 'd5801');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5801_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d5801');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
