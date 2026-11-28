'use strict';
// -*- coding: utf-8 -*-
// d5990 · 问597（11-06）集采、本部按客户分「预付／赊销」两本账（cloudfunctions/api/custbook.js）整条接口链反证
//   ① 谁能设额度、记打款：只有两类领导（公司领导全单位、bookAll）和运维；业务经理、库管、采购、本单位领导（只读）一律拒
//   ② 占用：提交即占（待审批）；超出所选账本可用 → 服务端拒、不落计划（前端拦只是体验，这里测真闸）
//   ③ 释放：驳回、撤回（申请经领导同意）、作废（申请经领导同意）→ 占用归零
//   ④ 出库：预付单转「已用」（可用不变）、赊销单转「应收」（可用不变）
//   ⑤ 三本账隔离：集采、本部同名客户各算各的；员工传别家单位只得本单位；业务经理只看本人名下客户；贸易（山晋国贸及其他单位）看不到、设不了
//   ⑥ 贸易零改动：非 payTerm 单位提计划不过账本闸、不存付款方式、不写 cust_books／cust_pays
//   反证：D5990_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   待裁（只打印、不断言）：全新客户在本单位没有任何往来时，设不了额度、记不了打款，提计划又被账本闸拦——死结，交审核裁
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5990_q597_custbook_ledger.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');

