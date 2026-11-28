'use strict';
// -*- coding: utf-8 -*-
// 问1149：qUnitWeek 的夹具日期随当前时间滚动，不写死某一周。
// ① WK 与服务端 lastFullWeek(北京今天) 同数（独立算法对服务端算法）；② 出库日落在上一完整周 → 周报取得到；③ 反证：出库日落在本周 → 周报什么都取不到。
const D = require('./d7535_q1082_book8');
const { F, world, call, api, WHO, WK, live, COIL } = D;
const { S, BOOKS } = F;
const UCW = require('../cloudfunctions/api/ucweek.js');
const rec = F.makeRec('d7982');
(async () => {
  const lw = UCW.lastFullWeek(WK.today);
  rec.chk('W1', 'WK 上一完整周与服务端 lastFullWeek 同（周一、周日）', lw.join('～'), WK.mon + '～' + WK.sun, lw[0] === WK.mon && lw[1] === WK.sun);
  const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
  rec.chk('W2', '周一、周日、上周四落点正确，本周四不在上一完整周内', '1/0/4/本周', dow(WK.mon) + '/' + dow(WK.sun) + '/' + dow(WK.inWeek) + '/' + (WK.curWeek > WK.sun ? '本周' : '错'), dow(WK.mon) === 1 && dow(WK.sun) === 0 && dow(WK.inWeek) === 4 && WK.inWeek >= WK.mon && WK.inWeek <= WK.sun && WK.curWeek > WK.sun);
  const weekOf = async date => {
    world();
    const K = 'sj', b = BOOKS[K];
    S.orders.push({ _id: 'w-in', code: 'RK-W', mode: 'in', date: WK.mon, createTime: new Date(WK.mon + 'T08:00:00+08:00'), orgUnit: '贸易分公司', verified: true, settleStatus: 'settled', items: [{ spec: 'Φ8', pieces: 0, weight: 10, costPrice: 3000, unitPrice: 3000, price: 3000 }] });
    S.orders.push({ _id: 'w-out', code: 'CK-W', mode: 'out', date, createTime: new Date(date + 'T08:00:00+08:00'), orgUnit: '贸易分公司', wxStatus: 'done', wbConfirmed: true, saleSettleStatus: 'settled', items: [{ spec: 'Φ8', pieces: 0, weight: 4, salePrice: 3400, unitPrice: 3400, price: 3400, costPrice: 3000 }] });
    const uw = (await call(api, WHO[K].b, { action: 'qUnitWeek' })).data || {};
    return ((uw.rem || {})['Φ8'] || {}).weight;
  };
  const inW = await weekOf(WK.inWeek), curW = await weekOf(WK.curWeek);
  rec.chk('W3', '出库日在上一完整周：周报在库＝入 10 − 出 4 ＝ 6', '6', String(inW), inW === 6);
  rec.chk('W4', '反证：出库日在本周 → 周报取不到这笔，在库仍是入库 10', '10', String(curW), curW === 10);
  rec.finish();
})();
