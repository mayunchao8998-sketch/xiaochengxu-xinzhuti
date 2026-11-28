// -*- coding: utf-8 -*-
// d7361 · 问1004-39 外部寄存（extconsign）：EXT_CONSIGN_OPEN 没设＝全部入口拒，settle 导入不进 3407 外部名册分支
//   开关语义（先读代码）：api/extconsign.js:98 extOpen()＝process.env.EXT_CONSIGN_OPEN==='1'，没设（undefined）、'0'、''、'true' 都算关；
//        ①api/extconsign.js:105 roster() 关着回 []；②extconsign.js:555-561 包装：除 roster／forget／extGranted／infoByName／consignOwner 外每个导出（21 个页面接口＋planGate）关着回 nope（无权限或不存在）；
//        ③settle/index.js:3407 导入认外部名册先判开关，关着 xr＝空→不进 3408 xoAny 分支，外部全称落到 3412 内部单位校验被拒（「没有这个单位寄存货的导入权限」，占 reqId 之前）
//   lab/load.js:12 在 EXT_CONSIGN_OPEN 为 undefined 时默认设 '1'（开）；本文件载入后 delete 该变量，保证运行时真的「没设」。
//   三本账哨兵：外部货主三家，对接单位分别是 贸易分公司（自营）／集采分公司／物资贸易总部；账单 tonDays、入库单重量、计划重量＝1111.111／7777.777／8888.888，合计 17777.776；
//        货主名、编号、规格、车牌都带 ZZS／ZZJ／ZZH 记号。哨兵必须在「开着」的对照回包里真出现（F），关着时一个都不许出现（A）。
//   断言：A 关着：21 个页面接口×三家参数×全部岗位（运维、杨晓锋 bookAll、公司领导、各单位领导／业务／物采／库管、外部账号、客户、空单位老领导）都拒，回包无哨兵、无外部名；
//          运维、领导、外部账号这些「开着就能过」的岗位回「无权限或不存在」同一句
//        B 写口关着不改库：saveExtConsignor／setExtFeeRate／bindExtUser／genExtFeeBill／issueExtFeeBill／markExtFeePaid／voidExtFeeBill／extApprovePlan／extRejectPlan 前后外部集合、用户档、计划原样
//        C 货源下拉 qPlanSuggest 关着不出外部货主；外部账号 submitPlan(consign) 拒且不落计划
//        D settle shipImport 带外部货主全称：运维、公司领导、贸易物采（对接单位人）、点名授权人、集采／本部物采都拒，不落单、不占 reqId（3407 不进外部名册分支）
//        F 开着的对照（process.env.EXT_CONSIGN_OPEN='1'，同一套数据）：运维名册／账单读口出哨兵、贸易物采 shipImport 外部货主成功落单——证明 A～D 的拒是开关造成的、哨兵确实在被测输出里
//   杨晓锋（bookAll）：外部寄存没有 bookAll 分支（extGranted 看岗位、对接单位、点名授权），开着时按 boss 岗＋orgUnit 判；本件按「关着全拒」同判，开着对照只记信息。
//   反证（D7361_MUT）：M1＝关着阶段把环境变量设成 '1'（用户要求的「lab 里设 true」那条，必须全面变红）；M2＝撤 extconsign.js 包装层（关着不拒）；M3＝撤 roster() 开关；
//        M4＝撤 settle 3407 开关；M5＝M2＋M3；M6＝M3＋M4；M7＝extOpen() 恒真；M8＝撤包装层＋roster＋settle 三处（关着全开）
//   现状（运行确认）：D 现红 2 项＝同一缺陷——点名授权人（unitStockSubmitUnits 含外部全称，如物采「人pn」）关着时 shipImport 外部货主仍成功落单且占 reqId。
//        位置 settle/index.js:3403 okUnits 把 unitStockSubmitUnits 原样并入，3407 关着 xr 为空→走 3412 内部校验 okUnits.indexOf(wantOwner)，外部全称恰在点名清单里＝放行；
//        哨兵：落单的 stockOwner／noticeNo 带外部ZZS货栈（ZZS）。其余入口（A、B、C）关着全拒，无泄露。只记不修。
//   现状／反证结果／疑似／没验到：见交回回执（运行后抄原文）。
'use strict';
const MUT = Number(process.env.D7361_MUT || 0);
const EXT = 'cloudfunctions/api/extconsign.js', SET = 'cloudfunctions/settle/index.js';
const W1 = [EXT, "      ? async function () { return extOpen() ? fn.apply(null, arguments) : { res: nope() }; }\n      : async function () { return extOpen() ? fn.apply(null, arguments) : nope(); };", "      ? async function () { return fn.apply(null, arguments); }\n      : async function () { return fn.apply(null, arguments); };"];
const R1 = [EXT, "    if (!extOpen()) return [];\n    if (ctx && ctx.extRoster)", "    if (ctx && ctx.extRoster)"];
const S1 = [SET, "const xr = process.env.EXT_CONSIGN_OPEN === '1' ? await db.collection('ext_consignors')", "const xr = true ? await db.collection('ext_consignors')"];
const E1 = [EXT, "function extOpen() { return process.env.EXT_CONSIGN_OPEN === '1'; }", "function extOpen() { return true; }"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 2: [W1], 3: [R1], 4: [S1], 5: [W1, R1], 6: [R1, S1], 7: [E1], 8: [W1, R1, S1] }, MUT === 1 ? 0 : MUT);
const { L, S, as, H, J, TOK, SPEC, TRUCK, SENT, TOTAL, NM, seen, ok, finish } = C;
const ZY = '贸易分公司';
const api = L.load('cloudfunctions/api/index.js'), settle = L.load('cloudfunctions/settle/index.js');
function setEnv(open) { if (open) process.env.EXT_CONSIGN_OPEN = '1'; else delete process.env.EXT_CONSIGN_OPEN; }
const js = x => JSON.stringify(x === undefined ? null : x);
const NOPE = '无权限或不存在';
const FAM = [['', ZY, 'ZZS'], [J, J, 'ZZJ'], [H, H, 'ZZH']];   // [stockOwner 键, 对接单位, 记号]
const XN = t => '外部' + t + '货栈', XID = t => 'ext' + t;
const mk = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const BILLID = t => 'efb_' + XID(t) + '_202609_v1';
const FEN = { ZZS: 111111100, ZZJ: 777777700, ZZH: 888888800 };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [mk('a', 'admin'), mk('gl', 'boss', { orgUnit: '公司领导' }), mk('yx', 'boss', { orgUnit: ZY, bookAll: true }), mk('e0', 'boss', { orgUnit: '' }),
    mk('bb', 'boss', { orgUnit: ZY }), mk('bj', 'boss', { orgUnit: J }), mk('bh', 'boss', { orgUnit: H }),
    mk('sb', 'sales', { orgUnit: ZY }), mk('sj', 'sales', { orgUnit: J }), mk('sh', 'sales', { orgUnit: H }),
    mk('pb', 'purchase', { orgUnit: ZY }), mk('pj', 'purchase', { orgUnit: J }), mk('ph', 'purchase', { orgUnit: H }),
    mk('pn', 'purchase', { orgUnit: '电商分公司', unitStockSubmitUnits: [XN('ZZS')] }),
    mk('kb', 'keeper', { orgUnit: ZY }), mk('kj', 'keeper', { orgUnit: J }), mk('kh', 'keeper', { orgUnit: H }), mk('ke', 'keeper', { orgUnit: '' }),
    mk('g', 'guest', { company: '普通客户有限公司', companyKey: 'kG' })];
  FAM.forEach(([ow, host, t]) => {
    S.users.push(mk('ge' + t, 'guest', { company: XN(t) + '有限公司', companyKey: 'k' + t, extConsignor: XID(t), extRole: 'sales' }), mk('gb' + t, 'guest', { company: XN(t) + '有限公司', companyKey: 'k' + t, extConsignor: XID(t), extRole: 'boss' }));
  });
  S.ext_consignors = FAM.map(([ow, host, t]) => ({ _id: XID(t), name: XN(t), short: t, hostUnit: host, status: 'active', rates: [{ from: '2026-09-01', fen: 50 }], rev: 1, logs: [] }));
  S.ext_fee_bills = FAM.map(([ow, host, t]) => ({ _id: BILLID(t), consignorId: XID(t), name: XN(t), hostUnit: host, month: '2026-09', status: 'issued', tonDays: Number(SENT[ow]), amountFen: FEN[t], noRateDays: 0, rev: 2, days: [], rates: [], logs: [] }));
  S.orders = FAM.map(([ow, host, t]) => ({ _id: 'in-' + t, code: 'RK-' + t, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC[ow], weight: Number(SENT[ow]), pieces: 0 }], totalWeight: Number(SENT[ow]), stockOwner: XN(t), orgUnit: host, stockHost: host, truck: TRUCK[ow] }));
  S.plans = FAM.map(([ow, host, t]) => ({ _id: 'pl-' + t, code: 'JH-' + t, status: 'pending_ext', stockOwner: XN(t), stockHost: host, orgUnit: host, rows: [{ spec: SPEC[ow], weight: Number(SENT[ow]) }] }));
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const ACTS = ['qExtConsignors', 'qExtFeeBills', 'qExtFeeBill', 'qExtFeePreview', 'qExtFeeDue', 'qExtBindable', 'qExtBound', 'qExtMine', 'qExtFlows', 'qExtBills', 'qExtBill',
  'saveExtConsignor', 'setExtFeeRate', 'qExtPlans', 'extApprovePlan', 'extRejectPlan', 'bindExtUser', 'genExtFeeBill', 'issueExtFeeBill', 'markExtFeePaid', 'voidExtFeeBill'];