const MUTS = [
  ['M1 驳回、撤回仍占用', 'custbook', [["const OCC = ['customer_submitted', 'pending'];", "const OCC = ['customer_submitted', 'pending', 'rejected', 'canceled'];"]]],
  ['M2 预付出库不转已用', 'custbook', [["return a + (e.kind === 'fund' && e.payTerm === 'cash' ? Number(e.amountFen) || 0 : 0);", 'return a;']]],
  ['M3 赊销出库不算应收', 'custbook', [['x.arFen = arEs.length ?', 'x.arFen = false ?']]],
  ['M4 服务端不拦超额', 'custbook', [['    if (after < 0) {\n', '    if (false) {\n']]],
  ['M5 设额度不查身份', 'custbook', [["if (!d.canEdit(me)) return FAIL('只有公司领导或运维可以设赊销额度');", '']]],
  ['M6 记打款不查身份', 'custbook', [["if (!d.canEdit(me) && !ownPay) return FAIL('只有公司领导或运维可以记打款');", '']]],
  ['M7 本单位领导按传参看别家', 'custbook', [["if (me.role === 'boss') return { unit: own, mineOnly: false, canEdit: false };", "if (me.role === 'boss') return { unit: s_(e && e.ownerUnit) || own, mineOnly: false, canEdit: false };"]]],
  ['M8 业务经理看全单位', 'custbook', [["if (sc.mineOnly) rows = rows.filter(function (r) { return sc.mine.has(r.customerKey); });", ''], ["if (sc.mineOnly && !sc.mine.has(ck)) return FAIL('不是你的客户');", '']]],
  ['M9 运维可选贸易单位', 'custbook', [["if (us.indexOf(u) < 0) return { err: '请选集采分公司或物资贸易总部' };", '']]],
  ['M10 账本不分单位', 'custbook', [["const w = ck ? { ownerUnit: unit, customerKey: ck } : { ownerUnit: unit };", 'const w = ck ? { customerKey: ck } : {};']]],
  ['M11 贸易也过账本闸', 'custbook', [['if (!OU.unitPayTerm(unit) || !book) return null;', "if (!book && OU.unitPayTerm(unit)) return null;\n    if (!OU.unitPayTerm(unit)) return { err: '超出预付可用 0.001 万元' };"]]],
  // 以下三条为隔离审查（11-06）越1／越2／越3／衍生泄数补的反证
  ['M12 qCustBookOf 不按账本记录判本人客户', 'custbook', [["if (sc.mineOnly && !sc.mine.has(ck) && x0) return FAIL('不是你的客户');", '']]],
  ['M13 超额报错对非本人客户带数', 'custbook', [["(hide ? '超额度' : '超出'", "(false ? '超额度' : '超出'"]]],
  ['M15 客户归属按提过单推断', 'custbook', [["const bs = await readAll(BK, { ownerUnit: own, mgrOpenid: _.in(ids) });", "const bs = (await readAll('plans', { stockOwner: own, salesOpenid: _.in(ids) })).map(function (p) { return { customerKey: C.ckNorm(p.customerName) }; });"]]],
  ['M16 业务经理明细不并他人计划', 'custbook', [["if (sc.mineOnly) {\n      const mineP", "if (false) {\n      const mineP"]]],
  ['M17 记打款不按凭证号去重', 'custbook', [["if (vkey) {", "if (false) {"]]],
  ['M18 凭证号不归一（大小写、全半角、空白算不同）', 'custbook', [["return C.ckNorm(v).toUpperCase(); }", "return s_(v); }"]]],
  ['M19 指定业务经理不限本单位', 'custbook', [["s_(d.ownUnit(u)) !== sc.unit", "false"]]],
  ['M20 指定业务经理不查身份', 'custbook', [["if (!d.canEdit(me)) return FAIL('只有公司领导或运维可以指定负责业务经理');", '']]],
  ['M14 审批页账本三格不按单位收窄', 'index', [['if (bookCanOf(me) || (unit && String((me && me.orgUnit) || \'\') === unit)) return cv;', 'return cv;']]],
  ['M21 凭证号只剥空白零宽（软连字符等不可见字符能绕过）', 'custbook', [["return C.ckNorm(v).toUpperCase(); }", "return s_(v).normalize('NFKC').replace(/[\\s\\u200b-\\u200d\\ufeff]/g, '').toUpperCase(); }"]]],
  ['M22 业务经理详情带出记打款领导姓名', 'custbook', [["if (sc.mineOnly) pays.forEach(function (p) { delete p.byName; });", '']]]
];
const MI = process.env.D5990_MUT === undefined ? -1 : Number(process.env.D5990_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
// custbook 撤修时：先把改过的 custbook 放进 require 缓存，云函数里 require('./custbook.js') 拿到的就是它
const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js');
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl('custbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', { replace: repl('index') });
const settle = L.load('cloudfunctions/settle/index.js', {});
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司';   // 问1081-45（二类）：共用夹具 UNIT 已改集采（问1081-39），「运维选贸易」反证改点名贸易分公司
const CZ = 'FAKE_归属客户', CA = 'FAKE_账本甲建司', CN = 'FAKE_全新客户', CO = 'FAKE_仅出库客户';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
let seq = 0;
const rid = () => 'rq-d5990-' + String(++seq).padStart(8, '0');
async function sub(who, cust, w, owner, x) {
  const ev = Object.assign({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[who], customerName: cust, projectName: 'FAKE_项目' + seq, address: '山西省运城市', stockOwner: owner,
    trucks: [{ truckNo: 'FAKE_车Z' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.max(1, Math.round(w / 2)), weight: w, quotePrice: 3300 }] }] }, x || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true, reqId: rid() }));
  return r;
}
const planOf = id => S.plans.find(p => String(p._id) === String(id));
const orderOfPlan = id => S.orders.find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
function wxFill(o, w) {   // 库房传齐（只在夹具里改，pages/wxtask 一字不动）
  o.warehouseBills = [{ truck: String(o.truck || ''), at: '2026-11-06T02:00:00Z', rows: [{ spec: SPEC, weight: w }] }];
  o.wxStatus = 'done';
}
const F = w => Math.round(w * 3300 * 100);   // 吨 × 3300 元 → 分
async function book(who, unit, cust) { const r = await call(who, { action: 'qCustBookOf', ownerUnit: unit, customerName: cust }); return r.ok ? r.data : { err: msg(r) }; }
async function reqDecide(planId, type) {   // 撤回／作废申请：找到这张计划待审的申请，集采领导同意（带所见版本）
  const q = (S.requests || []).find(x => x.kind === 'plan' && String(x.planId) === String(planId) && x.status === 'pending' && (!type || x.type === type));
  if (!q) return { ok: false, msg: '没找到申请' };
  return call('FAKE_Jb', { action: 'reviewRequest', id: String(q._id), pass: true, seenRev: Number(q.rev || 0) });
}

