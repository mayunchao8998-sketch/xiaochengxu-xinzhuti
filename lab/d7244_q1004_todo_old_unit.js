// -*- coding: utf-8 -*-
// d7244 · 问1004-31：业务经理从集采调到贸易分公司后，待办（qTodo）不再带出名下旧集采单；新单照常
'use strict';
const K = require('./d7190_q1014_common');
const { JC, ok } = K;
const { call } = K.load();
(async () => {
  console.log('\n【d7244】换单位后待办不漏旧单');
  K.seedBase(X => {
    const base = { mode: 'out', date: '2026-09-18', salesOpenid: 'o-st', items: [{ spec: K.SPEC, weight: 3 }], wxStatus: 'done', createTime: new Date('2026-09-18T08:00:00+08:00') };
    X.orders.push(Object.assign({ _id: 'oOLD', code: 'CKOLD', stockOwner: JC, orgUnit: JC, truck: 'FAKE_旧', customerName: 'FAKE_客户旧' }, base));
    X.orders.push(Object.assign({ _id: 'oNEW', code: 'CKNEW', stockOwner: '', orgUnit: '贸易分公司', truck: 'FAKE_新', customerName: 'FAKE_客户新' }, base));
  });
  const r = await call('o-st', { action: 'qTodo' });
  const s = JSON.stringify(r);
  ok(r && r.ok, 'qTodo 通');
  ok(!/CKOLD|oOLD|FAKE_旧/.test(s), '待办不含旧集采单');
  ok(/CKNEW|oNEW|FAKE_新/.test(s), '待办仍含贸易新单');
  K.finish('d7244');
})();
