'use strict';
// -*- coding: utf-8 -*-
// d7195 · 问1014 ⑤ 库管账号的单位字段四种写法（空／贸易分公司／本部／集采）＋带寄存授权，一张总矩阵
//   每种写法对三家各做一遍：手录入库、导提货申请单（markPlanExported）、看板、入库流水、单据详情。
//   新口径：五种写法结果应当一样——三家都能做、都能看。哪一格因为单位字段不同被挡或落错账，就是缺陷。
//   单位为空的库管跑两遍：资料闸（newGate）开着、关着。
//   反证：D7195_MUT=1 撤掉 keeperBookDenied → 「导提货申请单」那一列的红必须变少（证明那一列的根因就是它）
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, FAM, NAME, TAG, PICK, SPEC, BASE_W, KEEPERS, SALES, BOSS, ok, note, msg, r3, rid } = K;
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const MUT = Number(process.env.D7195_MUT || 0);
const rep = MUT === 1 ? [{ from: "function keeperBookDenied(me, d) { if (!me || me.role !== 'keeper' || !d) return false;", to: "function keeperBookDenied(me, d) { return false; if (!me || me.role !== 'keeper' || !d) return false;" }] : [];
const { call, boards } = K.load(rep);
let tk = 0;
// 问1018 再更正（11-13 用户原话「哪个分公司办哪个分公司的事情」）后的判据：单位为空的共用库管三本账都办；注册到贸易的碰贸易和本部；注册到集采、本部的只碰本家
const EXPECT = { '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1] };   // 列＝自营／集采／本部
async function round(kid, kn, gateOpen, ku) {
  K.seedBase(X => { X.cust_books = [JC, HQ].map((b, i) => ({ _id: 'cb1014' + i, ownerUnit: b, customerKey: CK('FAKE_客户' + TAG[b]), customerName: 'FAKE_客户' + TAG[b], limitFen: 0, mgrOpenid: SALES[b] })); });
  if (!gateOpen) S.switches = [];
  for (const b of [JC, HQ]) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: 'FAKE_客户' + TAG[b], amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ1014' + TAG[b] });
  const outs = {};
  for (const b of FAM) { const r = await call(SALES[b], { action: 'submitPlan', reqId: rid('pl'), salesManager: '演练' + SALES[b], customerName: 'FAKE_客户' + TAG[b], projectName: 'FAKE_项目', address: '山西省运城市', stockOwner: b, payTerm: 'cash',
      trucks: [{ truckNo: 'FAKE_车' + TAG[b], driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 3, weight: 6, quotePrice: 3300 }] }] });
    const pid = r && r.data && r.data.id; await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true }); outs[b] = (S.orders || []).find(x => x.mode === 'out' && String(x.planId) === String(pid)); }
  const row = { 入: [], 导: [], 板: [], 流: [], 详: [] };
  for (const b of FAM) {
    const bd = await boards(); const n0 = S.orders.length;
    let r = await call(kid, { action: 'addOrder', reqId: rid('in'), order: { mode: 'in', manualIn: true, truck: '晋A' + (30000 + (++tk)), party: '山西建龙实业', warehouse: '闻喜承岳库', date: '2026-09-19', source: 'field', stockOwner: PICK[b], items: [{ spec: SPEC, pieces: 2, weight: 2.002 }] } });
    const now = await boards(); const right = r && r.ok && r3(now[b].inW - bd[b].inW) === 2.002 && FAM.filter(x => x !== b).every(x => now[x].raw === bd[x].raw);
    row.入.push(right ? '通' : (r && r.ok ? '错账' : '拒'));
    if (r && r.ok && !right) note('库管（' + kn + '）给' + NAME[b] + '入库落错账：新单货主「' + String((S.orders[S.orders.length - 1] || {}).stockOwner || '') + '」');
    const o = outs[b]; r = o ? await call(kid, { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }) : null; row.导.push(r && r.ok ? '通' : '拒');
    r = await call(kid, { action: 'qStock', book: b }); const x = (((r && r.data) || {}).specAgg || []).find(y => y._id === SPEC) || {}; row.板.push(r && r.ok && r3(x.inW) === r3(now[b].inW) ? '通' : '拒');
    r = await call(kid, { action: 'qOrders', mode: 'in', stockOwner: b }); row.流.push(r && r.ok && K.seen(r.data, b) && FAM.filter(y => y !== b).every(y => !K.seen(r.data, y)) ? '通' : '拒');
    r = await call(kid, { action: 'qOrderDoc', id: 'iX' + TAG[b] }); row.详.push(r && r.ok ? '通' : '拒');
  }
  const tag = '库管（' + kn + (kid === 'o-k0' ? (gateOpen ? '，资料闸开' : '，资料闸关') : '') + '）';
  note(tag + ' 列＝自营／集采／本部：' + Object.keys(row).map(k => k + ' ' + row[k].join('')).join('｜'));
  const e = EXPECT[ku];
  if (kid === 'o-kg') { note(tag + ' 账号上另给了集采、本部的寄存授权，判据没有说这种写法，只记不判'); ok(row.入.indexOf('错账') < 0, tag + '没有一笔入库落到别家账上'); return row; }
  const fit = k => row[k].map(v => v === '通' ? 1 : 0).join() === e.join();
  const want = e.map(v => v ? '通' : '拒').join('／');
  ok(fit('入'), tag + '手录入库：该是 ' + want + '，实际 ' + row.入.join('／'));
  ok(fit('导'), tag + '导提货申请单：该是 ' + want + '，实际 ' + row.导.join('／'));
  ok(fit('板'), tag + '看板切账：该是 ' + want + '，实际 ' + row.板.join('／'));
  ok(fit('流') && fit('详'), tag + '入库流水、单据详情：该是 ' + want + '，实际 流水 ' + row.流.join('／') + '，详情 ' + row.详.join('／'));
  ok(row.入.indexOf('错账') < 0, tag + '没有一笔入库落到别家账上');
  return row;
}
(async () => {
  console.log('\n【d7195】问1014 ⑤ 库管单位字段矩阵' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const rows = {};
  rows['空·闸开'] = await round('o-k0', '单位为空', true, '');
  rows['空·闸关'] = await round('o-k0', '单位为空', false, '');
  for (const [kid, kn, ku] of KEEPERS.slice(1)) rows[kn] = await round(kid, kn, true, ku);
  K.finish('d7195' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
