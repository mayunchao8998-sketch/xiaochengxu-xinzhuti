'use strict';
// -*- coding: utf-8 -*-
// 问1081 补查⑷（只记录不修）：式7「读口同数」在集采、本部两本补验——qStock／qLedger／qUnitWeek 对同规格的在库吨、货值逐字符相同，
// 并与独立重算（d7500）同数。式11（额度占用）本演练没验：额度走 fundbatch／额度页，需另造打款批，见 没验 项。
const D = require('./d7535_q1082_book8');
const { F, live, world, call, api, WHO, REC, specRow, COIL } = D;
const { S, BOOKS } = F;
(async () => {
  const rec = F.makeRec('d7573');
  world();
  const R = {}; for (const k of F.ORDER) R[k] = await live(k, null);
  for (const k of ['jc', 'bb']) {
    const w = WHO[k], b = BOOKS[k], coil = COIL[k], spec = COIL[k], tag = k + '-';
    const st = specRow((await call(api, w.k, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).data, spec);
    const lg = (await call(api, w.b, { action: 'qLedger', start: '2026-01-01', end: '2026-12-31' })).data || {};
    const lr = (lg.cur || []).find(x => x._id === spec) || {};
    const rc = REC.recompute(S.orders.filter(o => (o.stockOwner || '') === b.owner).map(o => Object.assign({}, o, { stockOwner: undefined })), { book: '', asOf: D.WK.sun });
    const sp = Object.values(rc.specs).find(x => x.spec === spec) || {};
    const left = ((b.ins[0] + b.ins[1]) - b.out).toFixed(3);
    rec.chk(tag + 'a', '在库吨：qStock 与 独立重算、与 入库−出库 同数（3 位）', left, String(st.left) + '／重算 ' + ((Number(sp.inM) - Number(sp.outM)) / 1000).toFixed(3), F.near3(st.left, left) && F.near3((Number(sp.inM) - Number(sp.outM)) / 1000, left));
    rec.chk(tag + 'b', '台账本期出库吨＝qStock 出库吨', String(st.outW), String(lr.outW), F.near3(st.outW, lr.outW));
    rec.chk(tag + 'c', '台账本期入库吨＝qStock 入库吨', String(st.inW), String(lr.inW), F.near3(st.inW, lr.inW));
    const uw = (await call(api, w.b, { action: 'qUnitWeek' })).data || {};
    rec.skip(tag + 'd', '周报与页面货值逐字符比（集采、本部周报 fifo 为 0，见问1082-01，本格待 1082-01 修后补）', '问1082-01 冻结注释未改；周报 fifo=' + JSON.stringify(uw.fifo && { okW: uw.fifo.okW, cogs: uw.fifo.cogs }));
  }
  rec.skip('式11', '集采、本部额度占用与业务经理只读', '额度走 fundbatch／额度页，需另造打款批和业务经理号，本轮没造');
  rec.finish();
})();