(async () => {
  if (MI < 0) console.log('\n【d5990】问597 集采、本部客户两本账：权限、占用释放、出库转已用／应收、超额服务端拦、三本账隔离、贸易零改动');
  seed(function (X) {
    X.orders = [];
    // 2026-11-15 问1081-45（二类）：问1081-39 起共用夹具 FAKE_bossU 属集采、FAKE_sales 属集采；本演练里这两人是「非集采本部的外单位领导／业务经理」反证对象，
    //   问1085 后外单位只剩贸易分公司，故在本演练夹具里改回贸易分公司（断言一字未动）
    (X.users || []).forEach(u => { if (u._openid === 'FAKE_bossU' || u._openid === 'FAKE_sales') u.orgUnit = '贸易分公司'; });
    let i = 0;
    for (const [oid, role, unit, ex] of [['FAKE_Js', 'sales', JC], ['FAKE_Js2', 'sales', JC], ['FAKE_Jp', 'purchase', JC], ['FAKE_Jk', 'keeper', JC], ['FAKE_Jb', 'boss', JC],
      ['FAKE_Bs', 'sales', BB], ['FAKE_Bp', 'purchase', BB], ['FAKE_Bb', 'boss', BB], ['FAKE_Yb', 'boss', '贸易分公司', { bookAll: true }], ['FAKE_Tb', 'boss', '贸易分公司'], ['FAKE_Tb2', 'boss', '贸易分公司', { planUnits: [JC] }]]) {
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (90 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }, ex || {}));
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 客户档：集采、本部都和「账本甲建司」有过往来（历史计划，没有付款方式、不占账本），这样领导、运维才设得了额度、记得了打款
    X.plans = (X.plans || []).concat([JC, BB].map(u => ({ _id: 'PH5990' + u, schemeCode: 'JH-H5990-' + u, stockOwner: u, status: 'closed', customerName: CA, salesOpenid: u === JC ? 'FAKE_Js' : 'FAKE_Bs', _openid: u === JC ? 'FAKE_Js' : 'FAKE_Bs', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') })));
    X.plans.push({ _id: 'PH5990ZB', schemeCode: 'JH-H5990-ZB', stockOwner: BB, status: 'closed', customerName: CZ, salesOpenid: 'FAKE_Bs', _openid: 'FAKE_Bs', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') });
    X.plans.push({ _id: 'PH5990Z', schemeCode: 'JH-H5990-Z', stockOwner: JC, status: 'closed', customerName: CZ, salesOpenid: 'FAKE_Js', _openid: 'FAKE_Js', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') });
    // 只有出库单、没有计划的客户（归 FAKE_Js）：别的业务经理也不许读它的账（隔离审查越2）
    X.orders.push({ _id: 'OH5990only', mode: 'out', stockOwner: JC, party: CO, customerName: CO, salesOpenid: 'FAKE_Js', _openid: 'FAKE_Js', voided: false, rows: [], totalWeight: 0, status: 'done', createdAt: new Date('2026-10-02') });
  });
  const row = (tk, w) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: Math.round(w / 2), weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
  let r = await st('FAKE_Jp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [row('FH-D5990-J', 90)] });
  ok2(r.ok === true, '入库 集采 90 吨　' + msg(r));
  r = await st('FAKE_Bp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: BB, rows: [row('FH-D5990-B', 30)] });
  ok2(r.ok === true, '入库 本部 30 吨　' + msg(r));
  r = await st('FAKE_purchase', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: '', rows: [row('FH-D5990-S', 30)] });
  ok2(r.ok === true, '入库 山晋国贸自营 30 吨　' + msg(r));

  // ===== ① 谁能设额度、记打款 =====
  for (const who of ['FAKE_Js', 'FAKE_Jk', 'FAKE_Jp', 'FAKE_Jb', 'FAKE_Bb', 'FAKE_Tb', 'FAKE_keeper', 'FAKE_sales', 'FAKE_bossU', 'FAKE_guest']) {
    if (!C.ROLE_OF[who]) continue;
    const a = await call(who, { action: 'setCustLimit', ownerUnit: JC, customerName: CA, limitFen: 9e8 });
    // 问678③：集采分公司领导可记本单位客户打款（d6000 专测），这里只测他设额度仍拒；记打款不发，免得写进 cust_pays
    const b = who === 'FAKE_Jb' ? { ok: false, msg: '（集采领导记打款见 d6000）' } : await call(who, { action: 'addCustPay', ownerUnit: JC, customerName: CA, amountFen: 9e8, reqId: rid(), payDate: '2026-11-01' });
    ok2(a.ok === false && b.ok === false, '① ' + who + '（' + C.ROLE_OF[who] + '）设额度、记打款：都拒　' + msg(a) + '／' + msg(b));
  }
  ok2(!(S.cust_books || []).length && !(S.cust_pays || []).length, '① 上面全被拒：cust_books、cust_pays 一条没写');
  r = await call('FAKE_boss', { action: 'setCustLimit', ownerUnit: JC, customerName: CA, limitFen: F(12) });   // 赊销额度 12 吨的钱＝39600.00 元
  ok2(r.ok === true, '① 公司领导设集采「账本甲」赊销额度 39600.00　' + msg(r));
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CA, amountFen: F(15), reqId: 'rq-d5990-pay00001', payDate: '2026-11-01' });
  ok2(r.ok === true && r.data && r.data.duplicate === false, '① 运维记集采「账本甲」打款 49500.00　' + msg(r));
  const r1 = r;
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CA, amountFen: F(15), reqId: 'rq-d5990-pay00001', payDate: '2026-11-01' });
  // 同一提交编号重放先被通用 reqId 层截住、回 { ok:true, again:true }，到不了 custbook 的 addOnce；判据：首次 duplicate:false、重放 again:true、只记一条
  ok2(r.ok === true && r.again === true && r1.data.duplicate === false && (S.cust_pays || []).length === 1, '① 同一提交编号重放：不重记（共 ' + (S.cust_pays || []).length + ' 条）');
  // 问641①：客户归属只认客户档里指定的负责业务经理——领导指定后业务经理才读得到账（曾经提过单不算）
  r = await call('FAKE_Js', { action: 'setCustMgr', ownerUnit: JC, customerName: CA, mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === false && !(S.cust_books || []).some(b => b.mgrOpenid), '① 业务经理自己指定自己：拒、没写　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: CA, mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === true && (S.cust_books || []).some(b => b.ownerUnit === JC && b.customerKey === CK(CA) && b.mgrOpenid === 'FAKE_Js'), '① 公司领导指定集采「账本甲」负责业务经理 FAKE_Js　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: CA, mgrUid: 'U_FAKE_Bs' });
  ok2(r.ok === false && /本单位在职的业务经理/.test(msg(r)), '① 指定别的单位的业务经理：拒　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: 'FAKE_别家才有的客户', mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === false && /本单位没有这个客户/.test(msg(r)), '① 本单位没往来的客户：指定拒　' + msg(r));
  r = await call('FAKE_Yb', { action: 'setCustMgr', ownerUnit: BB, customerName: CA, mgrUid: 'U_FAKE_Bs' });
  ok2(r.ok === true, '① bookAll 领导指定本部「账本甲」负责业务经理 FAKE_Bs　' + msg(r));
  r = await call('FAKE_Yb', { action: 'addCustPay', ownerUnit: BB, customerName: CA, amountFen: F(1), reqId: 'rq-d5990-pay0000B', payDate: '2026-11-02' });
  ok2(r.ok === true, '① bookAll 领导记本部「账本甲」打款 3300.00（同名客户，另一本账）　' + msg(r));
  // 问641③：同一本账、同一客户、同凭证号第二次记打款事前拦；凭证号空照收
  const pv0 = (S.cust_pays || []).length;
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CZ, amountFen: 100, reqId: rid(), payDate: '2026-11-03', voucherNo: 'PZ-0001' });
  ok2(r.ok === true && (S.cust_pays || []).length === pv0 + 1, '③ 凭证号 PZ-0001 首次记打款：收　' + msg(r));
  for (const v of ['PZ-0001', ' pz-0001 ', 'ＰＺ－0001'.replace('－', '-'), 'PZ -0001', 'PZ\u00ad-0001', 'PZ\u2060-0001', 'PZ\u200e-0001', 'PZ\u0000-0001']) {
    r = await call('FAKE_boss', { action: 'addCustPay', ownerUnit: JC, customerName: CZ, amountFen: 100, reqId: rid(), payDate: '2026-11-03', voucherNo: v });
    ok2(r.ok === false && /这个凭证号已经记过/.test(msg(r)), '③ 同客户同凭证号「' + v + '」第二次：服务端拦　' + msg(r));
  }
  ok2((S.cust_pays || []).length === pv0 + 1, '③ 被拦的没写进 cust_pays');
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: BB, customerName: CZ, amountFen: 100, reqId: rid(), payDate: '2026-11-03', voucherNo: 'PZ-0001' });
  ok2(r.ok === true, '③ 同凭证号、同客户但另一本账（本部）：照收（各算各的）　' + msg(r));
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CO, amountFen: 100, reqId: rid(), payDate: '2026-11-03', voucherNo: 'PZ-0001' });
  ok2(r.ok === true, '③ 同凭证号、同一本账但另一个客户：照收　' + msg(r));
  const pe0 = (S.cust_pays || []).length;
  for (let k = 0; k < 2; k++) { r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CZ, amountFen: 100, reqId: rid(), payDate: '2026-11-03', voucherNo: '  ' }); ok2(r.ok === true, '③ 凭证号为空第 ' + (k + 1) + ' 次：照收　' + msg(r)); }
  ok2((S.cust_pays || []).length === pe0 + 2, '③ 空凭证号两笔都记上');
  r = await call('FAKE_boss', { action: 'setCustLimit', ownerUnit: JC, customerName: 'FAKE_别家才有的客户', limitFen: 100 });
  ok2(r.ok === false && /本单位没有这个客户/.test(msg(r)), '① 本单位没往来的客户：设额度拒　' + msg(r));

  // ===== ② 占用与超额 =====
  let b0 = await book('FAKE_Js', JC, CA);
  ok2(!b0.err && b0.prepay.paidFen === F(15) && b0.prepay.availFen === F(15) && b0.credit.limitFen === F(12) && b0.credit.availFen === F(12), '② 起始：预付已打款 49500.00 可用 49500.00；赊销额度 39600.00 可用 39600.00　' + JSON.stringify(b0.err || [b0.prepay.availFen, b0.credit.availFen]));
  r = await sub('FAKE_Js', CA, 5, JC, { payTerm: 'cash' });
  const pc1 = r.data && r.data.id;
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && b0.prepay.occFen === F(5) && b0.prepay.availFen === F(10), '② 预付 5 吨提交即占用 16500.00，可用剩 33000.00（实得 ' + (b0.prepay && b0.prepay.availFen) + '）　' + msg(r));
  let n0 = S.plans.length;
  r = await sub('FAKE_Js', CA, 11, JC, { payTerm: 'cash' });
  ok2(r.ok === false && /超出预付可用 0\.330 万元/.test(msg(r)) && S.plans.length === n0, '② 预付 11 吨超出可用 3300.00：服务端拒、不落计划　' + msg(r));
  r = await sub('FAKE_Js', CA, 10, JC, { payTerm: 'credit', creditTerms: T1 });
  const pr1 = r.data && r.data.id;
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && b0.credit.occFen === F(10) && b0.credit.availFen === F(2) && b0.prepay.availFen === F(10), '② 赊销 10 吨占赊销账本，预付账本不动（赊销可用 ' + (b0.credit && b0.credit.availFen) + '）　' + msg(r));
  n0 = S.plans.length;
  r = await sub('FAKE_Js', CA, 3, JC, { payTerm: 'credit', creditTerms: T1 });
  ok2(r.ok === false && /超出赊销可用 0\.330 万元/.test(msg(r)) && S.plans.length === n0, '② 赊销 3 吨超出可用 3300.00：服务端拒、不落计划　' + msg(r));

  // ===== ③ 释放：驳回、撤回、作废 =====
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: pr1, pass: false, note: '演练驳回' });
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && planOf(pr1).status === 'rejected' && b0.credit.occFen === 0 && b0.credit.availFen === F(12), '③ 驳回：赊销占用释放，可用回到 39600.00　' + msg(r));
  r = await sub('FAKE_Js', CA, 2, JC, { payTerm: 'cash' });
  const pw = r.data && r.data.id;
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && b0.prepay.occFen === F(7), '③ 前置：再提预付 2 吨，占用 23100.00　' + msg(r));
  r = await call('FAKE_Js', { action: 'applyPlanWithdraw', planId: pw, reason: '客户不要了' });
  ok2(r.ok === true, '③ 业务经理申请撤回　' + msg(r));
  r = await reqDecide(pw, 'withdraw');
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && planOf(pw).status === 'canceled' && b0.prepay.occFen === F(5), '③ 撤回经领导同意：占用释放回 16500.00（实得 ' + (b0.prepay && b0.prepay.occFen) + '）　' + msg(r));
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: pc1, pass: true });
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && ['approved', 'locked'].indexOf(planOf(pc1).status) >= 0 && b0.prepay.occFen === F(5), '③ 批准不改占用（已批未出仍占 16500.00）　' + msg(r));
  r = await sub('FAKE_Js', CA, 1, JC, { payTerm: 'cash' });
  const pv = r.data && r.data.id;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: pv, pass: true });
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && b0.prepay.occFen === F(6), '③ 前置：再批一张预付 1 吨，占用 19800.00　' + msg(r));
  r = await call('FAKE_Js', { action: 'applyPlanChange', planId: pv, type: 'void', reason: '客户改主意', reqId: rid() });
  ok2(r.ok === true, '③ 业务经理申请作废　' + msg(r));
  r = await reqDecide(pv, 'void');
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && planOf(pv).status === 'canceled' && b0.prepay.occFen === F(5), '③ 作废经领导同意：占用释放回 16500.00（实得 ' + (b0.prepay && b0.prepay.occFen) + '）　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qCustBook', customerKey: CK(CA) });
  const its = (r.data && r.data.items) || [];
  ok2(r.ok === true && its.some(x => x.planId === String(pr1) && x.status === '已驳回' && x.gone && x.occFen === 0) && its.some(x => x.planId === String(pw) && x.status === '已撤回' && x.gone && x.occFen === 0) && its.some(x => x.planId === String(pv) && x.gone && x.occFen === 0), '③ 详情占用明细：驳回、撤回、作废三张都标已释放、占用 0');

  // ===== ④ 出库：预付转已用、赊销转应收 =====
  const o1 = orderOfPlan(pc1);
  wxFill(o1, 5);
  r = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(o1._id) });
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && b0.prepay.usedFen === F(5) && b0.prepay.occFen === F(5) && b0.prepay.availFen === F(10), '④ 预付 5 吨出库：转已用 16500.00，可用仍 33000.00（实得 已用 ' + (b0.prepay && b0.prepay.usedFen) + '、可用 ' + (b0.prepay && b0.prepay.availFen) + '）　' + msg(r));
  r = await sub('FAKE_Js', CA, 4, JC, { payTerm: 'credit', creditTerms: T1 });
  const pr2 = r.data && r.data.id;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: pr2, pass: true });
  const o2 = orderOfPlan(pr2);
  b0 = await book('FAKE_Js', JC, CA);
  const before = b0.credit && b0.credit.availFen;
  wxFill(o2, 4);
  r = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(o2._id) });
  b0 = await book('FAKE_Js', JC, CA);
  ok2(r.ok === true && b0.credit.arFen === F(4) && b0.credit.occFen === F(4) && b0.credit.availFen === F(8) && before === F(8), '④ 赊销 4 吨出库：转应收 13200.00，已占用＋应收不变、可用仍 26400.00（实得 应收 ' + (b0.credit && b0.credit.arFen) + '）　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qCustBook', customerKey: CK(CA) });
  const its2 = (r.data && r.data.items) || [];
  ok2(its2.some(x => x.planId === String(pc1) && x.status === '已用') && its2.some(x => x.planId === String(pr2) && x.status === '已出未结'), '④ 详情：预付单标「已用」、赊销单标「已出未结」');

  // ===== ⑤ 三本账隔离 =====
  const bJ = await book('FAKE_Jb', JC, CA), bB = await book('FAKE_Bb', BB, CA);
  ok2(!bJ.err && !bB.err && bJ.ownerUnit === JC && bB.ownerUnit === BB && bJ.prepay.paidFen === F(15) && bB.prepay.paidFen === F(1) && bB.prepay.occFen === 0 && bB.credit.limitFen === 0, '⑤ 同名客户：集采已打款 49500.00、本部已打款 3300.00，各算各的');
  const bX = await book('FAKE_Jb', BB, CA);
  ok2(!bX.err && bX.ownerUnit === JC && bX.prepay.paidFen === F(15), '⑤ 集采领导传本部单位：服务端锁回本单位（得集采的账）');
  r = await call('FAKE_Bb', { action: 'qCustBooks', ownerUnit: JC });
  ok2(r.ok === true && r.data.ownerUnit === BB && (r.data.rows || []).every(x => x.prepay.paidFen !== F(15)), '⑤ 本部领导传集采单位：只得本部名单（' + (r.data && r.data.ownerUnit) + '）');
  r = await call('FAKE_Js2', { action: 'qCustBook', customerKey: CK(CA) });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)), '⑤ 集采另一位业务经理：别人名下的客户看不了　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qCustBooks' });
  ok2(r.ok === true && r.data.mineOnly === true && !(r.data.rows || []).length, '⑤ 名下没客户的业务经理：名单为空');
  r = await call('FAKE_Js', { action: 'qCustBooks' });
  ok2(r.ok === true && r.data.mineOnly === true && (r.data.rows || []).some(x => x.customerKey === CK(CA)) && r.data.canEdit === false, '⑤ 本人名下的业务经理：看得到、改不了');
  for (const who of ['FAKE_Tb', 'FAKE_bossU', 'FAKE_sales', 'FAKE_keeper', 'FAKE_guest']) {
    if (!C.ROLE_OF[who]) continue;
    r = await call(who, { action: 'qCustBooks', ownerUnit: JC });
    ok2(r.ok === false, '⑤ ' + who + '（' + C.ROLE_OF[who] + '，非集采本部）：看不了客户账本　' + msg(r));
  }
  r = await call('FAKE_admin', { action: 'qCustBooks', ownerUnit: '山晋国贸' });
  const r2 = await call('FAKE_admin', { action: 'setCustLimit', ownerUnit: TR, customerName: CA, limitFen: 100 });
  ok2(r.ok === false && r2.ok === false, '⑤ 运维选贸易／其他单位：看、设都拒　' + msg(r) + '／' + msg(r2));
  ok2((S.cust_books || []).concat(S.cust_pays || []).every(x => x.ownerUnit === JC || x.ownerUnit === BB), '⑤ cust_books／cust_pays 每条都只落集采或本部');
  // ⑤b 隔离审查补：qCustBookOf 换写法、只有出库单的客户；超额报错不泄别人客户的数；审批页账本三格按单位收窄
  for (const nm of [CA, 'FAKE_ 账本甲建司', 'ＦＡＫＥ＿账本甲建司', 'FAKE_账本\u200b甲建司']) {
    r = await call('FAKE_Js2', { action: 'qCustBookOf', ownerUnit: JC, customerName: nm });
    ok2(r.ok === false && /不是你的客户/.test(msg(r)) && !(r.data && r.data.prepay), '⑤b 别的业务经理 qCustBookOf「' + nm + '」：拒　' + msg(r));
  }
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CO, amountFen: F(1), reqId: rid(), payDate: '2026-11-03' });
  ok2(r.ok === true, '⑤b 前置：运维给只有出库单的客户记打款　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qCustBookOf', ownerUnit: JC, customerName: CO });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)), '⑤b 别的业务经理 qCustBookOf 只有出库单的客户：拒　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qCustBookOf', ownerUnit: JC, customerName: 'FAKE_谁都没碰过的客户' });
  ok2(r.ok === true && r.data.prepay.paidFen === 0 && r.data.credit.limitFen === 0, '⑤b 本账本没任何记录的客户：回空账（无数可泄）　' + msg(r));
  n0 = S.plans.length;
  r = await sub('FAKE_Js2', CA, 20, JC, { payTerm: 'cash' });
  ok2(r.ok === false && S.plans.length === n0 && /不在你名下/.test(msg(r)) && !/\d/.test(msg(r)), '⑤b 别的业务经理给别人客户提超额单：拒（问597 名下客户闸先拦）且报错不带数　' + msg(r));
  r = await sub('FAKE_Js2', CA, 20, JC, { payTerm: 'credit', creditTerms: T1 });
  ok2(r.ok === false && /不在你名下/.test(msg(r)) && !/\d/.test(msg(r)), '⑤b 同上赊销：报错不带数　' + msg(r));
  {   // 账本闸本身的第二道：直接对 planGate 喂「非名下客户的业务经理＋超额单」，报错只说「超额度」、不带数（问597 隔离审查衍生，M13 守这条）
    const cbx = cbMod.create({ db: C.stub.database(), ownUnit: m => (m && m.orgUnit) || '', canEdit: () => false, findSales: async () => null });
    const big = { stockOwner: JC, customerName: CA, payTerm: 'cash', rows: [{ weight: 20, quotePrice: 3300 }] };
    const g = await cbx.planGate(big, { me: S.users.find(u => u._openid === 'FAKE_Js2') });
    ok2(g && g.err === '超额度', '⑤b 账本闸直测：非名下客户的业务经理超额，报错只说「超额度」（实 ' + (g && g.err) + '）');
    const g2 = await cbx.planGate(big, { me: S.users.find(u => u._openid === 'FAKE_Jb') });
    ok2(g2 && /^超出预付可用 [\d.]+ 万元$/.test(g2.err || ''), '⑤b 账本闸直测：集采领导看到的仍是带数的超额提示（实 ' + (g2 && g2.err) + '）');
  }
  r = await sub('FAKE_Js', CA, 1, JC, { payTerm: 'cash' });
  const pq = r.data && r.data.id;
  ok2(r.ok === true, '⑤b 前置：本人再提一张待审预付 1 吨　' + msg(r));
  const vb = await call('FAKE_Jb', { action: 'qPlanDoc', id: String(pq) });
  const vt = await call('FAKE_Tb2', { action: 'qPlanDoc', id: String(pq) });
  const cbJ = vb.ok && vb.data && vb.data.plan && vb.data.plan.custBook, cbT = vt.ok && vt.data && vt.data.plan && vt.data.plan.custBook;
  ok2(!!cbJ && cbJ.totalFen === F(15) && cbJ.availFen !== undefined, '⑤b 审批页：集采领导看到账本三格（已打款 ' + (cbJ && cbJ.totalFen) + '）　' + msg(vb));
  ok2(vt.ok === true && !!cbT && cbT.book === 'cash' && cbT.totalFen === undefined && cbT.occFen === undefined && cbT.availFen === undefined, '⑤b 审批页：靠 planUnits 能批的贸易领导只得在哪本账，不得三格　' + msg(vt) + ' ' + JSON.stringify(cbT));

  // ===== ⑦ 问641：归属只认客户档指定；业务经理看详情额度全额、明细只列本人、他人并「其他占用」 =====
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: CZ, mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === true, '⑦ 领导指定集采「归属客户」负责业务经理 FAKE_Js　' + msg(r));
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CZ, amountFen: F(10), reqId: rid(), payDate: '2026-11-04' });
  ok2(r.ok === true, '⑦ 前置：运维记「归属客户」打款　' + msg(r));
  r = await sub('FAKE_Js2', CZ, 1, JC, { payTerm: 'cash' });
  ok2(r.ok === false && /不在你名下/.test(msg(r)), '⑦ 别的业务经理 FAKE_Js2 自己给「归属客户」提单：服务端拒（问597 名下客户闸）　' + msg(r));
  r = await sub('FAKE_admin', CZ, 1, JC, { payTerm: 'cash', salesUid: 'U_FAKE_Js2' });   // 运维代录归 Js2 名下（领导、运维不受名下闸）：造「他人计划占用」的前置
  const pz2 = r.data && r.data.id;
  ok2(r.ok === true && !!pz2 && planOf(pz2).salesOpenid === 'FAKE_Js2', '⑦ 前置：运维代录一张归 FAKE_Js2 的小单（提单不等于归属）　' + msg(r));
  r = await sub('FAKE_Js', CZ, 2, JC, { payTerm: 'cash' });
  const pz1 = r.data && r.data.id;
  ok2(r.ok === true && !!pz1, '⑦ 指定的业务经理 FAKE_Js 也提一张　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qCustBook', customerKey: CK(CZ) });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)), '⑦ 提过单的 FAKE_Js2 读不到全账（qCustBook）　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qCustBookOf', ownerUnit: JC, customerName: CZ });
  ok2(r.ok === false && /不是你的客户/.test(msg(r)) && !(r.data && r.data.prepay), '⑦ 提过单的 FAKE_Js2 读不到全账（qCustBookOf）　' + msg(r));
  r = await call('FAKE_Js2', { action: 'qCustBooks' });
  ok2(r.ok === true && !(r.data.rows || []).some(x => x.customerKey === CK(CZ)), '⑦ 提过单的 FAKE_Js2 名单里没有它');
  const code2 = String(planOf(pz2).schemeCode || planOf(pz2).code || pz2), code1 = String(planOf(pz1).schemeCode || planOf(pz1).code || pz1);
  r = await call('FAKE_Js', { action: 'qCustBook', customerKey: CK(CZ) });
  const d7 = r.data || {}, it7 = d7.items || [];
  ok2(r.ok === true && d7.prepay && d7.prepay.occFen === F(3) && d7.prepay.paidFen === F(10) + 300, '⑦ 指定的业务经理看额度、已占用按客户全额（占用 ' + F(3) + '＝本人 2 吨＋他人 1 吨）　' + msg(r));
  ok2(it7.length === 2 && it7.some(x => x.planId === String(pz1) && x.code === code1) && !it7.some(x => x.planId === String(pz2)), '⑦ 明细只列本人计划，他人计划不出现');
  const ot7 = it7.filter(x => x.other);
  ok2((d7.pays || []).length > 0 && !(d7.pays || []).some(x => x.byName !== undefined) && JSON.stringify(d7.pays).indexOf('FAKE_') < 0, '⑦ 业务经理看详情，打款记录不带记账人姓名');
  ok2(ot7.length === 1 && ot7[0].code === '其他占用' && ot7[0].occFen === F(1) && ot7[0].amountFen === F(1), '⑦ 他人计划并成一行「其他占用」只给合计 ' + F(1));
  ok2(JSON.stringify(d7).indexOf(code2) < 0 && JSON.stringify(d7).indexOf('FAKE_Js2') < 0 && JSON.stringify(d7).indexOf(String(pz2)) < 0 && !it7.some(x => x.other && (x.weight || x.sid || x.planId !== 'other')), '⑦ 整包回包不含他人计划号、编号、人');
  r = await call('FAKE_Jb', { action: 'qCustBook', customerKey: CK(CZ) });
  const l7 = (r.data && r.data.items) || [];
  ok2(r.ok === true && l7.length === 2 && l7.some(x => x.planId === String(pz1)) && l7.some(x => x.planId === String(pz2)) && !l7.some(x => x.other || x.sid !== undefined), '⑦ 领导视角不变：两张计划全列、无「其他占用」行');

  // ===== ⑥ 贸易零改动 =====
  n0 = (S.cust_books || []).length + (S.cust_pays || []).length;
  r = await sub('FAKE_sales', 'FAKE_贸易客户', 3, '', { payTerm: 'credit', creditTerms: T1 });
  const pT = planOf(r.data && r.data.id);
  ok2(r.ok === false && !pT && /山晋国贸只能先款后货/.test(msg(r)) && !/可用/.test(msg(r)), '⑥ 自营业务经理提计划（传了赊销）：不过账本闸、服务端硬拒不落计划（问1305-22）　' + msg(r));
  r = await sub('FAKE_sales', 'FAKE_贸易客户', 3, '');
  ok2(r.ok === true, '⑥ 自营不选结算：照旧放行　' + msg(r));
  ok2((S.cust_books || []).length + (S.cust_pays || []).length === n0, '⑥ 自营提计划：不写客户账本');

  // ===== 待裁（只打印）=====
  if (MI < 0) {
    const a = await call('FAKE_boss', { action: 'setCustLimit', ownerUnit: JC, customerName: CN, limitFen: F(10) });
    const b = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CN, amountFen: F(10), reqId: rid() });
    const c = await sub('FAKE_Js', CN, 1, JC, { payTerm: 'cash' });
    console.log('    · 待裁（不断言）全新客户：设额度 ' + msg(a) + '；记打款 ' + msg(b) + '；提预付计划 ' + msg(c));
  }

  if (MI >= 0 || process.env.D5990_ONLY) C.finish(MI >= 0 ? 'd5990〔反证 ' + MUTS[MI][0] + '〕' : 'd5990');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5990_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d5990');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
