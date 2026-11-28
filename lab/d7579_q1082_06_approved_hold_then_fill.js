'use strict';
// -*- coding: utf-8 -*-
// d7579 · 问1082-06（审核裁：不反转问363）：集采、本部审批完、闻喜库还没填时，可用量按计划数减（占用＝计划数，在库不变）；
//   填完后改按闻喜库填数核减，占用释放、不重复扣。自营（山晋国贸）审批完即按计划数核减，另格钉住。
//   只读现行行为、不改云函数；复用 d7535 的造数与调用。
const D = require('./d7535_q1082_book8');
const { F, world, call, msg, WHO, shipRow, specRow, COIL, SALE, api, settle } = D;
const { Q, S, BOOKS, ORDER, makeRec, near3 } = F;
(async () => {
  const rec = makeRec('d7579');
  const chk = rec.chk;
  for (const k of ORDER) {
    world();
    const b = BOOKS[k], w = WHO[k], coil = COIL[k], tag = k + '-H';
    const inSum = b.ins[0] + b.ins[1];
    let r = await call(settle, w.p, { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: b.owner || undefined, rows: [shipRow('FH-' + k + '-1', '晋A' + k + '1', b.ins[0], '2026-10-10', coil), shipRow('FH-' + k + '-2', '晋A' + k + '2', b.ins[1], '2026-10-12', coil)] });
    chk(tag + '0', '造入库成功', 'ok', msg(r), r && r.ok);
    const qs = async () => (await call(api, w.k, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).data || {};
    const futW = d => ((d.futOut || []).find(f => f._id === coil) || { w: 0 }).w;
    r = await call(api, w.s, { action: 'submitPlan', payTerm: 'cash', salesManager: '人' + w.s.slice(2), customerName: 'FAKE_客户' + k, projectName: 'FAKE_项目' + k, address: '山西省运城市', stockOwner: b.owner || undefined, trucks: [{ truckNo: '晋A4' + k, driver: 'FAKE_司机', driverPhone: '19900000001', driverIdNo: 'FAKE_证件', rows: [{ cat: '盘螺', spec: coil, pieces: 0, weight: 41, quotePrice: SALE[k] }] }] });
    const pid = r.data && r.data.id;
    r = await call(api, w.b, { action: 'reviewPlan', id: pid, pass: true });
    const oid = r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
    chk(tag + '1', '审批通过、生成出库单', 'ok', msg(r), r && r.ok && !!oid);
    let d = await qs(), st = specRow(d, coil);
    const own = k === 'sj';
    // 审批完、闻喜库未填：可用量＝入库合计−计划数 41.000（集采、本部：占用 41 + 在库不变；自营：当场核减）
    const avail1 = own ? st.left - futW(d) : st.left - futW(d);
    chk(tag + '2', own ? '审批完未填（自营）：在库已按计划数核减，可用量＝入库−41.000' : '审批完未填（集采／本部）：占用＝计划数 41.000，在库不变，可用量＝入库−41.000',
      (inSum - 41).toFixed(3), avail1.toFixed(3), near3(avail1, inSum - 41) && (own ? near3(futW(d), 0) : (near3(futW(d), 41) && near3(st.left, inSum))));
    // 闻喜库填数
    await call(api, w.k, { action: 'markPlanExported', id: oid });
    r = await call(api, 'o-w', { action: 'uploadWenxiBill', id: oid, truck: '晋A4' + k, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [], weights: [{ spec: coil, weight: b.out }] });
    chk(tag + '3', '闻喜库填数成功', 'ok', msg(r), r && r.ok);
    d = await qs(); st = specRow(d, coil);
    const avail2 = st.left - futW(d);
    chk(tag + '4', '填完：可用量改按闻喜库填数核减＝入库−' + b.out.toFixed(3) + '（不是 41.000）', (inSum - b.out).toFixed(3), avail2.toFixed(3), near3(avail2, inSum - b.out) && !near3(b.out, 41));
    chk(tag + '5', '填完：占用释放为 0（不与出库重复扣），出库吨＝填数', '占用 0／出库 ' + b.out.toFixed(3), '占用 ' + futW(d) + '／出库 ' + st.outW, near3(futW(d), 0) && near3(st.outW, b.out));
    chk(tag + '6', '不重复扣：在库＋出库＝入库合计', inSum.toFixed(3), (st.left + st.outW).toFixed(3), near3(st.left + st.outW, inSum));
  }
  rec.finish();
})();
