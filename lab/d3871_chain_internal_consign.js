'use strict';
// -*- coding: utf-8 -*-
// d3871 · 内部寄存整链：导入发货表 → 入库确认 → 提计划（选寄存货源）→ 领导审批 → 库管导出 → 闻喜库拍四张填数 → 库管确认 → 出库按闻喜库填的数核减
//   背景：10-14 起内部寄存并入主流程（入库走 settle 的 shipImport 选货源，出库走 api 的 submitPlan 选货源，审批走 reviewPlan，旧 unitstock 新建口已关）。
//   七大步，每步同时核四件：单据状态、寄存池／自营池两个池各自的吨数、提醒收件人、越权岗全拒且库不变。
//   口径：库存在领导审批完才核减；未来单不算在库；一切出库以闻喜库填的数为准；寄存货不占预付额度、不进自营看板。
//   2026-11-01 改判（Fable 裁定，依据问349「运维的一切权限全部要打开」、问353「没有运维不能使用的功能」）：运维自批放行＋留痕，非运维照拦；原问359「必拒」无用户原话。反证见 d5200。
//   闻喜库只收任务、拍四张单据、填数量（本演练不碰 pages/wxtask）。
//   第 7 步运维代做：依赖 10-29 在途改动（unitstock_runtime.js granted 对 admin 放全部单位、settle ADMIN_CONSIGN_UNITS），断言照写，失败标「在途」。
//   反证（改哪行会变红）见每条断言后的〔红〕注记。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3871_chain_internal_consign.js
const C = require('./v15chain');
const { S, ok, call, seed, denyAll, sentReset, sentNew, to, pageOf, pageExists, finish, snap, as, UNIT, OTHER_UNIT } = C;
const settle = C.load('cloudfunctions/settle/index.js');
const P = require('../miniprogram/utils/price.js');
const SPEC = 'Φ16×12000';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const st = async (who, ev) => { as(who); return settle.main(ev); };
const plan = id => S.plans.find(p => String(p._id) === String(id));
const order = id => S.orders.find(o => String(o._id) === String(id));
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
// 池：按货源归属汇总某规格的入减出（单据口径；未作废、业务日不晚于今天）
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
function pool(owner) {
  let w = 0;
  S.orders.filter(o => !o.voided && String(o.stockOwner || '') === owner && String(o.date || '') <= today() && (o.mode === 'in' || o.mode === 'out')).forEach(o => {
    (o.items || []).filter(x => x.spec === SPEC).forEach(x => { w += (o.mode === 'in' ? 1 : -1) * Number(x.weight || 0); });
  });
  return r3(w);
}
// 看板自营池（服务端聚合口径，库管视角）
async function selfNet() {
  const r = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
  const x = ((r.data && r.data.specAgg) || []).find(a => a._id === SPEC) || { inW: 0, outW: 0 };
  return { inW: r3(x.inW), outW: r3(x.outW), net: r3(x.inW - x.outW) };
}
const row = (tk, truck, w, pcs, date) => ({ ticketNo: tk, date: date || '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: pcs, weight: w, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const imp = (who, rows, owner) => st(who, Object.assign({ action: 'shipImport', warehouse: '闻喜承岳库', rows }, owner === undefined ? {} : { stockOwner: owner }));
// 提计划：2 吨一件，pcs 件；货源 owner（undefined＝不传）
async function sub(who, w, pcs, owner, extra) {
  const ev = Object.assign({ action: 'submitPlan', salesManager: C.NAME_OF[who === 'FAKE_Ss' ? 'FAKE_Ss' : 'FAKE_sales'], customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市', trucks: [{ truckNo: 'FAKE_车' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: w, quotePrice: 3300 }] }] },
    owner === undefined ? {} : { stockOwner: owner }, owner === UNIT ? { payTerm: 'cash' } : {}, who === 'FAKE_admin' ? { salesUid: 'U_FAKE_sales' } : {}, extra || {});   // 问217-1：运维代录必须选业务经理
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
const innerGate = async function (action, who, ev, regex, label) {
  const RULES = require('../cloudfunctions/api/permtable.js').RULES;
  const idx = RULES.map((r, i) => r.action === action ? i : -1).filter(i => i >= 0);
  const kept = idx.map(i => RULES[i]);
  for (let k = idx.length - 1; k >= 0; k--) RULES.splice(idx[k], 1);
  const bads = [];
  try {
    for (const oid of who) {
      const before = snap();
      const r = await call(oid, ev);
      if (!(r && r.ok === false && regex.test(r.msg || ''))) bads.push(oid + ' 回「' + msg(r) + '」');
      else if (snap() !== before) bads.push(oid + ' 被拒但库变了');
    }
  } finally { idx.forEach((i, k) => RULES.splice(i, 0, kept[k])); }
  return ok(idx.length > 0 && !bads.length, label + '（摘掉权限表行后直达函数内层）' + (bads.length ? '　' + bads.join('、') : ''));
};

(async () => {
  console.log('\n【d3871】内部寄存整链（寄存单位＝' + UNIT + '，别单位＝' + OTHER_UNIT + '）');
  // 底库：自营只放 10 吨（本规格），不用 SEED-IN 那张 99999 吨，池子数才看得清；本单位／别单位物采另加
  seed(function (X) {
    X.orders = [{ _id: 'SELF-IN', code: 'RK-SELF', mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_自营车', party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 10, pieces: 5, settled: true, costPrice: 3000, costAmount: 30000 }], totalWeight: 10, totalCost: 30000 }];
    const mk = (oid, role, unit, i) => Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + i, role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit });
    X.users.push(mk('FAKE_purchaseU', 'purchase', UNIT, 21), mk('FAKE_purchaseX', 'purchase', OTHER_UNIT, 22), mk('FAKE_bossNoUnit', 'boss', '', 23), mk('FAKE_Ss', 'sales', '贸易分公司', 24));   // 问1081-39：共用夹具 FAKE_sales／purchaseU 已是集采，自营那几步另设贸易分公司业务经理 FAKE_Ss、自营导入改用 FAKE_purchase
    // 问1081-39：共用夹具给 FAKE_purchase 补了集采、本部的读写授权；本演练里它要扮「总部物采（未授权）」，所以在自己的底库里把授权摘回去，断言不放宽
    X.users.filter(u => u._openid === 'FAKE_purchase').forEach(u => { delete u.unitStockReadUnits; delete u.unitStockSubmitUnits; });
    // 问597／问501：集采提计划要过客户账本闸与结算方式——夹具里给客户甲足额额度和预付打款，本演练测的是寄存整链不是账本（账本另有 d599x），闸本身照走
    X.cust_books = (X.cust_books || []).concat([{ _id: 'cb_d3871', ownerUnit: UNIT, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: 'FAKE_sales' }]);
    X.cust_pays = (X.cust_pays || []).concat([{ _id: 'cp_d3871', ownerUnit: UNIT, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd3871' }]);
    ['FAKE_purchaseU', 'FAKE_purchaseX', 'FAKE_bossNoUnit', 'FAKE_Ss'].forEach((o, i) => { C.ROLE_OF[o] = i === 2 ? 'boss' : i === 3 ? 'sales' : 'purchase'; C.NAME_OF[o] = 'FAKE_人' + (21 + i); });
  });
  sentReset();
  const fundBefore = P.fundUsed(S.orders, S.prices);
  ok(selfNetSync() === 10 && pool(UNIT) === 0, '起点：自营 10 吨、' + UNIT + '寄存 0 吨');
  function selfNetSync() { return pool(''); }

  // ── 第 1 步：入库 ─────────────────────────────────────────────
  console.log('\n① 入库：导入发货表选「' + UNIT + '寄存」');
  const impEv = { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D3871-0', 'FAKE_车入0', 1, 1)], stockOwner: UNIT };
  const bads = [];
  for (const oid of ['FAKE_purchaseX', 'FAKE_purchase', 'FAKE_sales', 'FAKE_sales2', 'FAKE_keeper', 'FAKE_boss', 'FAKE_bossU', 'FAKE_bossX', 'FAKE_guest', 'FAKE_wenxi']) {
    const b = snap(); const r = await st(oid, impEv);
    if (r && r.ok === true) bads.push(oid + ' 放行'); else if (snap() !== b) bads.push(oid + ' 被拒但库变了');
  }
  ok(!bads.length && pool(UNIT) === 0, '别单位物采、总部物采（未授权）、业务经理、库管、各领导、客户、闻喜库选该货源导入：全拒且库不动' + (bads.length ? '　' + bads.join('、') : ''));
  // 〔红〕settle/index.js:3023 的 okUnits.indexOf(wantOwner) < 0 若删掉，别单位物采会放行
  let r = await imp('FAKE_purchaseU', [row('FH-D3871-1', 'FAKE_车入1', 20, 8)], UNIT);
  ok(r.ok === true && r.created === 1, '本单位物采导入 20 吨选寄存：成功　' + msg(r));
  const i1 = S.orders.find(o => o.ticketNo === 'FH-D3871-1');
  ok(i1 && i1.stockOwner === UNIT && i1.orgUnit === UNIT && i1.mode === 'in', '入库单 stockOwner＝' + UNIT + '，orgUnit 同，mode in');
  ok(pool(UNIT) === 20 && pool('') === 10, '导入后寄存池 20 吨、自营池仍 10 吨（一吨不动）');
  let sn = await selfNet();
  ok(sn.inW === 10 && sn.net === 10, '看板自营聚合 qStock 入库仍 10 吨，不含寄存（' + JSON.stringify(sn) + '）');
  // 〔红〕api/index.js:17107 的 SA.ownerQ(_, '') 去掉，qStock 入库会变 30
  r = await imp('FAKE_purchase', [row('FH-D3871-2', 'FAKE_车入2', 3, 1)]);
  const i2 = S.orders.find(o => o.ticketNo === 'FH-D3871-2');
  ok(r.ok === true && i2 && !('stockOwner' in i2) && !('orgUnit' in i2), '不选货源＝自营：不写归属字段');
  ok(pool('') === 13 && pool(UNIT) === 20, '自营池 13 吨（10＋3）、寄存池 20 吨');
  // 入库确认：库管核实带凭证 → 物采回填采购结算价
  await denyAll({ action: 'verifyOrder', id: i1._id, photo: 'cloud://env/FAKE_r.jpg' }, ['FAKE_keeper', 'FAKE_admin'], '核实寄存入库单到货');
  r = await call('FAKE_keeper', { action: 'verifyOrder', id: i1._id, photo: 'cloud://env/FAKE_r.jpg' });
  ok(r.ok && order(i1._id).verified === true, '库管带凭证核实寄存入库单：已核实　' + msg(r));
  r = await call('FAKE_purchaseU', { action: 'settleItem', id: i1._id, idx: 0, price: 2900 });
  ok(r.ok && order(i1._id).settleStatus === 'settled', '物采回填寄存入库单采购价：整单已结算　' + msg(r));
  ok(pool(UNIT) === 20 && pool('') === 13, '入库确认后两池吨数不变');
  sn = await selfNet();
  ok(sn.inW === 13, '入库确认后看板自营入库吨 13（只含自营两张）');

  // ── 第 2 步：额度与看板 ───────────────────────────────────────
  console.log('\n② 预付额度与看板：寄存货不占、不进');
  const selfOnly = S.orders.filter(o => !o.stockOwner);
  ok(P.fundUsed(S.orders, S.prices) === P.fundUsed(selfOnly, S.prices) && P.fundUsed(S.orders, S.prices) === fundBefore,
    '寄存入库（含已回填采购价 2900）后 fundUsed 与导入前相同，等于只算自营的账：' + P.fundUsed(S.orders, S.prices));
  // 〔红〕miniprogram/utils/price.js 的 fundUsed 里 if (o.stockOwner) return 删掉，这条会变红
  r = await call('FAKE_boss', { action: 'qOrders' });
  ok(r.ok && r.data.every(o => !o.stockOwner), '单据全量默认只给自营，寄存单不出现');
  // 2026-10-29 Fable 裁 A（第 2、3 点）：运维、公司领导、库管、本单位领导点名本单位寄存货源，都给 1 张 20 吨入库单、带货源字段；
  //   进价：运维、公司领导、本单位领导照给（入库采购价），库管价照旧擦；本单位领导不再被裁成 _trim
  for (const [who, nm, price] of [['FAKE_bossU', '本单位领导', true], ['FAKE_admin', '运维', true], ['FAKE_boss', '公司领导', true], ['FAKE_keeper', '库管', false]]) {
    r = await call(who, { action: 'qOrders', stockOwner: UNIT });
    const d0 = r.ok && r.data[0];
    ok(r.ok && r.data.length === 1 && d0.mode === 'in' && !d0._trim && d0.stockOwner === UNIT && r3(d0.totalWeight) === 20, nm + '点名' + UNIT + '：只给该货源的 1 张 20 吨入库单、带货源字段、不裁（实际 ' + (r.ok ? r.data.length + (d0 && d0._trim ? ' 张且被裁' : ' 张') : msg(r)) + '）');
    const pr = d0 && (d0.items || []).map(x => x.costPrice).join();
    if (price) ok(!!d0 && pr.indexOf('2900') >= 0, nm + '看到入库采购价 2900（实际 ' + pr + '）');
    else ok(!!d0 && pr.indexOf('2900') < 0, nm + '看到的价照旧擦（不含 2900，实际 ' + pr + '）');
  }
  // 别单位领导、别单位物采：仍拒（物采不扩；本单位物采原有读权不变）
  for (const who of ['FAKE_bossX', 'FAKE_purchaseX']) {
    r = await call(who, { action: 'qOrders', stockOwner: UNIT });
    ok(r.ok === false, who + ' 点名' + UNIT + '：拒（' + msg(r) + '）');
  }
  // 别单位领导不点名、看自营入库与本单位寄存入库：仍被裁；本单位领导看自营入库仍被裁
  r = await call('FAKE_bossX', { action: 'qOrders' });
  ok(r.ok && !r.data.some(o => o.stockOwner === UNIT && !o._trim), '别单位领导全量看：本单位寄存入库仍是裁过的（不带货源字段）');
  r = await call('FAKE_bossU', { action: 'qOrders' });
  // 三本账各自隔开（问1004／问1085）：集采领导只看到集采这一本，自营单一张都不下发（不再是「裁过的自营」），本账寄存入库完整、不裁
  ok(r.ok && r.data.length === 1 && r.data[0].ticketNo === 'FH-D3871-1' && r.data[0].stockOwner === UNIT && !r.data[0]._trim && r.data.filter(o => !o.stockOwner).length === 0, '本单位领导全量看：只有集采这一本的 1 张寄存入库、完整不裁，自营单一张不给（实际 ' + (r.ok ? JSON.stringify(r.data.map(o => [o.mode, o.stockOwner || '', !!o._trim])) : msg(r)) + '）');
  // 业务经理（第 4 点）：本单位点名本单位→1 张带进价；别单位仍拒；本单位不点名时自营入库仍 0 张
  r = await call('FAKE_sales', { action: 'qOrders', stockOwner: UNIT });
  ok(r.ok && r.data.length === 1 && r.data[0].stockOwner === UNIT && (r.data[0].items || []).map(x => x.costPrice).join().indexOf('2900') >= 0, '本单位业务经理点名' + UNIT + '：1 张带进价 2900（实际 ' + (r.ok ? r.data.length : msg(r)) + '）');
  r = await call('FAKE_sales', { action: 'qOrders' });
  ok(r.ok && r.data.filter(o => o.mode === 'in' && !o.stockOwner).length === 0 && r.data.filter(o => o.mode === 'in').length === 1 && r.data.every(o => o.stockOwner === UNIT), '本单位业务经理不点名：自营入库仍 0 张，只有本账 1 张寄存入库（问1004 三本账隔开；实际 ' + (r.ok ? JSON.stringify(r.data.map(o => [o.mode, o.stockOwner || ''])) : msg(r)) + '）');
  r = await call('FAKE_sales2', { action: 'qOrders', stockOwner: UNIT });
  ok(r.ok === false, '别单位业务经理点名' + UNIT + '：拒（' + msg(r) + '）');

  // ── 第 3 步：提计划 ──────────────────────────────────────────
  console.log('\n③ 提计划：选寄存货源');
  r = await call('FAKE_sales', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.length === 1 && r.data.stockOwners[0].name === UNIT, '本单位业务经理的货源下拉：只有' + UNIT + '一项、没有自营（问1004 三本账隔开；实际 ' + JSON.stringify(r.ok ? r.data.stockOwners.map(x => x.name) : msg(r)) + '）');
  r = await call('FAKE_sales2', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.every(x => x.name !== UNIT), '别单位业务经理的下拉里没有' + UNIT);
  const pre = snap();
  r = await sub('FAKE_sales', 22, 11, UNIT);
  ok(r.ok === false && /库存|不足|超/.test(msg(r)) && snap() === pre, '寄存池 20 吨，提 22 吨：库存闸拦，库不动　' + msg(r));
  // 〔红〕api/index.js planStockBlockMsg 取 owner 的那一行改回自营池，22 吨会因自营 13 吨不够也拒但原话不同；而 20 吨整提会被误拦
  r = await sub('FAKE_Ss', 12, 6);
  ok(r.ok === true && plan(r.data.id) && !plan(r.data.id).stockOwner, '不选货源提自营 12 吨（自营 13 吨）：成功，计划不带归属　' + msg(r));
  ok(pool(UNIT) === 20, '自营计划待审，不影响寄存池');
  const cs = await call('FAKE_boss', { action: 'reviewPlan', id: r.data.id, pass: false, note: '演练收尾驳回自营探针' });
  ok(cs.ok && plan(r.data.id).status === 'rejected', '驳回这张自营计划，回到干净起点　' + msg(cs));
  const pre2 = snap();
  r = await sub('FAKE_sales2', 2, 1, UNIT);
  ok(r.ok === false && snap() === pre2, '别单位业务经理硬传' + UNIT + '货源：拒，库不动　' + msg(r));
  r = await sub('FAKE_guest', 2, 1, UNIT);
  ok(r.ok === false && snap() === pre2, '客户带货源：拒，库不动　' + msg(r));
  r = await sub('FAKE_sales', 2, 1, UNIT, { mode: 'direct' });
  ok(r.ok === false && snap() === pre2, '直发带货源：拒，库不动　' + msg(r));
  r = await sub('FAKE_sales', 20, 10, UNIT);
  ok(r.ok === true, '寄存池 20 吨整提 20 吨：成功　' + msg(r));
  const pA = r.data && r.data.id;
  ok(plan(pA) && plan(pA).stockOwner === UNIT && plan(pA).status === 'pending', '计划带 stockOwner＝' + UNIT + '，待领导审批');
  ok(pool(UNIT) === 20 && pool('') === 13, '待审时库存不核减：寄存池仍 20 吨、自营池仍 13 吨（pending 不动单据）');
  // 〔红〕提计划时若就建出库单，这条池子会立刻变

  // ── 第 4 步：审批 ───────────────────────────────────────────
  console.log('\n④ 审批');
  let got = sentNew();
  ok(to(got).includes('FAKE_bossU') && !to(got).includes('FAKE_bossX'), '提计划后审批提醒发本单位领导，不发别单位领导（' + to(got).join('、') + '）');
  ok(got.every(x => pageExists(x.arg.page)), '提醒落地页存在');
  await denyAll({ action: 'reviewPlan', id: pA, pass: true }, ['FAKE_boss', 'FAKE_bossU', 'FAKE_admin'], '审批寄存货计划（公司领导、本单位领导、运维）');
  r = await call('FAKE_bossX', { action: 'reviewPlan', id: pA, pass: true });
  ok(r.ok === false && plan(pA).status === 'pending' && pool(UNIT) === 20, '别单位领导批：拒，计划仍待审，池不动　' + msg(r));
  // 〔红〕api/index.js:9254 的 inPlanUnit 判断去掉或 planUnit 不取货主单位，别单位领导会放行
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pA, pass: false });
  ok(r.ok === false && /原因/.test(msg(r)) && plan(pA).status === 'pending', '驳回不写原因：拒　' + msg(r));
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pA, pass: false, note: '演练驳回：货源待核' });
  ok(r.ok && plan(pA).status === 'rejected' && pool(UNIT) === 20, '写原因驳回：rejected，池不动　' + msg(r));
  r = await sub('FAKE_sales', 20, 10, UNIT);
  ok(r.ok === true && plan(r.data.id).status === 'pending', '驳回后可重提（20 吨寄存）：待审　' + msg(r));
  const pB = r.data.id;
  sentNew();
  // 本单位领导批（第一张）
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pB, pass: true });
  ok(r.ok && plan(pB).status === 'approved', '本单位领导批准：approved　' + msg(r));
  const oB = (r.data && (r.data.orderId || (r.data.orderIds || [])[0])) || plan(pB).orderId;
  ok(order(oB) && order(oB).mode === 'out' && order(oB).stockOwner === UNIT, '批准即建出库单，继承 stockOwner＝' + UNIT);
  ok(pool(UNIT) === 0 && pool('') === 13, '批准后寄存池核减到 0 吨、自营池仍 13 吨（占用按货源变，自营不动）');
  sn = await selfNet();
  ok(sn.outW === 0 && sn.net === 13, '看板自营出库仍 0，在库 13（' + JSON.stringify(sn) + '）');
  r = await call('FAKE_boss', { action: 'reviewPlan', id: pB, pass: true });
  ok(r.ok === false && S.orders.filter(o => o.planId === pB || o._id === oB).length === 1, '重复批准拒，不多建出库单');
  // 补货后分三张单：本单位领导、公司领导、运维各走一遍
  r = await imp('FAKE_purchaseU', [row('FH-D3871-3', 'FAKE_车入3', 40, 20)], UNIT);
  ok(r.ok && pool(UNIT) === 40, '再导入 40 吨寄存：寄存池 40 吨　' + msg(r));
  const pC = (await sub('FAKE_sales', 12, 6, UNIT)).data.id;
  const pD = (await sub('FAKE_sales', 10, 5, UNIT)).data.id;
  const pE = (await sub('FAKE_sales', 8, 4, UNIT)).data.id;
  ok(plan(pC) && plan(pD) && plan(pE) && pool(UNIT) === 40, '三张寄存计划都待审（12＋10＋8 吨），池仍 40 吨');
  r = await call('FAKE_boss', { action: 'reviewPlan', id: pC, pass: true });
  ok(r.ok && plan(pC).status === 'approved' && pool(UNIT) === 28, '公司领导批 12 吨：寄存池 28 吨　' + msg(r));
  r = await call('FAKE_admin', { action: 'reviewPlan', id: pD, pass: true });
  ok(r.ok && plan(pD).status === 'approved' && pool(UNIT) === 18, '运维批 10 吨：寄存池 18 吨　' + msg(r) + '　〔在途：admin 的 inPlanUnit〕');
  r = await call('FAKE_bossU', { action: 'reviewPlan', id: pE, pass: true });
  ok(r.ok && plan(pE).status === 'approved' && pool(UNIT) === 10, '本单位领导批 8 吨：寄存池 10 吨　' + msg(r));
  ok(pool('') === 13, '三张批完自营池仍 13 吨');
  let gDrain = 0;
  // 提单人不能自批：业务经理不是领导批不了（拒）；运维自批放行但留痕「运维代办：自批」（问349/353 用户令改判，依据见文件头；11-01 Fable 裁定）
  r = await call('FAKE_sales', { action: 'reviewPlan', id: pA, pass: true });
  ok(r.ok === false && plan(pA).status === 'rejected', '提单人（业务经理）自批：拒　' + msg(r));
  r = await sub('FAKE_admin', 2, 1, UNIT);
  const pG = r.ok && r.data.id;
  ok(!!pG, '运维代提一张寄存计划（用于自批探针）　' + msg(r));
  if (pG) {
    const r2 = await call('FAKE_admin', { action: 'reviewPlan', id: pG, pass: true });
    ok(r2.ok === true && plan(pG).status !== 'pending' && (plan(pG).logs || []).some(g => /^运维代办：自批/.test(String(g.act || ''))), '运维自批放行：运维代提的寄存计划自己批成功、不再 pending、日志留「运维代办：自批」（审批只占用，闻喜库填完才核减）　' + msg(r2));
    gDrain = 2;
  }

  // ── 第 5 步：导出 → 闻喜库 → 库管确认 ─────────────────────────
  console.log('\n⑤ 库管导出、闻喜库拍四张填数、库管确认');
  await denyAll({ action: 'markPlanExported', id: oB }, ['FAKE_keeper', 'FAKE_admin'], '导出寄存货提货申请单');
  r = await call('FAKE_keeper', { action: 'markPlanExported', id: oB });
  ok(r.ok, '库管导出　' + msg(r));
  got = sentNew();
  ok(to(got).includes('FAKE_wenxi') && /wxtask/.test(pageOf(got, 'FAKE_wenxi')), '提醒闻喜库，落地任务页');
  r = await call('FAKE_wenxi', { action: 'qWenxiTasks' });
  ok(r.ok && JSON.stringify(r.data).includes(order(oB).code), '闻喜库任务列表里有这单');
  const up = { action: 'uploadWenxiBill', id: oB, truck: order(oB).truck, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 8 }] };   // 计划 20 吨 10 件，闻喜库填 8 件＝16 吨
  await denyAll(up, ['FAKE_wenxi', 'FAKE_admin'], '上传提货凭证');
  r = await call('FAKE_wenxi', Object.assign({}, up, { tail: [] }));
  ok(!r.ok && /车尾/.test(msg(r)), '少一张照片被拒　' + msg(r));
  r = await call('FAKE_wenxi', up);
  ok(r.ok, '四张齐、填 8 件（计划 10 件）　' + msg(r));
  ok(r3(order(oB).totalWeight) === 16 || r3((order(oB).items || []).reduce((s, x) => s + Number(x.weight || 0), 0)) === 16,
    '出库单吨数按闻喜库填的件折算：计划 20 吨 → 16 吨（' + r3((order(oB).items || []).reduce((s, x) => s + Number(x.weight || 0), 0)) + '）');
  // 〔红〕改了闻喜库折算比例，或出库仍取计划吨，这条红
  await innerGate('keeperConfirmBill', ['FAKE_boss', 'FAKE_bossU', 'FAKE_sales', 'FAKE_purchaseU'], { action: 'keeperConfirmBill', id: oB }, /只有库管/, '确认实发只限库管');
  await denyAll({ action: 'keeperConfirmBill', id: oB }, ['FAKE_keeper', 'FAKE_admin'], '确认实发');
  r = await call('FAKE_keeper', { action: 'keeperConfirmBill', id: oB });
  ok(r.ok && order(oB).wbConfirmed === true && order(oB).wxStatus === 'done', '库管确认：wbConfirmed、done　' + msg(r));
  ok(order(oB).stockOwner === UNIT, '出库单继承 stockOwner 不丢');
  // 池：20 吨批、16 吨实发 → 寄存池 = 40 − 16 − 12 − 10 − 8 = −6？先批的 pB 按实发 16 吨，其余三张按计划
  // 精确核池：入库 20＋40，出库 16(实发)＋12＋10＋8
  ok(pool(UNIT) === r3(60 - 16 - 12 - 10 - 8 - gDrain), '寄存池按闻喜库实发核减：入 60 − 出(16＋12＋10＋8＋自批探针 ' + gDrain + ')＝' + r3(14 - gDrain) + ' 吨（实际 ' + pool(UNIT) + '）');
  ok(pool('') === 13, '自营池仍 13 吨');
  sn = await selfNet();
  ok(sn.inW === 13 && sn.outW === 0, '看板自营入 13 出 0，不含寄存出库（' + JSON.stringify(sn) + '）');

  // ── 第 6 步：旧入口关着 ───────────────────────────────────────
  console.log('\n⑥ 旧 unitstock 新建入口');
  const hold = process.env.UNITSTOCK_LEGACY_NEW;
  delete process.env.UNITSTOCK_LEGACY_NEW;
  const bads6 = [];
  try {
    for (const act of ['submitUnitIn', 'submitUnitOut', 'proposeUnitOpening']) {
      for (const oid of ['FAKE_sales', 'FAKE_bossU', 'FAKE_boss', 'FAKE_admin', 'FAKE_keeper']) {
        const b = snap(); const jb = JSON.stringify(S.unit_stock_jobs || []);
        const rr = await call(oid, { action: act, unit: UNIT, spec: SPEC, weight: 1, pieces: 1, rows: [{ spec: SPEC, weight: 1, pieces: 1 }] });
        if (!(rr && rr.ok === false)) bads6.push(act + '/' + oid + ' 放行');
        else if (snap() !== b || JSON.stringify(S.unit_stock_jobs || []) !== jb) bads6.push(act + '/' + oid + ' 被拒但库变了');
      }
    }
  } finally { if (hold !== undefined) process.env.UNITSTOCK_LEGACY_NEW = hold; }
  ok(!bads6.length, '线上口径（不设 UNITSTOCK_LEGACY_NEW）：submitUnitIn／submitUnitOut／proposeUnitOpening 各岗全拒且库不变' + (bads6.length ? '　' + bads6.join('、') : ''));
  // 〔红〕api/index.js:20288 的闸去掉，会有岗位放行或报别的错
  // 对照：设了 UNITSTOCK_LEGACY_NEW=1 时同一入口越过这道闸（原话不再是「已并入」）
  if (hold === '1') {
    const rr = await call('FAKE_admin', { action: 'submitUnitIn', unit: UNIT, spec: SPEC, weight: 1, pieces: 1 });
    ok(!/已并入/.test(msg(rr)), '对照：设 UNITSTOCK_LEGACY_NEW=1 后越过「已并入」这道闸（说明上一条拒绝确由这道闸造成）　' + msg(rr));
  }

  // ── 第 7 步：运维代做 ─────────────────────────────────────────
  console.log('\n⑦ 运维代做（依赖 10-29 在途改动）');
  const A = 'FAKE_admin';
  // 7.1 入库
  r = await imp(A, [row('FH-D3871-A1', 'FAKE_车入A1', 30, 15)], UNIT);
  ok(r.ok === true && r.created === 1, '运维导入发货表选「' + UNIT + '寄存」：成功　' + msg(r) + '　〔在途：settle ADMIN_CONSIGN_UNITS〕');
  const iA = S.orders.find(o => o.ticketNo === 'FH-D3871-A1');
  ok(iA && iA.stockOwner === UNIT, '运维导入的入库单 stockOwner＝' + UNIT);
  ok(pool(UNIT) === r3(14 - gDrain + 30), '寄存池 ' + r3(14 - gDrain) + '＋30＝' + r3(44 - gDrain) + ' 吨（实际 ' + pool(UNIT) + '）');
  ok(pool('') === 13, '自营池仍 13 吨');
  // 7.3 提计划
  r = await sub(A, 10, 5, UNIT);
  ok(r.ok === true, '运维代提寄存计划 10 吨：成功　' + msg(r) + '　〔在途：unitstock_runtime granted〕');
  const pF = r.data && r.data.id;
  // 7.4 审批
  // 2026-10-29 提单人不能自批（Fable 裁 A）：运维代提的计划改由公司领导批，后面的导出、闻喜库、确认仍由运维走
  r = pF ? await call('FAKE_boss', { action: 'reviewPlan', id: pF, pass: true }) : { ok: false, msg: '无计划' };
  ok(r.ok && plan(pF).status === 'approved', '公司领导批运维代提的计划　' + msg(r));
  const oF = pF && (plan(pF).orderId || (r.data && r.data.orderId));
  ok(oF && order(oF) && order(oF).stockOwner === UNIT && pool(UNIT) === r3(34 - gDrain), '出库单继承货源，寄存池 ' + r3(34 - gDrain) + ' 吨（实际 ' + pool(UNIT) + '）');
  // 7.5 导出、闻喜库、确认
  r = oF ? await call(A, { action: 'markPlanExported', id: oF }) : { ok: false };
  ok(r.ok, '运维导出提货单　' + msg(r));
  r = oF ? await call(A, { action: 'uploadWenxiBill', id: oF, truck: order(oF).truck, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 4 }] }) : { ok: false };
  ok(r.ok, '运维代闻喜库传四张、填 4 件（计划 5 件＝10 吨 → 8 吨）　' + msg(r));
  r = oF ? await call(A, { action: 'keeperConfirmBill', id: oF }) : { ok: false };
  ok(r.ok && order(oF).wbConfirmed === true, '运维确认实发　' + msg(r));
  ok(pool(UNIT) === r3(36 - gDrain), '运维这单按实发 8 吨核减（计划 10 吨）：寄存池 ' + r3(36 - gDrain) + ' 吨（实际 ' + pool(UNIT) + '）');
  ok(pool('') === 13, '运维走完整条，自营池仍 13 吨');
  finish('d3871');
})().catch(e => { console.error(e); process.exit(2); });