const WRITES = ['saveExtConsignor', 'setExtFeeRate', 'bindExtUser', 'genExtFeeBill', 'issueExtFeeBill', 'markExtFeePaid', 'voidExtFeeBill', 'extApprovePlan', 'extRejectPlan'];
let seq = 0; const rid = () => 'FAKE-d7361-' + String(++seq).padStart(10, '0');
const argsOf = (a, t, ow, host) => Object.assign({ reqId: rid() }, ({ qExtFeeBill: { id: BILLID(t) }, qExtBill: { id: BILLID(t) }, saveExtConsignor: { name: '新货栈' + t, hostUnit: host },
  setExtFeeRate: { id: XID(t), from: '2026-10-01', yuan: 1, rev: 1 }, bindExtUser: { userId: 'u-ge' + t, consignorId: XID(t), extRole: 'sales' }, genExtFeeBill: { consignorId: XID(t), month: '2026-09' },
  issueExtFeeBill: { id: BILLID(t), rev: 2 }, markExtFeePaid: { id: BILLID(t), rev: 2 }, voidExtFeeBill: { id: BILLID(t), rev: 2, reason: '演练' }, extApprovePlan: { planId: 'pl-' + t }, extRejectPlan: { planId: 'pl-' + t, reason: '演练' },
  qExtFeePreview: { consignorId: XID(t), month: '2026-09' }, qExtBound: { consignorId: XID(t) }, qExtFeeBills: { consignorId: XID(t) }, qExtFeeDue: { consignorId: XID(t) }, qExtPlans: {} })[a] || {});
