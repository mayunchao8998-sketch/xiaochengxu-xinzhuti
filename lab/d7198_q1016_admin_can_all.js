'use strict';
// -*- coding: utf-8 -*-
// d7198 · 问1016 反面：运维可以办所有事（用户原话）——运维本人、运维替任何角色办，三本账都能办，不能被任何拦截挡住；挡住＝红＝缺陷。
//   账本落笔照查：每张单的 stockOwner 必须是单据上（或运维显式选的）那本账，另两本不动。
//   办事人：运维本人｜运维替库管（单位空／贸易／本部／集采四种写法）｜运维替业务经理（三家）｜运维替领导（三家）｜运维替物采（三家）。
//   反证：D7198_MUT=1 撤 keeperBookDenied（运维替库管导提货申请单被挡的格子应转通，证明根因）；
//         D7198_MUT=2 把运维代办入参废掉（asUid 不认），「替业务经理提计划落到被代办人名下」必红。
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, FAM, NAME, TAG, PICK, SPEC, KEEPERS, SALES, BOSS, PUR, ok, note, msg, r3, rid } = K;
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const MUT = Number(process.env.D7198_MUT || 0);
const rep = MUT === 1 ? [{ from: "function keeperBookDenied(me, d) { if (!me || me.role !== 'keeper' || !d) return false;", to: "function keeperBookDenied(me, d) { return false; if (!me || me.role !== 'keeper' || !d) return false;" }]
  : MUT === 2 ? [{ from: "if (me.role === 'admin' && event && event.asUid) {", to: "if (false && me.role === 'admin' && event && event.asUid) {" }] : [];
