'use strict';
// -*- coding: utf-8 -*-
// d3995 · 内部寄存货整链（审核 10-31 裁 3）：本部、集采各走一遍同一条链，每环有撤修必红
//   链：导入发货表（入库）→ 提计划（货源只能本单位）→ 本单位领导审批（批完只占用，闻喜库填完才核减，问363）→ 闻喜库拍四张、填数 →
//       库管确认，出库按填数折算吨 → 对账导出 → 库存页、流水、看板读同一口径同一吨数
//   本部、集采都带钱（问449；问1184-03 起按单位去钱整套已删）：两家每一环回包不被去钱、看板不带 noMoney、对账导出金额列照留。
//   两家互看拒；自营不混入（自营账吨数前后相等，公司领导不点名只见自营）。
//   闻喜库端一字不改：本演练只调 uploadWenxiBill，不碰 pages/wxtask；d869 另跑。
//   反证：本文件按 MUTS 逐条把云函数源码里对应一行换掉再整条链重跑，必须红（退出码 1）。
//   没覆盖：「审批前不核减」没有单独反证（核减＝批准时建出库单，M6 撤掉建单即红）；前端渲染不碰。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3995_internal_consign_full_chain.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';   // 对账读文件的目录闸要认得到环境
const cp = require('child_process');
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');

// ── 反证表：[编号, 文件, 原文, 换成] ──
const MUTS = [
  ['M1 导入货源不强制本单位', 'settle', "!== String(me0.orgUnit)) return { ok: false", "!== String(event.stockOwner || '').trim()) return { ok: false", [{ from: "String(event.stockOwner || '').trim() !== String(me.orgUnit)) return { ok: false", to: "false) return { ok: false" }]],
  ['M2 提计划货源不强制本单位', 'api', 'stockOwner !== csuP', 'false'],
  ['M3 货源名单不收窄', 'api', "if (csu) return [{ name: csu, label: csu + '寄存', kind: 'internal' }];", "if (false) return [{ name: csu, label: csu + '寄存', kind: 'internal' }];"],
  ['M4 读口不按货主单位收窄', 'api', "return !c || String((d && d.stockOwner) || '') === c;", 'return true;', [{ from: 'if (OU.isConsignUnit(u)) return so !== u;', to: 'if (OU.isConsignUnit(u)) return false;' }]],   // 库管另有 keeperBookDenied 同挡，两层一起撤才看得出读口收窄
  ['M6 批准不建出库单（不核减）', 'api', 'const r = await db.collection(ORDERS).add({ data: newRev(withKeys(od)) });', "const r = { _id: 'MUT_NOORDER' };"],
  ['M7 出库不按闻喜库填数折算', 'api', 'const w = Number((pc * (planW / planPc)).toFixed(3));', 'const w = Number(planW.toFixed(3));'],
  ['M9 手工出库放行（自营混入口）', 'api', "if (mode !== 'in' && !hold && consignUnitOf(me)) return fail(", 'if (false) return fail(']
];
const MI = process.env.D3995_MUT === undefined ? -1 : Number(process.env.D3995_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }].concat(MUTS[MI][4] || []) : [];
const api = L.load('cloudfunctions/api/index.js', { replace: repl('api') });
const settle = L.load('cloudfunctions/settle/index.js', { replace: repl('settle') });
const call = async (who, ev) => { as(who); return api.main(ev); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const row = (tk, truck, w, pcs) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: pcs, weight: w, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
let seq = 0;
async function sub(who, w, pcs, owner, price) {
  const ev = Object.assign({ action: 'submitPlan', payTerm: 'cash', salesManager: C.NAME_OF[who], customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市',
    trucks: [{ truckNo: 'FAKE_车P' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: w, quotePrice: price === undefined ? 3300 : price }] }] },
    owner === undefined ? {} : { stockOwner: owner });
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
const specOf = r => ((r && r.data && r.data.specAgg) || []).find(a => a._id === SPEC) || { inW: 0, outW: 0 };
const flowRows = r => (r && r.data && (r.data.rows || r.data.list)) || (r && r.data) || [];