async function call(oid, a, extra) { as(oid); try { return await api.main(Object.assign({ action: a }, extra || {})); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
const ID = {};
(async function () {
  console.log('\n【d7361】问1004-39 外部寄存 EXT_CONSIGN_OPEN 没设＝全拒' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  const ids = S.users.map(u => u._openid);
  S.users.forEach(u => { ID[u._openid] = (u.name || u._id) + '(' + u.role + (u.orgUnit ? '/' + u.orgUnit : '') + (u.extConsignor ? '/外部' + u.extRole : '') + ')'; });
  const LEAK = t => seen(t).concat(/外部ZZ|extZZ|efb_ext|pl-ZZ|RK-ZZ/.test(t) ? ['外部名／编号'] : []);
  const PRINC = new Set(['o-a', 'o-gl', 'o-yx', 'o-bb', 'o-bj', 'o-bh', 'o-geZZS', 'o-gbZZS', 'o-geZZJ', 'o-gbZZJ', 'o-geZZH', 'o-gbZZH']);
  // ---------- F 开着的对照（先做，证明哨兵确实在被测输出里；然后恢复成没设）----------
  setEnv(true); seed();
  const f1 = await call('o-a', 'qExtConsignors', {});
  ok(f1 && f1.ok && ['外部ZZS货栈', '外部ZZJ货栈', '外部ZZH货栈'].every(n => js(f1).indexOf(n) >= 0), 'F 夹具有效（开着）：运维 qExtConsignors 出三家外部货主（ok=' + (f1 && f1.ok) + '；' + String(f1 && f1.msg).slice(0, 20) + '）');
  const f2 = await call('o-a', 'qExtFeeBills', { consignorId: XID('ZZS') }), f2s = LEAK(js(f2));
  ok(f2 && f2.ok && f2s.length > 0, 'F 夹具有效（开着）：运维 qExtFeeBills 回包里确有本家记号或哨兵（实出 ' + js(f2s) + '）');
  const f3 = await call('o-geZZJ', 'qExtMine', {});
  ok(f3 && f3.ok && LEAK(js(f3)).length > 0, 'F 夹具有效（开着）：集采外部账号 qExtMine 出本家（ok=' + (f3 && f3.ok) + '；出 ' + js(LEAK(js(f3))) + '）');
  const imp = async (oid, owner, tk) => { as(oid); const n0 = S.orders.length; const r = await settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [{ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: '晋A2' + String(1000 + (++seq)), contractNo: '', handler: '', recvAddr: '', shipTime: '' }], reqId: rid(), stockOwner: owner }); return { r, n: S.orders.length - n0 }; };
  const fi = await imp('o-pb', XN('ZZS'), 'FH-D7361-F1');
  ok(fi.r && fi.r.ok && fi.n === 1, 'F 夹具有效（开着）：贸易物采 shipImport 外部货主 ' + XN('ZZS') + ' 成功落单（settle 3407 名册分支在开着时确实走到；' + js(fi.r).slice(0, 80) + '）');
  const fa = await imp('o-a', XN('ZZJ'), 'FH-D7361-F2');
  ok(fa.r && fa.r.ok && fa.n === 1, 'F 夹具有效（开着）：运维 shipImport 外部货主 ' + XN('ZZJ') + ' 成功落单（' + js(fa.r).slice(0, 80) + '）');
  // ---------- 关着：没设 ----------
  seed(); setEnv(MUT === 1);
  ok((MUT === 1) === (process.env.EXT_CONSIGN_OPEN === '1') && (MUT === 1 || process.env.EXT_CONSIGN_OPEN === undefined), 'E 环境：关着阶段 EXT_CONSIGN_OPEN ' + (MUT === 1 ? "已设为 '1'（反证 M1）" : '确为未设置（undefined）'));
  // A 21 个接口 × 三家参数 × 全部岗位
  let n = 0;
  for (const oid of ids) for (const a of ACTS) for (const [ow, host, t] of FAM) {
    const snap = WRITES.indexOf(a) >= 0 ? js([S.ext_consignors, S.ext_fee_bills, S.users, S.plans]) : null;
    const r = await call(oid, a, argsOf(a, t, ow, host)); n++;
    const lk = LEAK(js(r));
    ok(!(r && r.ok), 'A ' + ID[oid] + ' ' + a + '(' + t + ') 关着应拒（ok=' + (r && r.ok) + ' ' + String(r && (r.msg || r.thrown)).slice(0, 24) + '）');
    ok(!lk.length, 'A ' + ID[oid] + ' ' + a + '(' + t + ') 回包无哨兵、无外部名（漏：' + js(lk) + '）');
    if (PRINC.has(oid) && (!/^o-g[eb]/.test(oid) || ['qExtMine', 'qExtFlows', 'qExtBills', 'qExtBill', 'qExtPlans', 'extApprovePlan', 'extRejectPlan'].indexOf(a) >= 0)) ok(r && r.msg === NOPE, 'A ' + ID[oid] + ' ' + a + '(' + t + ') 回「' + NOPE + '」同一句（实回 ' + String(r && (r.msg || r.thrown)).slice(0, 24) + '）');
    if (snap) ok(js([S.ext_consignors, S.ext_fee_bills, S.users, S.plans]) === snap, 'B ' + ID[oid] + ' ' + a + '(' + t + ') 关着不改库（外部集合、用户档、计划原样）');
  }
  ok(n === ids.length * ACTS.length * 3, 'A 扫描了 ' + n + ' 个调用（' + ids.length + ' 岗位 × ' + ACTS.length + ' 接口 × 3 家）');
  // C 货源下拉与外部账号提计划
  for (const oid of ['o-a', 'o-gl', 'o-yx', 'o-bb', 'o-bj', 'o-bh', 'o-sb', 'o-sj', 'o-sh', 'o-pb', 'o-pj', 'o-ph']) {
    const r = await call(oid, 'qPlanSuggest', {}), lk = LEAK(js(r));
    ok(!lk.length, 'C ' + ID[oid] + ' qPlanSuggest 货源下拉不出外部货主（漏：' + js(lk) + '；ok=' + (r && r.ok) + '）');
  }
  for (const [ow, host, t] of FAM) {
    const n0 = S.plans.length, r = await call('o-ge' + t, 'submitPlan', { consign: true, salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', deliveryDate: '2026-11-02', driverName: '司机', driverPhone: '13800000000', truckNo: '晋A21234', rows: [{ cat: '螺纹钢', spec: SPEC[ow], weight: 1, quotePrice: 3300 }], reqId: rid() });
    ok(!(r && r.ok) && S.plans.length === n0, 'C ' + XN(t) + ' 外部账号 submitPlan(consign) 关着被拒且不落计划（ok=' + (r && r.ok) + ' ' + String(r && (r.msg || r.thrown)).slice(0, 24) + '）');
  }
  // D settle shipImport 带外部货主：全拒、不落单、不占 reqId
  seed(); setEnv(MUT === 1);
  for (const oid of ['o-a', 'o-gl', 'o-yx', 'o-pb', 'o-pj', 'o-ph', 'o-pn', 'o-kb', 'o-bb']) for (const [ow, host, t] of FAM) {
    const n0 = S.orders.length, q0 = S.reqResults.length + S.requests.length, r = await imp(oid, XN(t), 'FH-D7361-D' + (++seq)).catch(e => ({ r: { ok: false, msg: String(e.message) }, n: 0 }));
    ok(!(r.r && r.r.ok) && S.orders.length === n0, 'D ' + ID[oid] + ' shipImport 外部货主 ' + XN(t) + ' 关着被拒且不落单（' + js(r.r).slice(0, 60) + '）');
    ok(S.reqResults.length + S.requests.length === q0, 'D ' + ID[oid] + ' shipImport 外部货主 ' + XN(t) + ' 关着不占 reqId（权限在占编号之前判）');
    ok(!LEAK(js(r.r)).length, 'D ' + ID[oid] + ' shipImport 回包无外部名／哨兵');
  }
  // 运维、领导、点名授权人回话要落在 settle 的授权拒绝句（证明走的是 3412 内部单位校验，而不是别处拒的）
  { const r = await imp('o-a', XN('ZZS'), 'FH-D7361-D-A'); ok(r.r && r.r.msg === '没有这个单位寄存货的导入权限', 'D 运维 shipImport 外部货主：回「没有这个单位寄存货的导入权限」（走 3412 内部单位校验，非别处拒；实回 ' + js(r.r).slice(0, 60) + '）'); }
  console.log('  ℹ 杨晓锋(bookAll)：外部寄存无 bookAll 分支，开着时按 boss 岗＋orgUnit（贸易分公司）判 full；关着同全拒（A、B、D 已含）。');
  console.log('  ℹ 退回环境：关着阶段结束时 EXT_CONSIGN_OPEN＝' + js(process.env.EXT_CONSIGN_OPEN));
  finish('d7361');
})();