const { call, boards } = K.load(rep);
// 问1018 再更正（11-13 用户原话「哪个分公司办哪个分公司的事情」）后的判据：单位为空的共用库管三本账都办；注册到贸易的碰贸易和本部；注册到集采、本部的只碰本家
const EXPECT = { '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1] };   // 列＝自营／集采／本部
const AD = 'FAKE_admin';
const openIt = async uid => { const r = await call(AD, { action: 'openIntent', kind: 'plan', asUid: uid }); return r && r.data && (r.data.intentId || r.data.id) || ''; };
let n = 0;
const planEv = (b, x) => Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练' + SALES[b], customerName: 'FAKE_客户' + TAG[b], projectName: 'FAKE_项目' + (++n), address: '山西省运城市', stockOwner: b, payTerm: 'cash',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + n, driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: r3(1 + n / 1000), quotePrice: 3300 }] }] }, x || {});
const inEv = (b, x) => Object.assign({ action: 'addOrder', reqId: rid('in'), order: { mode: 'in', manualIn: true, truck: '晋A' + (40000 + (++n)), party: '山西建龙实业', warehouse: '闻喜承岳库', date: '2026-09-19', source: 'field', stockOwner: PICK[b], items: [{ spec: SPEC, pieces: 1, weight: r3(1 + n / 1000) }] } }, x || {});
const planOf = r => r && r.ok && (S.plans || []).find(x => x._id === r.data.id);
const ordOf = r => r && r.ok && (S.orders || []).find(x => x._id === (r.data.id || r.data._id));
const outOf = pid => (S.orders || []).find(x => x.mode === 'out' && String(x.planId) === String(pid));
const so = d => String((d && d.stockOwner) || '');
const cell = (r, extra) => (r && r.ok && (extra === undefined || extra) ? '通' : r && r.ok ? '落错' : '拒');
// 一张已批的出库单（正常由本家业务经理提、本家领导批），供「导提货申请单」用
async function approvedOut(b) { const r = await call(SALES[b], planEv(b)); const pid = r && r.data && r.data.id; await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true }); return outOf(pid); }
(async () => {
  K.seedBase(X => { X.cust_books = [JC, HQ].map((b, i) => ({ _id: 'cb1016' + i, ownerUnit: b, customerKey: CK('FAKE_客户' + TAG[b]), customerName: 'FAKE_客户' + TAG[b], limitFen: 0, mgrOpenid: SALES[b] })); });
  for (const b of [JC, HQ]) await call(AD, { action: 'addCustPay', ownerUnit: b, customerName: 'FAKE_客户' + TAG[b], amountFen: 90000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ1016' + TAG[b] });
  const why = [];
  const lineK = (unit, who, act, cells) => { const e = EXPECT[unit], got = cells.map(c => c[0] === '通' ? 1 : 0); ok(got.join() === e.join() && cells.every(c => c[0] !== '落错'), who + ' ' + act + '（自营 集采 本部）：' + cells.map(c => c[0]).join(' ') + '；该是 ' + e.map(v => v ? '通' : '拒').join(' ') + (got.join() === e.join() ? '' : '　' + cells.filter((c, i) => (c[0] === '通' ? 1 : 0) !== e[i]).map(c => '「' + c[1] + '」').join(''))); };
  const line = (who, act, cells) => { const s = cells.map(c => c[0]).join(' '); ok(cells.every(c => c[0] === '通'), who + ' ' + act + '（自营 集采 本部）：' + s + (cells.some(c => c[0] !== '通') ? '　' + cells.filter(c => c[0] !== '通').map(c => '「' + c[1] + '」').join('') : '')); };

  console.log('一、运维本人（不带 asUid）');
  let cs = []; const adIn = {};
  for (const b of FAM) { const r = await call(AD, inEv(b)), o = ordOf(r); adIn[b] = o; cs.push([cell(r, o && so(o) === b), msg(r)]); }
  line('运维本人', '手录入库并落到所选账', cs);
  cs = []; const adPlans = {};
  for (const b of FAM) { const r = await call(AD, planEv(b, { salesUid: 'U' + SALES[b] })), p = planOf(r); adPlans[b] = p; cs.push([cell(r, p && so(p) === b && p.salesOpenid === SALES[b]), msg(r)]); }
  line('运维本人', '选业务经理提计划、落所选账和所选人', cs);
  cs = [];
  for (const b of FAM) { const p = adPlans[b]; const r = p ? await call(AD, { action: 'reviewPlan', id: p._id, pass: true }) : { ok: false, msg: '没有计划' }; const o = p && outOf(p._id); cs.push([cell(r, o && so(o) === b), msg(r)]); }
  line('运维本人', '批计划、出库单落原账', cs);
  cs = [];
  for (const b of FAM) { const o = adPlans[b] && outOf(adPlans[b]._id); const r = o ? await call(AD, { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }) : { ok: false, msg: '没有出库单' }; cs.push([cell(r), msg(r)]); }
  line('运维本人', '导提货申请单', cs);
  cs = []; const now = await boards();
  for (const b of FAM) { const r = await call(AD, { action: 'qStock', book: b }); const x = (((r && r.data) || {}).specAgg || []).find(y => y._id === SPEC) || {}; cs.push([cell(r, r3(x.inW) > 0 && r3(x.inW) === now[b].inW), msg(r)]); }
  ok(new Set(FAM.map(b => now[b].inW)).size === 3, '运维切三本账看板：三个数各不相同、没有并成一个（' + FAM.map(b => NAME[b] + ' ' + now[b].inW).join('｜') + '）');
  cs = [];
  for (const b of FAM) { const r = adIn[b] ? await call(AD, { action: 'applyRequest', orderId: String(adIn[b]._id), type: 'void', reason: '演练' }) : { ok: false, msg: '没有入库单' }; const q = r.ok && (S.requests || []).find(x => x._id === r.data.id); cs.push([cell(r, !q || so(q) === b || so(S.orders.find(x => x._id === adIn[b]._id)) === b), msg(r)]); }
  line('运维本人', '对三家刚录的入库单提作废、货主不变', cs);

  console.log('\n二、运维替库管办（四种单位写法；替谁办就按谁的范围：空单位三本都办，贸易办贸易和本部，集采、本部只办本家）');
  for (const [kid, kn, ku] of KEEPERS.slice(0, 4)) {
    const as = { asUid: 'U' + kid };
    cs = [];
    for (const b of FAM) { const r = await call(AD, inEv(b, as)), o = ordOf(r); cs.push([cell(r, o && so(o) === b), msg(r)]); }
    lineK(ku, '运维替库管（' + kn + '）', '手录入库并落到所选账', cs);
    cs = [];
    for (const b of FAM) { const o = await approvedOut(b); const r = o ? await call(AD, Object.assign({ action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }, as)) : { ok: false, msg: '没有出库单' }; cs.push([cell(r), msg(r)]); }
    lineK(ku, '运维替库管（' + kn + '）', '导提货申请单', cs);
    cs = [];
    // 问1305-54：问1300-07 起单据按号直开跟账（前端 curbook 带当前账）；旧钉点不带 book＝自营账，别账单号一律拒。改按前端真实调用带 book:b，并补不带 book 的反证（贸易两账岗位读本部单必须拒，不当「全部」）
    for (const b of FAM) { const r = await call(AD, Object.assign({ action: 'qOrderDoc', id: 'iX' + TAG[b], book: b }, as)); cs.push([cell(r), msg(r)]); }
    lineK(ku, '运维替库管（' + kn + '）', '看入库单详情', cs);
    if (ku === TR) { const rn = await call(AD, Object.assign({ action: 'qOrderDoc', id: 'iX' + TAG[HQ] }, as)); ok(cell(rn) === '拒', '问1305-54 反证：运维替贸易库管不带 book 读本部入库单＝自营账，拒　' + msg(rn)); }
  }

  console.log('\n三、运维替业务经理、领导、物采办（各家的人办各家的账）');
  cs = []; const pxPlans = {};
  for (const b of FAM) { const r = await call(AD, planEv(b, { asUid: 'U' + SALES[b], intentId: await openIt('U' + SALES[b]) })), p = planOf(r); pxPlans[b] = p; cs.push([cell(r, p && so(p) === b && p.salesOpenid === SALES[b]), msg(r)]); }
  line('运维替业务经理', '提计划、落被代办人名下和本家账', cs);
  cs = [];
  for (const b of FAM) { const p = pxPlans[b]; const r = p ? await call(AD, { action: 'reviewPlan', id: p._id, pass: true, asUid: 'U' + BOSS[b] }) : { ok: false, msg: '没有计划' }; const o = p && outOf(p._id); cs.push([cell(r, o && so(o) === b), msg(r)]); }
  line('运维替领导', '批计划、出库单落原账', cs);
  cs = [];
  for (const b of FAM) { const r = await call(AD, inEv(b, { asUid: 'U' + PUR[b] })), o = ordOf(r); cs.push([cell(r, o && so(o) === b), msg(r)]); }
  line('运维替物采', '手录入库并落到本家账', cs);
  cs = [];
  for (const b of [JC, HQ]) { const r = await call(AD, { action: 'submitUnitIn', reqId: rid('dw'), unit: b, date: '2026-09-19', truck: 'FAKE_车DW' + TAG[b], driver: 'FAKE_司机', driverPhone: '', rows: [{ spec: SPEC, pieces: 2, weight: 3.003 }], asUid: 'U' + SALES[b] }); cs.push([cell(r), msg(r)]); }
  ok(cs.every(c => c[0] === '通'), '运维替两家业务经理提寄存入库（集采 本部）：' + cs.map(c => c[0]).join(' ') + (cs.some(c => c[0] !== '通') ? '　' + cs.map(c => '「' + c[1] + '」').join('') : ''));

  console.log('\n四、代办目标');
  for (const [id, nm] of [['Uo-wx', '闻喜库'], ['Uo-kt', '库管'], ['Uo-bt', '领导']]) { const r = await call(AD, { action: 'qBoot', asUid: id }); note('运维替' + nm + '进首页：' + (r.ok ? '通' : '拒「' + msg(r) + '」') + (id === 'Uo-wx' ? '（闻喜库不在代办名单，问382 用户定，只记不改）' : '')); }
  const logs = (S.oplogs || []).filter(l => JSON.stringify(l).indexOf('代') >= 0).length;
  note('带「代」字的操作留痕条数：' + logs);
  K.finish('d7198' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.log('d7198 异常：' + (e && e.stack || e)); process.exit(2); });