(async () => {
  console.log('\n【d3995】内部寄存货整链' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  const UNITS = [
    { key: 'BB', unit: BB, nm: '本部', money: true, inTons: 30, planW: 4, planP: 2, price: 3300 },
    { key: 'JC', unit: JC, nm: '集采', money: true, inTons: 20, planW: 4, planP: 2, price: 3300 }
  ];
  seed(function (X) {
    X.orders = [{ _id: 'SELF-IN', code: 'RK-SELF', mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_自营车', party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 10, pieces: 5, settled: true, costPrice: 3000, costAmount: 30000 }], totalWeight: 10, totalCost: 30000 }];
    let i = 0;
    for (const u of UNITS) for (const [suf, role] of [['s', 'sales'], ['p', 'purchase'], ['k', 'keeper'], ['b', 'boss']]) {
      const oid = 'FAKE_' + u.key + suf;
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: u.unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 问698／703（客户名下闸）：本部、集采有付款方式，业务经理只能给「客户档里指定给他本人」的客户提计划，且先款后货要有预付款；夹具各补一条客户档＋100 万预付
    for (const u of UNITS) {
      const ck = require('../cloudfunctions/api/arcalc.js').ckNorm('FAKE_客户甲有限公司');
      X.cust_books = (X.cust_books || []).concat([{ _id: 'CB_D3995_' + u.key, ownerUnit: u.unit, customerKey: ck, customerName: 'FAKE_客户甲有限公司', mgrOpenid: 'FAKE_' + u.key + 's', limitFen: 0 }]);
      X.cust_pays = (X.cust_pays || []).concat([{ _id: 'CP_D3995_' + u.key, ownerUnit: u.unit, customerKey: ck, customerName: 'FAKE_客户甲有限公司', amountFen: 100000000, payDate: '2026-10-01', voucherNo: 'FAKE_凭证' + u.key, byName: 'FAKE' }]);
    }
    // 自营对照：贸易分公司业务经理
    X.users.push({ _id: 'U_FAKE_TRs', _openid: 'FAKE_TRs', name: 'FAKE_人79', role: 'sales', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: TRADE });
    C.ROLE_OF['FAKE_TRs'] = 'sales'; C.NAME_OF['FAKE_TRs'] = 'FAKE_人79';
  });
  sentReset();
  const selfSnap = async () => { const x = await call('FAKE_boss', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }); const a = specOf(x); return JSON.stringify([r3(a.inW), r3(a.outW)]); };
  const selfBefore = await selfSnap();
  const res = {};   // 每家链上的关键量，最后互比

  for (const u of UNITS) {
    const N = u.nm, who = s => 'FAKE_' + u.key + s;
    console.log('\n── ' + N + '链 ──');
    // ① 入库：导入发货表，货源只能本单位
    let r = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D3995-' + u.key + '0', 'FAKE_车' + u.key + '0', 1, 1)] });
    ok(r.ok === false && /本单位/.test(msg(r)), N + ' ①入库 导入不选货源（会落自营）：拒　' + msg(r));
    const other = u.key === 'BB' ? JC : BB;
    r = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: other, rows: [row('FH-D3995-' + u.key + '0', 'FAKE_车' + u.key + '0', 1, 1)] });
    ok(r.ok === false, N + ' ①入库 导入选别家货源：拒　' + msg(r));
    ok(!S.orders.some(o => o.ticketNo === 'FH-D3995-' + u.key + '0'), N + ' ①入库 两次被拒后库里没有这张入库单');
    r = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: u.unit, rows: [row('FH-D3995-' + u.key + '1', 'FAKE_车' + u.key + '1', u.inTons, 8)] });
    ok(r.ok === true, N + ' ①入库 导入选本单位 ' + u.inTons + ' 吨：成功　' + msg(r));
    const inO = S.orders.find(o => o.ticketNo === 'FH-D3995-' + u.key + '1');
    ok(inO && inO.stockOwner === u.unit, N + ' ①入库 入库单货主＝' + u.unit);

    // ② 提计划：货源只能本单位
    r = await call(who('s'), { action: 'qPlanSuggest', ownersOnly: true });
    const names = ((r.data && r.data.stockOwners) || []).map(x => x.name);
    ok(r.ok && names.length === 1 && names[0] === u.unit, N + ' ②提计划 货源名单只剩本单位（实际 ' + JSON.stringify(names) + '）');
    r = await sub(who('s'), u.planW, u.planP);
    ok(r.ok === false && /本单位/.test(msg(r)), N + ' ②提计划 不选货源（会落自营）：拒　' + msg(r));
    r = await sub(who('s'), u.planW, u.planP, other);
    ok(r.ok === false, N + ' ②提计划 选别家货源：拒　' + msg(r));
    r = await sub('FAKE_TRs', u.planW, u.planP, u.unit);
    ok(r.ok === false, N + ' ②提计划 贸易分公司业务经理选' + N + '货源：拒　' + msg(r));
    const outBefore = r3(specOf(await call(who('k'), { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).outW);
    r = await sub(who('s'), u.planW, u.planP, u.unit, u.price);
    ok(r.ok === true, N + ' ②提计划 选本单位：成功　' + msg(r));
    const pid = r.data && r.data.id;
    const plan = S.plans.find(p => String(p._id) === String(pid));
    ok(plan && plan.stockOwner === u.unit, N + ' ②提计划 计划货主＝' + u.unit);
    ok(/"quotePrice":3300/.test(JSON.stringify(plan)), N + ' ②提计划 计划单价 3300 照留（两家都带钱）');

    // ③ 审批：批完才核减
    ok(r3(specOf(await call(who('k'), { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).outW) === outBefore, N + ' ③审批 批前出库吨不变（未批的计划不核减）');
    r = await call('FAKE_' + (u.key === 'BB' ? 'JCb' : 'BBb'), { action: 'reviewPlan', id: pid, pass: true });
    ok(r.ok === false, N + ' ③审批 对家领导审批本家计划：拒　' + msg(r));
    r = await call(who('b'), { action: 'reviewPlan', id: pid, pass: true });
    ok(r.ok === true, N + ' ③审批 本单位领导批准　' + msg(r));
    const oid = (r.data && (r.data.orderId || (r.data.orderIds || [])[0])) || (S.plans.find(p => String(p._id) === String(pid)) || {}).orderId;
    const ord = () => S.orders.find(o => String(o._id) === String(oid));
    ok(ord() && ord().stockOwner === u.unit && ord().mode === 'out', N + ' ③审批 批准建出库单、货主＝' + u.unit);
    // 问363（用户 11-01「包括出库最后必须以闻喜库为准」）：批准只占用、不核减；闻喜库填完才核减（④⑤⑥ 再验按填数）。旧「批准即核减」判据按用户新令改成「批准不核减」
    ok(r3(specOf(await call(who('k'), { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).outW - outBefore) === 0, N + ' ③审批 批准只占用、不核减：闻喜库没填前出库增量＝0');

    // ④ 闻喜库：拍四张、填数（闻喜库端一字不改，只调它既有的接口）
    r = await call(who('k'), { action: 'markPlanExported', id: oid });
    ok(r.ok === true, N + ' ④闻喜库 库管导出　' + msg(r));
    r = await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: oid, truck: ord().truck, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 1 }] });
    ok(r.ok === true, N + ' ④闻喜库 拍四张、填 1 件　' + msg(r));

    // ⑤ 库管确认：出库按填数折算吨
    r = await call(who('k'), { action: 'keeperConfirmBill', id: oid });
    ok(r.ok === true && ord().wxStatus === 'done', N + ' ⑤确认 库管确认实发　' + msg(r));
    const wOut = r3((ord().items || []).reduce((a, x) => a + Number(x.weight || 0), 0));
    ok(wOut > 0 && wOut < u.planW, N + ' ⑤确认 出库吨按闻喜库填数折算，小于计划 ' + u.planW + ' 吨（实际 ' + wOut + '）');
    res[u.key] = { wOut, inTons: u.inTons, code: ord().code, sale: ord().saleCode || ord().code, oid };

    // ⑥ 库存页、流水、看板同口径同吨数
    const sk = specOf(await call(who('k'), { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }));
    ok(r3(sk.outW - outBefore) === wOut && r3(sk.inW) === u.inTons, N + ' ⑥读口 库存页：入库 ' + u.inTons + '、出库增量＝填数折算 ' + wOut + '（实际 入 ' + r3(sk.inW) + '、出增量 ' + r3(sk.outW - outBefore) + '）');
    const rf = await call(who('b'), { action: 'qFlow', start: '2026-10-01', end: '2026-12-31' });
    const fr = flowRows(rf);
    const fOut = r3(fr.filter(o => o.mode === 'out' && !o.voided).reduce((a, o) => a + Number(o.totalWeight || (o.items || []).reduce((x, y) => x + Number(y.weight || 0), 0)), 0));
    const fIn = r3(fr.filter(o => o.mode === 'in').reduce((a, o) => a + Number(o.totalWeight || 0), 0));
    ok(fr.length > 0 && fr.every(o => o.stockOwner === u.unit) && fOut === r3(sk.outW) && fIn === u.inTons, N + ' ⑥读口 流水：只有本单位，出库合计＝库存页出库 ' + r3(sk.outW) + '、入库合计＝' + u.inTons + '（实际 出 ' + fOut + '、入 ' + fIn + '）');
    const rb = await call(who('b'), { action: 'qBoot' });
    const sb = specOf({ data: rb.data && rb.data.stock });
    // 2026-11-01 问361（时钟漂移，只收严）：分公司口径每月 1～7 日看上月末快照（ucMonthAsOf），今天的出库单不在快照里；
    //   故 1～7 日看板与「整年区间库存页」本就不能逐吨相等。收严做法：8 日起原判据照旧；任何日期都另加「看板库存模块＝同一人不带区间的库存页」逐吨相等。
    const skD = specOf(await call(who('b'), { action: 'qStock' }));
    const dayNo = Number(new Date(Date.now() + 8 * 3600e3).toISOString().slice(8, 10));
    ok(rb.ok && r3(sb.inW) === r3(skD.inW) && r3(sb.outW) === r3(skD.outW) && (dayNo <= 7 || (r3(sb.inW) === r3(sk.inW) && r3(sb.outW) === r3(sk.outW))), N + ' ⑥读口 看板库存模块：入 ' + r3(sb.inW) + '、出 ' + r3(sb.outW) + ' 与库存页一致（同口径 入 ' + r3(skD.inW) + '、出 ' + r3(skD.outW) + '）');
    ok(rb.data.noMoney !== true, N + ' ⑥读口 ' + N + '看板不带 noMoney（两家都留钱）');
    const rd = await call(who('s'), { action: 'qOrderDoc', id: oid });
    ok(rd.ok === true, N + ' ⑥读口 本单位业务经理读本单位出库单详情　' + msg(rd));
    const rp = await call(who('b'), { action: 'qPlanDoc', id: pid });
    ok(rp.ok === true, N + ' ⑥读口 本单位领导读本单位计划详情　' + msg(rp));
    const ro = await call(who('s'), { action: 'qOrders' });
    ok(ro.ok && ro.data.length > 0 && ro.data.every(o => o.stockOwner === u.unit), N + ' ⑥读口 单据列表只有本单位寄存单（自营 0 行）');

    // ⑦ 对账：库管 warehouseRecon（台账表里放本单位出库车、别家出库车、自营入库车各一，系统只对本单位）
    const XL = require('xlsx-js-style');
    const mk = (o, tr) => [1, '2026-10-13', tr, '螺纹钢', '16*12', 1, 1, 3456, ''];
    const head = ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '单价', '备注'];
    const wsO = XL.utils.aoa_to_sheet([['山晋'], head, mk(0, ord().truck), mk(0, 'FAKE_台账独有' + u.key)]);
    const wsI = XL.utils.aoa_to_sheet([['山晋'], head, mk(0, inO.truck)]);
    const wbk = XL.utils.book_new(); XL.utils.book_append_sheet(wbk, wsO, '出库明细'); XL.utils.book_append_sheet(wbk, wsI, '入库明细');
    const buf = XL.write(wbk, { type: 'buffer', bookType: 'xlsx' });
    const d0 = C.stub.downloadFile; C.stub.downloadFile = async function () { return { fileContent: buf }; };
    r = await st(who('k'), { action: 'warehouseRecon', fileID: 'cloud://labenv.lab/ship/d3995.xlsx' });
    C.stub.downloadFile = d0;
    const js = JSON.stringify(r || {});
    ok(r.ok === true && js.indexOf('FAKE_台账独有' + u.key) >= 0, N + ' ⑦对账 库管对账：台账独有车被对出差异　' + msg(r));
    ok(js.indexOf('RK-SELF') < 0 && js.indexOf('FAKE_自营车') < 0 && js.indexOf(u.key === 'BB' ? 'FAKE_车JC1' : 'FAKE_车BB1') < 0, N + ' ⑦对账 库管对账：不含自营单与别家单');
  }

  // ⑧ 互看拒、自营不混入
  console.log('\n── 互看与自营 ──');
  for (const [a, b] of [['BB', 'JC'], ['JC', 'BB']]) {
    const A = UNITS.find(x => x.key === a), B = UNITS.find(x => x.key === b);
    const viewer = 'FAKE_' + a + 'b', vk = 'FAKE_' + a + 'k';
    let r = await call(viewer, { action: 'qOrderDoc', id: res[b].oid });
    ok(r.ok === false, A.nm + '领导读' + B.nm + '出库单详情：拒　' + msg(r));
    r = await call(vk, { action: 'qOrderDoc', id: res[b].oid });
    ok(r.ok === false, A.nm + '库管读' + B.nm + '出库单详情：拒　' + msg(r));
    const bPlan = S.plans.find(p => p.stockOwner === B.unit);
    r = await call(viewer, { action: 'qPlanDoc', id: String(bPlan._id) });
    ok(r.ok === false, A.nm + '领导读' + B.nm + '计划详情：拒　' + msg(r));
    r = await call(viewer, { action: 'qFlow', ids: [res[b].oid] });
    ok(r.ok && flowRows(r).length === 0, A.nm + '领导按 ids 点名' + B.nm + '的单：一行不回');
    r = await call(viewer, { action: 'qFlow', start: '2026-10-01', end: '2026-12-31' });
    ok(!JSON.stringify(r || {}).includes(res[b].code), A.nm + '领导流水不含' + B.nm + '的出库单号 ' + res[b].code);
    r = await call(viewer, { action: 'qPlans' });
    ok(r.ok && (r.data || []).every(p => p.stockOwner === A.unit), A.nm + '领导计划列表只有本单位');
    r = await call(vk, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
    ok(r3(specOf(r).inW) === A.inTons, A.nm + '库管库存页入库＝' + A.inTons + '（不含' + B.nm + '的 ' + B.inTons + '、自营 10）');
  }
  let r = await call('FAKE_boss', { action: 'qOrders' });
  ok(r.ok && r.data.every(o => !o.stockOwner), '公司领导不点名：仍只有自营，两家寄存单一张不混入');
  ok(await selfSnap() === selfBefore, '两条链走完，自营账入库、出库吨前后相等（' + selfBefore + '）');
  r = await call('FAKE_BBs', { action: 'addOrder', order: { mode: 'out', date: '2026-10-13', truck: 'FAKE_车手工', party: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', items: [{ spec: SPEC, weight: 1, pieces: 1, salePrice: 3500 }] } });
  ok(r.ok === false && /本单位寄存/.test(msg(r)), '本部业务经理手工出库（会落自营）：因货源闸拒　' + msg(r));
  r = await call('FAKE_JCs', { action: 'addOrder', order: { mode: 'out', date: '2026-10-13', truck: 'FAKE_车手工', party: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', items: [{ spec: SPEC, weight: 1, pieces: 1, salePrice: 3500 }] } });
  ok(r.ok === false && /本单位寄存/.test(msg(r)), '集采业务经理手工出库（会落自营）：因货源闸拒　' + msg(r));
  ok(!S.orders.some(o => o.truck === 'FAKE_车手工'), '两次手工出库被拒后库里没有这张单');

  // ⑨ 对账导出（export 桩）：本部金额列照留、集采没有金额列，各只含本单位单据
  console.log('\n── 对账导出 ──');
  const exFn = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: repl('export') });
  const XLSX = require('xlsx-js-style');
  const files = {};
  C.stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  const rdx = async who => {
    as(who);
    const x = await exFn.main({ type: 'unitrecon', start: '2026-10-01', end: '2026-12-31' });
    if (!x || !x.ok) return { x, aoa: [] };
    const k = Object.keys(files).find(f => files[f] && f.indexOf(x.fileName) >= 0);
    const wb = XLSX.read(files[k], { type: 'buffer' });
    return { x, aoa: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }) };
  };
  let ex = await rdx('FAKE_BBb');
  let all = JSON.stringify(ex.aoa);
  ok(ex.x.ok === true && /应收|金额/.test(JSON.stringify(ex.aoa.slice(0, 3))), '本部对账导出：成功且金额列照留　' + msg(ex.x));
  ok(all.indexOf(res.BB.sale) >= 0 && all.indexOf(res.JC.sale) < 0 && all.indexOf('CK-SELF') < 0, '本部对账导出：含本部出库单 ' + res.BB.sale + '、不含集采单与自营单');
  ex = await rdx('FAKE_JCb');
  all = JSON.stringify(ex.aoa);
  ok(ex.x.ok === true, '集采对账导出：成功　' + msg(ex.x));
  ok(/应收|金额/.test(JSON.stringify(ex.aoa.slice(0, 3))), '集采对账导出：金额列照留（与本部同一表，问1184-03）');
  ok(all.indexOf(res.JC.sale) >= 0 && all.indexOf(res.BB.sale) < 0 && all.indexOf('CK-SELF') < 0, '集采对账导出：含集采出库单 ' + res.JC.sale + '、不含本部单与自营单');
  const qtyCell = ex.aoa.flat().filter(v => typeof v === 'number' && r3(v) === res.JC.wOut).length;
  ok(qtyCell > 0, '集采对账导出：含闻喜库填数折算吨 ' + res.JC.wOut);

  // ── 反证子进程：整链在改掉一行后必须红 ──
  if (MI < 0 && !process.env.D3995_NO_CHILD) {
    console.log('\n── 撤修必红（' + MUTS.length + ' 条）──');
    for (let i = 0; i < MUTS.length; i++) {
      const rr = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3995_MUT: String(i) }), encoding: 'utf8', timeout: 240000 });
      const reds = (String(rr.stdout || '').match(/❌ /g) || []).length;
      ok(rr.status !== 0 && reds > 0, '反证 ' + MUTS[i][0] + '：整链变红（退出码 ' + rr.status + '，红 ' + reds + ' 处）' + (rr.status === 2 ? '　' + String(rr.stderr || '').split('\n')[0] : ''));
    }
  }
  finish('d3995');
})().catch(e => { console.error(e); process.exit(2); });
