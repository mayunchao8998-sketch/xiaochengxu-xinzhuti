'use strict';
// -*- coding: utf-8 -*-
// d3972 · 集采分公司、建投物贸本部（＝物资贸易总部）内部寄存（问199，10-30 用户令：集采、本部重开）
//   口径：这两家的人货源只能是本单位；问1184-03 起按单位去钱已删，集采、本部都带钱（库管等按角色去钱仍在）；看板、库存、单据列表对这两家不出任何自营数；运维全功能。
//   覆盖方案 验1（服务端回包带钱，见 202-服1/3/4，已由去钱改钉带钱）、验2、验3、验4、验5（导出桩）、验6、验7、验9、验10；202-服1～5、199-丙4、199-庚1 逐号断言。
//   没覆盖：验1 的前端首屏渲染（不碰前端）。
//   闻喜库端一字不改（本演练不碰 pages/wxtask）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3972_two_units_consign.js
const path = require('path');
process.env.TCB_ENV = process.env.TCB_ENV || 'labenv';   // warehouseRecon 只认本环境 ship/ 目录下的文件，没有环境名一律拒（断言会空转）
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();   // 验5 导出桩要读 xlsx-js-style
const C = require('./v15chain');
const { S, ok, call, seed, sentReset, finish, as } = C;
const settle = C.load('cloudfunctions/settle/index.js');
const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const st = async (who, ev) => { as(who); return settle.main(ev); };
// 真对账：台账表只放一辆本演练独有的车（带单价列 3456），系统侧只许对出本单位；别家、自营的车不许出现在回包里
const reconXls = () => {
  const XL = require('xlsx-js-style');
  const head = ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '单价', '备注'];
  const wsO = XL.utils.aoa_to_sheet([['山晋'], head, [1, '2026-10-13', 'FAKE_台账独有D3972', '螺纹钢', '16*12', 1, 1, 3456, '']]);
  const wsI = XL.utils.aoa_to_sheet([['山晋'], head]);
  const wb = XL.utils.book_new(); XL.utils.book_append_sheet(wb, wsO, '出库明细'); XL.utils.book_append_sheet(wb, wsI, '入库明细');
  return XL.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const reconXlsOthers = () => {   // 台账里放自营出库车、本部出库车：系统侧若没按单位收窄，会按车号匹配出别家的单号
  const XL = require('xlsx-js-style');
  const head = ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '单价', '备注'];
  const wsO = XL.utils.aoa_to_sheet([['山晋'], head, [1, '2026-10-13', 'FAKE_自营出', '螺纹钢', '16*12', 1, 2, 3456, ''], [2, '2026-10-13', 'FAKE_本部出', '螺纹钢', '16*12', 1, 3, 3456, '']]);
  const wsI = XL.utils.aoa_to_sheet([['山晋'], head, [1, '2026-09-01', 'FAKE_自营车', '螺纹钢', '16*12', 1, 1, 3456, '']]);
  const wb = XL.utils.book_new(); XL.utils.book_append_sheet(wb, wsO, '出库明细'); XL.utils.book_append_sheet(wb, wsI, '入库明细');
  return XL.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const recon = async (who, others, svc) => {
  const buf = others ? reconXlsOthers() : reconXls(), d0 = C.stub.downloadFile;
  C.stub.downloadFile = async function () { return { fileContent: buf }; };
  try { as(who); return await (svc || settle).main({ action: 'warehouseRecon', fileID: 'cloud://labenv.lab/ship/d3972.xlsx' }); } finally { C.stub.downloadFile = d0; }
};
const row = (tk, truck, w, pcs) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: pcs, weight: w, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const imp = (who, rows, owner) => st(who, Object.assign({ action: 'shipImport', warehouse: '闻喜承岳库', rows }, owner === undefined ? {} : { stockOwner: owner }));
let seq = 0;
async function sub(who, w, pcs, owner, price, salesUid) {
  const ev = Object.assign({ action: 'submitPlan', payTerm: 'cash', salesManager: C.NAME_OF[who], customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市', trucks: [{ truckNo: 'FAKE_车' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: w, quotePrice: price === undefined ? 3300 : price }] }] },
    owner === undefined ? {} : { stockOwner: owner }, salesUid ? { salesUid } : {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
(async () => {
  console.log('\n【d3972】集采、本部内部寄存');
  seed(function (X) {
    X.orders = [{ _id: 'SELF-IN', code: 'RK-SELF', mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_自营车', party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 10, pieces: 5, settled: true, costPrice: 3000, costAmount: 30000 }], totalWeight: 10, totalCost: 30000 }];
    const defs = [['JCb', 'boss', JC], ['JCs', 'sales', JC], ['JCp', 'purchase', JC], ['JCk', 'keeper', JC], ['BBs', 'sales', BB], ['BBp', 'purchase', BB], ['BBk', 'keeper', BB], ['TRs', 'sales', TRADE]];
    defs.forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (40 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] });
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (40 + i);
    });
    // 2026-11-07 问716：问597 后集采、本部业务经理只能给名下客户提单、过客户账本闸；夹具补客户档（指定负责业务经理）与足额打款，断言不动
    X.cust_books = (X.cust_books || []).concat([[JC, 'FAKE_JCs'], [BB, 'FAKE_BBs']].map(([u, o]) => ({ _id: 'cb_d3972_' + u, ownerUnit: u, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: o })));
    X.cust_pays = (X.cust_pays || []).concat([JC, BB].map(u => ({ _id: 'cp_d3972_' + u, ownerUnit: u, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd3972' + u })));
  });
  sentReset();
  let r;
  // ── 乙4 导入发货表货源强制本单位 ──
  r = await imp('FAKE_JCp', [row('FH-D3972-0', 'FAKE_车0', 1, 1)]);
  ok(r.ok === false && /本单位/.test(msg(r)), '集采物采导入不选货源（会落自营）：拒　' + msg(r));
  r = await imp('FAKE_JCp', [row('FH-D3972-0', 'FAKE_车0', 1, 1)], BB);
  ok(r.ok === false, '集采物采导入选本部货源：拒　' + msg(r));
  r = await imp('FAKE_BBp', [row('FH-D3972-0', 'FAKE_车0', 1, 1)], JC);
  ok(r.ok === false, '本部物采导入选集采货源：拒　' + msg(r));
  ok(!S.orders.some(o => /D3972/.test(o.ticketNo || '')), '三次被拒后库里没有这批入库单');
  r = await imp('FAKE_JCp', [row('FH-D3972-1', 'FAKE_车1', 20, 8)], JC);
  ok(r.ok === true, '集采物采导入选集采寄存 20 吨：成功　' + msg(r));
  r = await imp('FAKE_BBp', [row('FH-D3972-2', 'FAKE_车2', 6, 3)], BB);
  ok(r.ok === true, '本部物采导入选本部寄存 6 吨：成功　' + msg(r));
  const i1 = S.orders.find(o => o.ticketNo === 'FH-D3972-1'), i2 = S.orders.find(o => o.ticketNo === 'FH-D3972-2');
  ok(i1 && i1.stockOwner === JC && i2 && i2.stockOwner === BB, '入库单货主分别是集采、本部');
  // ── 乙2 货源列表 ──
  for (const [who, nm, unit] of [['FAKE_JCs', '集采业务经理', JC], ['FAKE_JCp', '集采物采', JC], ['FAKE_JCk', '集采库管', JC], ['FAKE_JCb', '集采领导', JC], ['FAKE_BBs', '本部业务经理', BB]]) {
    r = await call(who, { action: 'qPlanSuggest', ownersOnly: true });
    const names = ((r.data && r.data.stockOwners) || []).map(x => x.name);
    ok(r.ok && names.length === 1 && names[0] === unit, nm + '货源列表只剩本单位 ' + unit + '（实际 ' + JSON.stringify(names) + '）');
  }
  // ── 乙1 提计划、丙4 去钱 ──
  r = await sub('FAKE_JCs', 4, 2);
  ok(r.ok === false && /本单位/.test(msg(r)), '集采业务经理提计划不选货源（会落自营）：拒　' + msg(r));
  r = await sub('FAKE_JCs', 4, 2, '');
  ok(r.ok === false, '集采业务经理货源传空串：拒　' + msg(r));
  r = await sub('FAKE_JCs', 4, 2, BB);
  ok(r.ok === false, '集采业务经理选本部货源：拒　' + msg(r));
  r = await sub('FAKE_BBs', 4, 2, JC);
  ok(r.ok === false, '本部业务经理选集采货源：拒　' + msg(r));
  r = await sub('FAKE_TRs', 4, 2, JC);
  ok(r.ok === false, '贸易分公司业务经理选集采货源：拒　' + msg(r));
  const nPlans0 = S.plans.length;
  r = await sub('FAKE_JCs', 4, 2, JC, 3300);
  ok(r.ok === true, '集采业务经理提集采寄存计划（带单价 3300）：成功　' + msg(r));
  const p1 = S.plans[S.plans.length - 1];
  ok(S.plans.length === nPlans0 + 1 && p1.stockOwner === JC, '计划货主＝集采');
  const prices = JSON.stringify(p1);
  ok(/"quotePrice":3300/.test(prices), '计划里行单价照带（问1184-03 起集采带钱，落 3300 原样保留）');
  r = await sub('FAKE_BBs', 4, 2, BB, 3300);
  ok(r.ok === true, '本部业务经理提本部寄存计划：成功　' + msg(r));
  ok(/"quotePrice":3300/.test(JSON.stringify(S.plans[S.plans.length - 1])), '本部计划单价照现状保留（10-30 改令：本部留钱，只集采去钱）');
  // ── 乙3 手工出库 ──
  r = await call('FAKE_JCk', { action: 'addOrder', mode: 'out', date: '2026-10-13', truck: 'FAKE_车9', items: [{ spec: SPEC, weight: 1, pieces: 1 }] });
  ok(r.ok === false, '集采库管手工出库（会落自营）：拒　' + msg(r));
  // ── 丙4 入库单不结算 ──
  r = await call('FAKE_JCp', { action: 'settleItem', id: i1._id, idx: 0, price: 2900 });
  ok(r.ok === true && i1.items[0].settled === true, '集采物采给寄存入库单回填采购价：成功（问1184-03 起集采带钱，同本部）　' + msg(r));
  // ── 验2、验3 读口按人选账 ──
  for (const [who, nm, w, unit] of [['FAKE_JCk', '集采库管', 20, JC], ['FAKE_JCs', '集采业务经理', 20, JC], ['FAKE_JCb', '集采领导', 20, JC], ['FAKE_BBk', '本部库管', 6, BB]]) {
    r = await call(who, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
    const x = ((r.data && r.data.specAgg) || []).find(a => a._id === SPEC) || { inW: 0 };
    ok(r.ok && r3(x.inW) === w, nm + ' qStock 入库吨＝本单位寄存 ' + w + '（实际 ' + r3(x.inW) + '，自营 10 与别家不在内）');
    r = await call(who, { action: 'qOrders' });
    ok(r.ok && r.data.length > 0 && r.data.every(o => o.stockOwner === unit), nm + ' 单据列表不带参数：只有本单位寄存单、自营单 0 行（共 ' + (r.data || []).length + '）');
  }
  r = await call('FAKE_JCb', { action: 'qBoot' });
  ok(r.ok && r.data.noMoney === undefined, '集采领导看板：没有 noMoney 开关（按单位去钱已删，问1184-03）');
  ok(((r.data.stock.specAgg || []).find(a => a._id === SPEC) || {}).inW === 20, '集采领导看板库存模块给本单位寄存规格吨数（20 吨）');
  r = await call('FAKE_JCk', { action: 'qBoot' });
  ok(r.ok && r.data.noMoney === undefined, '集采库管看板同样没有按单位的 noMoney 开关');
  r = await call('FAKE_JCb', { action: 'qUnitCost' });
  ok(r.ok === true, '集采领导调单位成本接口：给（问1184-03 起集采带钱，同本部）　' + msg(r));
  // ── 问1184-03：按单位去钱已删。集采领导、业务经理遍历读接口，回包照带资金字段（不裁）；库管按角色去钱不在此断言 ──
  const MONEY_KEYS = ['quotePrice', 'salePrice', 'saleAmount', 'costPrice', 'costAmount', 'totalSale', 'totalCost', 'totalAmount', 'saleInvoiceTotal', 'profit', 'margin', 'fundUsed', 'fundQuota', 'fundBatches', 'unitPrice', 'amount', 'price', 'freight', 'unsettledAmount', 'invoiceAmount', 'avgPrice', 'avgCost', 'saleAgg', 'settlePrice', 'settleAmount'];
  const READS = ['qBoot', 'qStock', 'qOrders', 'qPlans', 'qTodo', 'qFlow', 'qLedger', 'qWeekly', 'qDaily', 'qReport', 'qUnitCost', 'qUnitWeek', 'qOrderDoc', 'qSearch', 'qRecon', 'qSettle', 'qPrices'];
  let moneyHits = 0, readN = 0; const hitsBy = {};
  for (const who of ['FAKE_JCb', 'FAKE_JCs', 'FAKE_JCp', 'FAKE_JCk']) {
    for (const a of READS) {
      let rr;
      try { rr = await call(who, { action: a }); } catch (e) { continue; }
      readN++;
      const js = JSON.stringify(rr || {});
      MONEY_KEYS.forEach(k => { if (js.indexOf('"' + k + '":') >= 0) { moneyHits++; hitsBy[who] = (hitsBy[who] || 0) + 1; } });
      if (rr && rr.ok && rr.data && typeof rr.data === 'object' && !Array.isArray(rr.data)) { /* 对象回包带开关 */ }
    }
  }
  ok(readN > 0 && (hitsBy.FAKE_JCb || 0) > 0 && (hitsBy.FAKE_JCs || 0) > 0, '集采四岗遍历 ' + readN + ' 次读接口：领导回包带资金字段 ' + (hitsBy.FAKE_JCb || 0) + '、业务经理 ' + (hitsBy.FAKE_JCs || 0) + '（均须 >0，照现状带钱不裁；共 ' + moneyHits + '）');
  r = await call('FAKE_JCk', { action: 'qBoot' });
  ok(r.ok === true && !((r.data && r.data.noMoney === true) || r.noMoney === true), '集采回包不带 noMoney:true 开关（按单位去钱已删）');
  r = await call('FAKE_BBs', { action: 'qPlans' });
  ok(r.ok === true && Array.isArray(r.data) && r.data.length > 0 && JSON.stringify(r.data).indexOf('"quotePrice":3300') >= 0, '本部读口照现状（不被去钱包装）：本部计划单价 3300 原样带出');
  // 对照：公司领导、贸易分公司三本账看得到
  r = await call('FAKE_boss', { action: 'qOrders', stockOwner: JC });
  ok(r.ok && r.data.length === 1 && r.data[0].stockOwner === JC, '公司领导点名集采：看到集采寄存单');
  r = await call('FAKE_boss', { action: 'qOrders' });
  ok(r.ok && r.data.every(o => !o.stockOwner), '公司领导不点名：仍只有自营（三本账不相加）');

  // ══ 202-服1：去钱递归（嵌套、数组里的资金键也剥；吨数键不误剥）══
  S.orders.push({ _id: 'JC-OUT-DEEP', wxStatus: 'done', wbConfirmed: true, code: 'CK-JC-DEEP', saleCode: 'CK-JC-DEEP', mode: 'out', date: '2026-10-13', voided: false, stockOwner: JC, orgUnit: JC, salesOpenid: 'FAKE_JCs', truck: 'FAKE_车D', party: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司',
    totalWeight: 7, totalSale: 99999, items: [{ spec: SPEC, grade: 'HRB400E', weight: 7, pieces: 3, saleAmount: 12345, salePrice: 3500, extra: { deep: [{ costPrice: 2900, margin: 1, weight: 7 }] } }] });
  S.orders.push({ _id: 'SELF-OUT-X', code: 'CK-SELF-X', saleCode: 'CK-SELF-X', mode: 'out', date: '2026-10-13', voided: false, orgUnit: '公司领导', truck: 'FAKE_自营出', party: 'FAKE_客户乙', customerName: 'FAKE_客户乙', totalWeight: 2, items: [{ spec: SPEC, weight: 2, pieces: 1, saleAmount: 7000, salePrice: 3500 }] });
  S.orders.push({ _id: 'BB-OUT-X', wxStatus: 'done', wbConfirmed: true, code: 'CK-BB-X', saleCode: 'CK-BB-X', mode: 'out', date: '2026-10-13', voided: false, stockOwner: BB, orgUnit: BB, salesOpenid: 'FAKE_BBs', truck: 'FAKE_本部出', party: 'FAKE_客户丙', customerName: 'FAKE_客户丙', totalWeight: 3, items: [{ spec: SPEC, weight: 3, pieces: 1, saleAmount: 9000, salePrice: 3000 }] });
  const KEYS_DEEP = ['saleAmount', 'salePrice', 'costPrice', 'margin', 'totalSale'];
  for (const who of ['FAKE_JCs', 'FAKE_JCk', 'FAKE_JCb']) {
    for (const [a, ev] of [['qOrders', {}], ['qFlow', { start: '2026-10-01', end: '2026-10-31' }], ['qFlow', { ids: ['JC-OUT-DEEP'] }], ['qOrderDoc', { id: 'JC-OUT-DEEP' }]]) {
      r = await call(who, Object.assign({ action: a }, ev));
      const js = JSON.stringify(r || {});
      const leak = KEYS_DEEP.filter(k => js.indexOf('"' + k + '":') >= 0);
      if (who === 'FAKE_JCk') ok(['saleAmount', 'salePrice', 'costPrice', 'totalSale'].every(k => leak.indexOf(k) < 0), '202-服1 ' + who + ' ' + a + '：库管按角色去钱仍在，售价、成本、销售额键不出　' + leak.join('、'));
      else ok(leak.length === KEYS_DEEP.length, '202-服1 ' + who + ' ' + a + '：嵌套资金键（' + KEYS_DEEP.join('、') + '）五个都照出（问1184-03 起集采带钱）　' + leak.join('、'));
    }
  }
  r = await call('FAKE_JCs', { action: 'qOrders' });
  const deepRow = (r.data || []).find(o => o._id === 'JC-OUT-DEEP');
  ok(deepRow && r3(deepRow.totalWeight) === 7 && ((deepRow.items || [])[0] || {}).weight === 7 && ((deepRow.items || [])[0] || {}).pieces === 3, '202-服1 吨位类键（totalWeight、items.weight、items.pieces）不被误剥');
  // qPlanDoc 的审批摘要（review）：集采看不到盈亏、毛利
  const jcPlan = S.plans.find(p => p.stockOwner === JC);
  for (const who of ['FAKE_JCb', 'FAKE_JCs']) {
    r = await call(who, { action: 'qPlanDoc', id: String(jcPlan._id) });
    const js = JSON.stringify(r || {});
    ok(r.ok === true && /"quotePrice":3300/.test(js), '202-服1 ' + who + ' 集采计划详情 qPlanDoc：单价照带（问1184-03 起集采带钱）　' + msg(r));
  }

  // ══ 202-服2：读口只剩本单位货主（集采领导视角，自营、本部的单一个不见）══
  r = await call('FAKE_JCb', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31' });
  let rowsF = (r.data && (r.data.rows || r.data.list)) || r.data || [];
  ok(r.ok && Array.isArray(rowsF) && rowsF.length > 0 && rowsF.every(o => o.stockOwner === JC) && !rowsF.some(o => o._id === 'SELF-OUT-X' || o._id === 'BB-OUT-X'), '202-服2 集采领导 qFlow：只有集采货主的单（' + rowsF.length + ' 行），自营、本部不见');
  r = await call('FAKE_JCb', { action: 'qFlow', ids: ['SELF-OUT-X', 'BB-OUT-X', 'SELF-IN'] });
  rowsF = (r.data && (r.data.rows || r.data.list)) || r.data || [];
  ok(r.ok && rowsF.length === 0, '202-服2 集采领导按 ids 点名自营、本部的单：一行不回（' + rowsF.length + '）');
  r = await call('FAKE_BBs', { action: 'qOrders' });
  ok(r.ok === true && JSON.stringify(r.data).indexOf('"salePrice":3000') >= 0, '本部读口照现状：本部出库单售价 3000 原样带出（不被去钱包装）');
  // 202-服5：集采领导的流水不漏本单位入库单（orderUnitQ 原先排掉入库）
  r = await call('FAKE_JCb', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31' });
  rowsF = (r.data && (r.data.rows || r.data.list)) || r.data || [];
  ok(rowsF.some(o => o.mode === 'in' && o.stockOwner === JC), '202-服5 集采领导流水含本单位寄存入库单（FH-D3972-1）');
  r = await call('FAKE_BBk', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31' });
  rowsF = (r.data && (r.data.rows || r.data.list)) || r.data || [];
  ok(rowsF.some(o => o.mode === 'in' && o.stockOwner === BB) && rowsF.every(o => o.stockOwner === BB), '202-服5 本部库管流水：含本部入库单且只有本部货主');
  r = await call('FAKE_JCb', { action: 'qLedger' });
  ok(r.ok && !JSON.stringify(r.data || {}).match(/SELF-OUT-X|BB-OUT-X|SELF-IN|CK-SELF-X|CK-BB-X|RK-SELF/), '202-服2 集采领导 qLedger：不含自营、本部的单');
  r = await call('FAKE_JCb', { action: 'qPlans' });
  ok(r.ok && (r.data || []).length > 0 && (r.data || []).every(p => p.stockOwner === JC), '202-服2 集采领导 qPlans：只有集采货主的计划');
  r = await call('FAKE_BBs', { action: 'qPlans' });
  ok(r.ok && (r.data || []).length > 0 && (r.data || []).every(p => p.stockOwner === BB), '202-服2 本部业务经理 qPlans：只有本部货主的计划');
  const bbPlan = S.plans.find(p => p.stockOwner === BB);
  r = await call('FAKE_JCb', { action: 'qPlanDoc', id: String(bbPlan._id) });
  ok(r.ok === false, '202-服2 集采领导读本部计划详情（canReadPlan）：拒　' + msg(r));
  r = await call('FAKE_JCk', { action: 'qOrderDoc', id: 'BB-OUT-X' });
  ok(r.ok === false, '202-服2 集采库管读本部出库单详情（canSeeOrder）：拒　' + msg(r));
  r = await call('FAKE_JCk', { action: 'qOrderDoc', id: 'SELF-OUT-X' });
  ok(r.ok === false, '202-服2 集采库管读自营出库单详情：拒　' + msg(r));
  for (const a of ['qSettled', 'qTriDiff', 'qTaskIndex']) {
    for (const who of ['FAKE_JCb', 'FAKE_JCk']) {
      r = await call(who, { action: a });
      ok(!JSON.stringify(r || {}).match(/SELF-OUT-X|BB-OUT-X|SELF-IN|CK-SELF-X|CK-BB-X|RK-SELF|FAKE_客户乙|FAKE_客户丙/), '202-服2 ' + who + ' ' + a + '：回包不含自营、本部的单');
    }
  }
  // 问215 收口（审核 10-31）：srv 三项补断言，只加严
  { const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/settle/index.js'), 'utf8');
    let parsed = true; try { new (require('vm').Script)(src, { filename: 'settle/index.js' }); } catch (e) { parsed = false; }
    ok(parsed, '215-srv1 settle/index.js 能整份解析（语法无误）');
    const MONEY = /"(costPrice|costAmount|totalCost|unitCost|settleAmount|payAmount|amount|price|profit|margin|guidePrice)":\s*[-\d"]/;
    for (const who of ['FAKE_JCb', 'FAKE_JCk', 'FAKE_JCs']) {
      r = await call(who, { action: 'qSettled' });
      if (who === 'FAKE_JCb') ok(r && r.ok && MONEY.test(JSON.stringify(r.data || {})), '215-srv2 ' + who + ' qSettled 回包带成本价等钱键（问1184-03 起集采领导带钱）');
      else ok(r && !MONEY.test(JSON.stringify(r.data || {})), '215-srv2 ' + who + ' qSettled 回包无任何钱键（按角色去钱仍在，实际：' + ((JSON.stringify(r.data || {}).match(MONEY) || [''])[0]) + '）');
    }
    for (const who of ['FAKE_BBs', 'FAKE_BBp', 'FAKE_BBk']) {
      r = await call(who, { action: 'qBoot' });
      ok(r && r.ok && (!r.data.prices || r.data.prices.length === 0), '215-srv3 ' + who + ' 本部非领导岗位 qBoot 不收指导价表（实际 ' + ((r.data && r.data.prices) || []).length + ' 行）');
    } }
  r = await call('FAKE_JCs', { action: 'qPlanSuggest' });
  ok(r.ok && !JSON.stringify(r.data || {}).match(/FAKE_客户乙|FAKE_客户丙|SELF-OUT-X|BB-OUT-X/), '202-服2 集采业务经理 qPlanSuggest：不含自营、本部的客户与单');
  // settle 对账：集采库管看到的出入库只含本单位
  r = await recon('FAKE_JCk');
  ok(r.ok === true && JSON.stringify(r).indexOf('FAKE_台账独有D3972') >= 0, '202-服2 settle warehouseRecon（集采库管）：真对账跑通、台账独有车被对出　' + msg(r));
  ok(!JSON.stringify(r || {}).match(/SELF-OUT-X|BB-OUT-X|SELF-IN|FH-D3972-2|FAKE_自营出|FAKE_本部出/), '202-服2 settle warehouseRecon（集采库管）：不含自营、本部的单　' + msg(r));
  // 台账放别家车号：集采库管对账不得匹配出自营、本部的单号；撤掉收窄必红（反证）
  const OTHER_CODES = /CK-SELF-X|CK-BB-X|SELF-OUT-X|BB-OUT-X|RK-SELF|SELF-IN/;
  r = await recon('FAKE_JCk', true);
  ok(r.ok === true && !OTHER_CODES.test(JSON.stringify(r)), '202-服2 settle warehouseRecon（集采库管，台账放自营、本部的车）：对不出别家的单号　' + msg(r));
  const settleM = C.load('cloudfunctions/settle/index.js', { replace: [{ from: 'if (csuR) allOrders = allOrders.filter(', to: 'if (false) allOrders = allOrders.filter(' }] });
  r = await recon('FAKE_JCk', true, settleM);
  ok(OTHER_CODES.test(JSON.stringify(r || {})), '202-服2 反证 去掉对账按单位收窄：别家单号出现（变红）');

  // ══ 202-服3：settle 回包去钱（集采）══
  r = await st('FAKE_JCp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [row('FH-D3972-3', 'FAKE_车3', 2, 1)] });
  const sjs = JSON.stringify(r || {});
  ok(r.ok === true && !/"(price|amount|saleAmount|costPrice|costAmount|unitPrice|totalAmount|totalCost)":/.test(sjs), '202-服3 集采 settle shipImport 回包：无资金键　' + msg(r));
  r = await recon('FAKE_JCk');
  ok(r.ok === true && !/"(price|amount|saleAmount|costPrice|costAmount|unitPrice|totalAmount|totalCost|settleAmount)":/.test(JSON.stringify(r || {})), '202-服3 集采 settle warehouseRecon 回包：无资金键');
  r = await st('FAKE_BBp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: BB, rows: [row('FH-D3972-4', 'FAKE_车4', 1, 1)] });
  ok(r.ok === true, '202-服3 对照：本部 settle 照现状成功　' + msg(r));

  // ══ 202-服4：本部领导看板不调 unitCostCalc，价格口径同集采 ══
  const ucBefore = JSON.stringify(S.unit_cost_snap || null);
  for (const [who, nm] of [['FAKE_JCb', '集采领导']]) {
    r = await call(who, { action: 'qBoot' });
    ok(r.ok && !!r.data.unitCost, '202-服4 ' + nm + ' 看板：unitCost 照给（问1184-03 起集采带钱，同本部领导）');
  }
  S.users.push({ _id: 'U_FAKE_BBb', _openid: 'FAKE_BBb', name: 'FAKE_人49', role: 'boss', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: BB });
  C.ROLE_OF['FAKE_BBb'] = 'boss'; C.NAME_OF['FAKE_BBb'] = 'FAKE_人49';
  r = await call('FAKE_BBb', { action: 'qBoot' });
  // 问1169（审核裁 11-21，问1201 取代旧口径）：本部领导看本部账＝给真实成本（等于公司领导点本部账那份 FIFO 真值，不置 null）；点名自营／集采账一律拒
  { const bbU = r.data && r.data.unitCost;
    const ref = await call('FAKE_boss', { action: 'qBoot', book: BB });
    const agg = (ref.ok && ref.data && ref.data.stock && ref.data.stock.specAgg) || [];
    const sameW = agg.length > 0 && !!bbU && !!bbU.rem && agg.every(x => bbU.rem.all && bbU.rem.all[x._id] && Math.abs(bbU.rem.all[x._id].weight - x.left) < 1e-9);
    const sumLeft = agg.reduce((t, x) => t + x.left, 0);
    ok(!!bbU && sameW && bbU.kpi && Math.abs(bbU.kpi.endW - sumLeft) < 1e-9, '202-服4 本部领导看本部账：unitCost 照给，在库吨（rem.all、kpi.endW）等于本部账真值（公司领导点本部账那份库存），非 null');
    ok(bbU && bbU.rem && bbU.rem.all && Object.keys(bbU.rem.all).length > 0, '202-服4 本部领导看本部账：unitCost.rem 有本部库存规格（非空壳）');
    for (const [bk, nm] of [[JC, '集采账'], ['self', '自营账']]) {
      const rx = await call('FAKE_BBb', { action: 'qBoot', book: bk });
      ok(rx.ok === false, '202-服4 本部领导请求' + nm + '：拒绝（不是给空钱、不静默回本部账）　' + msg(rx));
      const ry = await call('FAKE_BBb', { action: 'qFlow', book: bk });
      ok(ry.ok === false, '202-服4 本部领导 qFlow 请求' + nm + '：拒绝　' + msg(ry));
    }
    const rz = await call('FAKE_BBb', { action: 'qBoot', book: BB });
    ok(rz.ok === true && rz.data && rz.data.unitCost, '202-服4 本部领导点名本部账（自家）：照常给');
  }
  ok(JSON.stringify(S.unit_cost_snap || null) === ucBefore, '202-服4 本部领导看板没写单位成本快照');

  // ══ 199-丙4：改单、重提路径对集采计划单价归零 ══
  const pEd = S.plans.find(p => p.stockOwner === JC && p.status === 'pending');
  const nChg = S.requests.length;
  r = await call('FAKE_JCs', { action: 'applyPlanChange', planId: String(pEd._id), type: 'edit', reason: '改单测试', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 2, weight: 3, quotePrice: 3700 }] } });
  const rq = S.requests[S.requests.length - 1];
  ok(r.ok === true && S.requests.length === nChg + 1 && /"quotePrice":3700/.test(JSON.stringify(rq.changes || {})), '199-丙4 applyPlanChange 改单申请：changes 里行单价 3700 照留　' + msg(r));
  ok(/"quotePrice":[1-9]/.test(JSON.stringify(S.plans.find(p => String(p._id) === String(pEd._id)))), '199-丙4 改单申请后计划库里的行单价仍在（非零）');
  // 驳回后改了重提
  const rjSub = await sub('FAKE_JCs', 2, 1, JC, 3800);
  const pRj = rjSub.data && S.plans.find(p => String(p._id) === String(rjSub.data.id));
  if (pRj) {
    r = await call('FAKE_JCb', { action: 'reviewPlan', id: String(pRj._id), pass: false, note: '重做测试' });
    ok(r.ok === true && pRj.status === 'rejected', '199-丙4 前置：集采领导驳回该计划成功（原先传错参数名 reason、没真驳回）　' + msg(r));
    r = await call('FAKE_JCs', { action: 'resubmitPlan', planId: String(pRj._id), trucks: [{ truckNo: 'FAKE_车R', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2, quotePrice: 3800 }] }] });
    ok(r.ok === true && /"quotePrice":3800/.test(JSON.stringify(S.plans.find(p => String(p._id) === String(pRj._id)))), '199-丙4 resubmitPlan 驳回后重提：成功且单价 3800 照留（原先传错参数名 id、没真重提，断言空转，一并改对）　' + msg(r));
  } else ok(false, '199-丙4 找不到可驳回的集采计划，重提路径没验到');

  // ══ 验9：账号单位改回，货源名单只剩本单位 ══
  const trU = S.users.find(u => u._openid === 'FAKE_TRs');
  r = await call('FAKE_TRs', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && ((r.data && r.data.stockOwners) || []).some(x => x.kind === 'self'), '验9 对照：贸易分公司业务经理货源名单含自营');
  trU.orgUnit = JC;
  r = await call('FAKE_TRs', { action: 'qPlanSuggest', ownersOnly: true });
  let nm9 = ((r.data && r.data.stockOwners) || []).map(x => x.name);
  ok(r.ok && nm9.length === 1 && nm9[0] === JC, '验9 老账号单位改成集采后：货源名单只剩集采（实际 ' + JSON.stringify(nm9) + '）');
  trU.orgUnit = BB;
  r = await call('FAKE_TRs', { action: 'qPlanSuggest', ownersOnly: true });
  nm9 = ((r.data && r.data.stockOwners) || []).map(x => x.name);
  ok(r.ok && nm9.length === 1 && nm9[0] === BB, '验9 单位再改成本部：只剩本部、没有残留集采（实际 ' + JSON.stringify(nm9) + '）');
  trU.orgUnit = TRADE;

  // ══ 验10：闻喜库填数后，货主单位的账核减，自营库存前后相等 ══
  const selfIn = async () => { const x = await call('FAKE_boss', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }); const a = ((x.data && x.data.specAgg) || []).find(q => q._id === SPEC) || {}; return JSON.stringify([r3(a.inW), r3(a.outW)]); };
  const selfBefore = await selfIn();
  const jcOut = async () => { const x = await call('FAKE_JCk', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' }); const a = ((x.data && x.data.specAgg) || []).find(q => q._id === SPEC) || {}; return r3(a.outW); };
  const jcOutBefore = await jcOut();
  r = await sub('FAKE_JCs', 4, 2, JC);
  const pW = r.data && r.data.id;
  r = await call('FAKE_JCb', { action: 'reviewPlan', id: pW, pass: true });
  const oW = (r.data && (r.data.orderId || (r.data.orderIds || [])[0])) || (S.plans.find(p => String(p._id) === String(pW)) || {}).orderId;
  const ordW = () => S.orders.find(o => String(o._id) === String(oW));
  ok(r.ok === true && ordW() && ordW().stockOwner === JC, '验10 集采领导批准：建出库单、货主＝集采　' + msg(r));
  ok(r3(await jcOut() - jcOutBefore) === 0, '验10 批准只占用、不核减（问363：闻喜库填完才核减）：集采账出库增量＝0（实际 ' + r3(await jcOut() - jcOutBefore) + '）');
  r = await call('FAKE_JCk', { action: 'markPlanExported', id: oW });
  ok(r.ok === true, '验10 集采库管导出　' + msg(r));
  r = await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: oW, truck: ordW().truck, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [{ spec: SPEC, pieces: 1 }] });
  ok(r.ok === true, '验10 闻喜库拍四张、填 1 件　' + msg(r));
  r = await call('FAKE_JCk', { action: 'keeperConfirmBill', id: oW });
  ok(r.ok === true && ordW().wxStatus === 'done', '验10 集采库管确认实发　' + msg(r));
  const wOut = r3((ordW().items || []).reduce((a, x) => a + Number(x.weight || 0), 0));
  ok(wOut > 0 && wOut < 4, '验10 出库吨按闻喜库填数折算（小于计划 4 吨，实际 ' + wOut + '）');
  ok(r3(await jcOut() - jcOutBefore) === wOut, '验10 闻喜库填数后集采账出库增量改按填数折算吨（' + wOut + '，不再是计划 4 吨）');
  ok(await selfIn() === selfBefore, '验10 自营库存前后相等（' + selfBefore + '）');

  // ══ 验5：集采对账导出没有金额列（export 桩）══
  const exFn = C.load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF] });
  const XLSX = require('xlsx-js-style');
  const files = {};
  C.stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  const rd = async (who, extra) => {
    as(who);
    const x = await exFn.main(Object.assign({ type: 'unitrecon', start: '2026-10-01', end: '2026-10-31' }, extra || {}));
    if (!x || !x.ok) return { x: x, txt: '' };
    const k = Object.keys(files).find(f => files[f] && f.indexOf(x.fileName) >= 0);
    const wb = XLSX.read(files[k], { type: 'buffer' });
    return { x: x, aoa: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }) };
  };
  let ex = await rd('FAKE_JCb');
  ok(ex.x.ok === true && ex.aoa, '验5 集采领导导出本单位对账：成功　' + msg(ex.x));
  const head5 = JSON.stringify((ex.aoa || []).slice(0, 3));
  ok(/应收|金额/.test(head5) && /销售数量|出库数量/.test(head5), '验5 集采对账表头带金额列、同本部（问1184-03 起集采带钱）　' + head5.slice(0, 120));
  ok(JSON.stringify(ex.aoa || []).indexOf('CK-JC-DEEP') >= 0 && JSON.stringify(ex.aoa || []).indexOf('CK-BB-X') < 0 && JSON.stringify(ex.aoa || []).indexOf('CK-SELF-X') < 0, '验5 集采对账只含集采货主的单（含运维代录单口径按 stockOwner）');
  ex = await rd('FAKE_BBb');
  ok(ex.x.ok === true && /应收|金额/.test(JSON.stringify((ex.aoa || []).slice(0, 3))), '验5/199-庚1 本部领导对账：按货主取到本部单、金额列照留　' + msg(ex.x));
  ok(JSON.stringify(ex.aoa || []).indexOf('CK-BB-X') >= 0 && JSON.stringify(ex.aoa || []).indexOf('CK-JC-DEEP') < 0, '199-庚1 本部对账含本部货主单（orgUnit 与 stockOwner 不同也不漏）、不含集采单');

  // ── 运维全功能 ──
  r = await sub('FAKE_admin', 2, 1, JC, undefined, 'U_FAKE_JCs');   // 问217-1：运维代录必选在册业务经理
  ok(r.ok === true, '运维代提集采寄存计划：成功　' + msg(r));
  // ══ 验6：运维代录集采计划，申请修改/作废的会签人含集采领导 ══
  const pAdm = S.plans.find(p => p.stockOwner === JC && p._openid === 'FAKE_admin');
  r = await call('FAKE_admin', { action: 'applyPlanChange', planId: String(pAdm._id), type: 'void', reason: '代录作废测试' });
  const rqA = S.requests[S.requests.length - 1];
  ok(r.ok === true && rqA && rqA.planId === String(pAdm._id) && (rqA.signers || []).some(x => x.openid === 'FAKE_JCb'), '验6 运维代录集采计划后申请作废：会签人含集采领导　' + msg(r) + '　' + JSON.stringify((rqA && rqA.signers) || []));
  ok(rqA && (rqA.signers || []).every(x => x.openid !== 'FAKE_BBb'), '验6 会签人不含本部领导');

  finish('d3972');
})().catch(e => { console.error(e); process.exit(2); });
