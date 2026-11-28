'use strict';
// -*- coding: utf-8 -*-
// 问1082 B1 补充：①物采手工结算（settleItem）金额三字段闭合 ②盘螺过磅差超千分之一（入 70.280／出 70.595，超出 0.315 吨）各读口与独立重算同数
const D = require('./d7535_q1082_book8');
const { F, world, call, api, WHO, COIL, cents, specRow, REC } = D;
const { S, BOOKS } = F;
(async () => {
  const rec = F.makeRec('d7536');
  world();
  const w = WHO.sj, b = BOOKS.sj, coil = '盘螺Φ8';
  const base = { stockOwner: undefined, orgUnit: '贸易分公司', voided: false, createTime: new Date(2026, 9, 10), warehouse: '闻喜承岳库', party: 'FAKE_供应商', logs: [] };
  S.orders.push(Object.assign({}, base, { _id: 'x-in', code: 'RK-X1', mode: 'in', date: '2026-10-10', ticketNo: 'X1', truck: '晋AX1', items: [{ spec: coil, pieces: 0, weight: 70.28, costPrice: 0, costAmount: 0, taxRate: 0.13 }], totalWeight: 70.28 }));   // 问1082-03：税率来源在入库行上（与结算回填同源）
  S.orders.push(Object.assign({}, base, { _id: 'x-in2', code: 'RK-X2', mode: 'in', date: '2026-10-10', ticketNo: 'X2', truck: '晋AX3', items: [{ spec: 'Φ12×9米', pieces: 10, weight: 10, costPrice: 0, costAmount: 0 }], totalWeight: 10 }));
  // ① 手工结算
  const r = await call(api, w.p, { action: 'settleItem', id: 'x-in', idx: 0, price: 3222, weight: 70.28 });
  const it = (S.orders.find(o => o._id === 'x-in').items || [])[0] || {};
  rec.chk('X1a', '物采手工结算成功', 'ok', D.msg(r), r && r.ok);
  rec.chk('X1b', '手工结算后行金额闭合：costAmountNoTax＋tax＝costAmount（到分）', cents(it.costAmount), cents(it.costAmountNoTax) + cents(it.tax), cents(it.costAmount) === cents(it.costAmountNoTax) + cents(it.tax), { note: 'settleItem 写 costAmountNoTax＝0、tax＝0、taxRate＝0，不含税额无来源；与 settle 回填路径不一致' });
  const r2 = await call(api, w.p, { action: 'settleItem', id: 'x-in2', idx: 0, price: 3000, weight: 10 });
  const it2 = (S.orders.find(o => o._id === 'x-in2').items || [])[0] || {};
  rec.chk('X1c', '没有税率来源：不硬写 0，不含税额／税额置空并标 taxPending（待补）', 'null/null/true', it2.costAmountNoTax + '/' + it2.tax + '/' + it2.taxPending, r2 && r2.ok && it2.costAmountNoTax === null && it2.tax === null && it2.taxPending === true);
  rec.chk('X1d', '有税率来源 13%：税额＝含税金额×13%÷113%（到分），taxRate 保留、不标待补', '0.13/false', it.taxRate + '/' + it.taxPending, it.taxRate === 0.13 && it.taxPending === false && cents(it.tax) === Math.round(cents(it.costAmount) * 13 / 113));
  // ② 盘螺过磅差：出库 70.595 比入库多 0.315 吨，走填数口出库（直接种单，不经 uploadWenxiBill 的超库存闸）
  S.orders.push(Object.assign({}, base, { _id: 'x-out', code: 'SJTH-X1', mode: 'out', date: '2026-10-20', ticketNo: '', truck: '晋AX2', wxStatus: 'done', wbConfirmed: true, saleSettleStatus: 'settled', items: [{ spec: coil, pieces: 0, weight: 70.595, salePrice: 3500, saleAmount: 247082.5, costPrice: 3222 }], totalWeight: 70.595 }));
  const qs = (await call(api, w.k, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).data || {};
  const st = specRow(qs, coil);
  const rc = REC.recompute(S.orders, { book: '', asOf: '2026-11-08' }); const sp0 = Object.values(rc.specs).filter(x => x.spec === coil)[0]; const sp = { inM: Number(sp0.inM), outM: Number(sp0.outM) };
  rec.chk('X2a', '盘螺 Φ8 入 70.280／出 70.595：qStock 入、出吨照实记，在库按设计截到 0（不出现负库存）', '70.280/70.595/0', st.inW + '/' + st.outW + '/' + st.left, F.near3(st.inW, 70.28) && F.near3(st.outW, 70.595) && F.near3(st.left, 0), { note: '真实数据待核：出库比入库多 0.315 吨（超 1‰ 过磅差）；在库显示 0，差额看不见' });
  const uw = (await call(api, w.b, { action: 'qUnitWeek' })).data || {};
  const rm = (uw.rem || {})[coil] || {};
  rec.chk('X2b', '周报把超出的 0.315 吨记在 over 上（在库 0、over＝出库−入库），与独立重算同数', '0/0.315', rm.weight + '/' + rm.over, F.near3(rm.weight, 0) && F.near3(rm.over, (sp.outM - sp.inM) / 1000));
  rec.chk('X2c', '超出 0.315 吨在 qStock 读口有可见标记（over 或负数），否则只有周报看得见', '有标记', JSON.stringify(Object.keys(st).filter(x => /over|neg|超/.test(x))), Object.keys(st).some(x => /over|neg|超/.test(x)), { note: '周报有 over、库存页没有：库管、领导在库存页看不到超出；是否要补，口径待定' });
  const dashLeft = r => Math.round((r.left !== undefined && r.left !== null ? Number(r.left) : (r.inW || 0) - (r.outW || 0)) * 1000) / 1000;   // 问1147：同 pages/stock/index.js 结存行取数
  rec.chk('X2d', '问1147：盘螺磅差——看板在库取服务端 left 不出负数，over ＝ 0.315 吨', '0/0.315', dashLeft(st) + '/' + st.over, F.near3(dashLeft(st), 0) && !(dashLeft(st) < 0) && F.near3(st.over, 0.315), { note: '看板结存行 left 优先取服务端值；若退回 inW−outW 则为 −0.315（反证见下一项）' });
  rec.chk('X2e', '问1147 反证：若仍按 inW−outW 自算则在库 −0.315（证明上一项真在防负库存）', '-0.315', String(Math.round((st.inW - st.outW) * 1000) / 1000), F.near3(st.inW - st.outW, -0.315));
  const lg = (await call(api, w.b, { action: 'qLedger', start: '2026-01-01', end: '2026-12-31' })).data || {};
  const lr = (lg.cur || []).find(x => x._id === coil) || {};
  rec.chk('X2d', '台账本期入库、出库吨照实记（70.280／70.595）', '70.280/70.595', lr.inW + '/' + lr.outW, F.near3(lr.inW, 70.28) && F.near3(lr.outW, 70.595));
  rec.finish();
})();
