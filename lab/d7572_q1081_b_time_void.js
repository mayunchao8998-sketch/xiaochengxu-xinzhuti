'use strict';
// -*- coding: utf-8 -*-
// 问1081 补查⑶（只记录不修）：时间与作废。
//  T1 作废一张「其层已被出库用掉」的入库单：要么被拒，要么作废后全账守恒（在库不为负、入出库吨对得上）；
//  T2 出库日早于入库日（先出后入）：在库不得为负，出库不得被记成已核毛利；
//  T3 跨周／跨月补录：上月的入库晚录入，本月 KPI 与独立重算（d7500）同数、到分。
const D = require('./d7535_q1082_book8');
const { F, world, call, api, WHO, REC, specRow } = D;
const { S } = F;
const K = require('../cloudfunctions/api/kpi.js');
const spec = 'Φ25×12000';
const base = { stockOwner: undefined, orgUnit: '贸易分公司', voided: false, createTime: new Date(2026, 9, 10), warehouse: '闻喜承岳库', party: 'FAKE_供应商', logs: [] };
const mkIn = (id, date, w, p) => Object.assign({}, base, { _id: id, code: 'RK-' + id, mode: 'in', date, ticketNo: id, truck: '晋A' + id, items: [{ spec, pieces: 10, weight: w, costPrice: p, costAmount: D.r2(w * p), costAmountNoTax: D.r2(w * p / 1.13), tax: D.r2(w * p - D.r2(w * p / 1.13)), taxRate: 0.13, settled: true, settleQty: w }], totalWeight: w });
const mkOut = (id, date, w, sp) => Object.assign({}, base, { _id: id, code: 'SJTH-' + id, mode: 'out', date, ticketNo: '', truck: '晋B' + id, wxStatus: 'done', wbConfirmed: true, saleSettleStatus: 'settled', totalWeight: w, totalSale: D.r2(w * sp), items: [{ spec, pieces: 10, weight: w, salePrice: sp, saleAmount: D.r2(w * sp) }] });
const qs = async who => (await call(api, who, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).data || {};
(async () => {
  const rec = F.makeRec('d7572');
  // T1
  world();
  S.orders.push(mkIn('A1', '2026-10-10', 30, 3200), mkOut('B1', '2026-10-20', 20, 3500));
  { const a = S.orders.find(o => o._id === 'A1'); a.items[0].settled = false; delete a.items[0].settleQty; }
  S.users.push({ _id: 'u-pu', _openid: 'o-pu', name: '人pu', role: 'purchaser', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
  const ap = await call(api, WHO.sj.p, { action: 'applyRequest', orderId: 'A1', type: 'void', reason: '演练作废' });
  rec.chk('T1a', '物采对已被出库用掉层的入库单申请作废：要么拒，要么进审批（记录返回）', '有明确结果', D.msg(ap), !!D.msg(ap));
  let rv = null;
  if (ap && ap.ok) rv = await call(api, 'o-bb', { action: 'reviewRequest', id: ap.data && ap.data.id, pass: true });
  const voided = (S.orders.find(o => o._id === 'A1') || {}).voided === true;
  const st = specRow(await qs(WHO.sj.k), spec);
  rec.chk('T1b', '作废之后：若入库单已作废，则不得留下负在库（出库 20 吨没有层可对）', '未作废，或在库≥0', 'voided=' + voided + '／在库 ' + st.left + '／审批 ' + D.msg(rv), !voided || Number(st.left) >= 0, { note: '出库 20 吨靠 A1 的 30 吨层；A1 作废即出库无层，在库＝-20 应被拒或标待核' });
  const sumIn = S.orders.filter(o => o.mode === 'in' && !o.voided).reduce((a, o) => a + o.totalWeight, 0), sumOut = S.orders.filter(o => o.mode === 'out' && !o.voided).reduce((a, o) => a + o.totalWeight, 0);
  rec.chk('T1c', '守恒：qStock 在库＝未作废入库合计−未作废出库合计，或被标超出', (sumIn - sumOut).toFixed(3), String(st.left), F.near3(st.left, sumIn - sumOut) || F.near3(st.left, 0));
  // 问1081-10：已被出库用掉的入库单，批准作废必须被拒（单据仍有效、在库仍是 10），不再只看「若作废则不为负」
  rec.chk('T1d', '问1081-10：批准作废被拒，A1 仍有效，在库 10.000', 'voided=false／10.000', 'voided=' + voided + '／在库 ' + st.left + '／' + D.msg(rv), !voided && F.near3(st.left, 10) && /已被出库用掉/.test(D.msg(rv)));
  // 对照：另有富余入库时，作废其中一张不被误拦
  world();
  S.orders.push(mkIn('A1', '2026-10-10', 30, 3200), mkIn('A5', '2026-10-11', 10, 3300), mkOut('B1', '2026-10-20', 20, 3500));
  for (const id of ['A1', 'A5']) { const a5 = S.orders.find(o => o._id === id); a5.items[0].settled = false; delete a5.items[0].settleQty; }
  S.users.push({ _id: 'u-pu', _openid: 'o-pu', name: '人pu', role: 'purchaser', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
  const ap5 = await call(api, WHO.sj.p, { action: 'applyRequest', orderId: 'A5', type: 'void', reason: '演练作废富余入库' });
  const rv5 = ap5 && ap5.ok ? await call(api, 'o-bb', { action: 'reviewRequest', id: ap5.data && ap5.data.id, pass: true }) : null;
  const v5 = (S.orders.find(o => o._id === 'A5') || {}).voided === true;
  rec.chk('T1e', '问1081-10 对照：作废后仍够出库用（入库 30+10、出库 20，作废 10）不误拦', 'voided=true', 'voided=' + v5 + '／' + D.msg(rv5), v5);
  // T2
  world();
  S.orders.push(mkOut('B2', '2026-10-01', 10, 3500), mkIn('A2', '2026-10-10', 30, 3200));
  const s2 = specRow(await qs(WHO.sj.k), spec);
  rec.chk('T2a', '先出后入（出库 10-01、入库 10-10）：在库不为负', '≥0', String(s2.left), Number(s2.left) >= -0.0005);
  rec.chk('T2b', '先出后入：在库＝入库−出库（20.000），不因日序错位少算或多算', '20.000', String(s2.left), F.near3(s2.left, 20));
  const k2 = K.periodKpi(S.orders.map(o => Object.assign({}, o)), [], '2026-10-01', '2026-10-31');
  const rc2 = REC.recompute(S.orders, { book: '', asOf: '2026-11-08' });
  rec.chk('T2c', '先出后入：KPI 不把无层出库记成有成本毛利（出库成本≠0 或标待核）', '待核或成本一致', 'gross=' + k2.gross + '／pend=' + k2.pendSale + '／cost=' + k2.cost, !(Number(k2.cost) === 0 && Number(k2.gross) > 0 && Number(k2.pendSale) === 0), { note: '出库在入库之前，按层先进先出没有可对层，应进待核而不是 0 成本全额毛利' });
  // T3
  world();
  S.orders.push(mkIn('A3', '2026-09-25', 30, 3200), mkOut('B3', '2026-10-05', 12, 3500), mkIn('A4', '2026-09-28', 10, 3300));
  S.orders.find(o => o._id === 'A4').createTime = new Date(2026, 10, 3);   // 10-月出的单，11-03 才补录 9-28 的入库
  const k3 = K.periodKpi(S.orders.map(o => Object.assign({}, o)), [], '2026-10-01', '2026-10-31');
  const exp = D.cents(12 * 3500) - D.cents(12 * 3200);   // FIFO：先用 9-25 的 3200 层
  rec.chk('T3a', '跨月补录：10 月 KPI 毛利按先进先出＝12×3500−12×3200（到分，0 容差）', (exp / 100).toFixed(2), Number(k3.gross).toFixed(2), D.cents(k3.gross) === exp, { note: '补录入库日期在出库之前，应入层并参与 FIFO；成本按 3200 层，不按录入日 11-03 排层' });
  rec.finish();
})();
