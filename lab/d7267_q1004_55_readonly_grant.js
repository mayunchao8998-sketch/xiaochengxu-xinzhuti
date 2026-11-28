// -*- coding: utf-8 -*-
'use strict';
// d7267 · 问1004-55 退回：只给「读」授权（unitStockReadUnits）、不给「提」授权的贸易库管，对集采账只能读，写口（核实到货）必须拒
//   对照：o-kg（提＋读都有）能核；o-kt（无授权）也拒。撤修反证见 d7262 M5。
const K = require('./d7190_q1014_common');
const { S, JC, TR, SPEC, ok, msg } = K;
const { call } = K.load();
(async () => {
  console.log('\n【d7267】只读授权的贸易库管：读得到、写不得');
  K.seedBase((X, U) => {
    U('o-kr', 'keeper', TR, { unitStockReadUnits: [JC] });
    X.orders.push({ _id: 'iRO1', code: 'RKRO1', mode: 'in', date: '2026-09-19', createTime: new Date('2026-09-19T08:00:00+08:00'), orgUnit: JC, stockOwner: JC, verified: false, truck: 'FAKE_只读', items: [{ spec: SPEC, grade: 'HRB400E', weight: 5, pieces: 2 }], totalWeight: 5 });
  });
  const o = () => S.orders.find(x => x._id === 'iRO1');
  let r = await call('o-kr', { action: 'verifyOrder', id: 'iRO1', photo: 'cloud://lab/verify/ro.jpg' });
  ok(!(r && r.ok) && o().verified === false, '只读授权库管核实集采入库单：必须拒，单据仍未核实　' + msg(r));
  r = await call('o-kt', { action: 'verifyOrder', id: 'iRO1', photo: 'cloud://lab/verify/kt.jpg' });
  ok(!(r && r.ok) && o().verified === false, '无授权贸易库管核实集采入库单：必须拒　' + msg(r));
  r = await call('o-kg', { action: 'verifyOrder', id: 'iRO1', photo: 'cloud://lab/verify/kg.jpg' });
  ok(!!(r && r.ok) && o().verified === true, '带提授权的库管核实集采入库单：能核　' + msg(r));
  K.finish('d7267');
})();
