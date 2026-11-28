// -*- coding: utf-8 -*-
// d7243 · 问1004-30：库房对账异常按单据货主分账——注册贸易的库管看不到、处理不了涉及集采单的异常；自营的照常；本部库管仍只见本部
'use strict';
const K = require('./d7190_q1014_common');
const { JC, HQ, ok, S } = K;
const { call } = K.load();
const ex = (id, so, oid) => ({ _id: id, status: 'open', kind: 'x', dir: 'out', date: '2026-09-18', truck: 'FAKE', orderIds: [oid], ledgerW: 1, systemW: 2 });
(async () => {
  console.log('\n【d7243】对账异常分账');
  K.seedBase(X => {
    X.orders.push({ _id: 'oRS', code: 'CKRS', mode: 'out', date: '2026-09-18', stockOwner: '' }, { _id: 'oRJ', code: 'CKRJ', mode: 'out', date: '2026-09-18', stockOwner: JC }, { _id: 'oRH', code: 'CKRH', mode: 'out', date: '2026-09-18', stockOwner: HQ });
    X.recon_exceptions = [ex('eS', '', 'oRS'), ex('eJ', JC, 'oRJ'), ex('eH', HQ, 'oRH')];
  });
  const ids = r => ((r && r.data) || []).map(x => x._id).sort().join(',');
  const t = await call('o-kt', { action: 'qReconExceptions' });
  ok(ids(t) === 'eH,eS', '贸易库管只见自营和本部两条（实 ' + ids(t) + '）');
  const h = await call('o-kh', { action: 'qReconExceptions' });
  ok(ids(h) === 'eH', '本部库管只见本部（实 ' + ids(h) + '）');
  const a = await call('FAKE_admin', { action: 'qReconExceptions' });
  ok(ids(a) === 'eH,eJ,eS', '运维三条都见（实 ' + ids(a) + '）');
  const rj = await call('o-kt', { action: 'resolveReconException', id: 'eJ', note: '演练处理' });
  ok(!(rj && rj.ok), '贸易库管处理不了集采那条（' + String((rj && rj.msg) || 'ok').slice(0, 30) + '）');
  const rs = await call('o-kt', { action: 'resolveReconException', id: 'eS', note: '演练处理' });
  ok(rs && rs.ok, '贸易库管处理得了自营那条（' + String((rs && rs.msg) || 'ok').slice(0, 30) + '）');
  K.finish('d7243');
})();
