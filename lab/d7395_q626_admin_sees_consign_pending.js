// -*- coding: utf-8 -*-
// d7395 · 问1029-03（问626）：运维的待批列表看得到货主／归属是集采的计划与计划申请（只读核查结论的钉子）
//   核查结果：qPlans(pending)、listRequests(pending) 对运维不按单位筛，集采计划（含货主与归属不一致的变体）都在；本演练把它钉住，日后谁加了单位筛会红。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d7395】问1029-03 运维待批列表含集采计划');
  reset(); S.users.forEach(u => { u.phoneVerified = true; });
  await call(api, 'o-a', { action: 'getConfig' });
  const mk = (id, o) => Object.assign({}, S.plans.find(p => p._id === 'pZZJ'), { _id: id, schemeCode: id.toUpperCase() }, o);
  S.plans.push(mk('pv1', { orgUnit: '贸易分公司', stockOwner: '集采分公司', _openid: 'o-sb', salesOpenid: 'o-sb' }));
  S.plans.push(mk('pv2', { orgUnit: '集采分公司', stockOwner: '', _openid: 'o-sj', salesOpenid: 'o-sj' }));
  S.plans.push(mk('pv3', { orgUnit: '集采分公司', stockOwner: '集采分公司', _openid: 'o-sj', salesOpenid: 'o-sj' }));
  const qa = await call(api, 'o-a', { action: 'qPlans', status: 'pending' });
  const codes = ((qa && qa.data) || []).map(p => p.schemeCode);
  ['PLZZJ', 'PV1', 'PV2', 'PV3'].forEach(c => ok(codes.indexOf(c) >= 0, '运维 qPlans(pending) 含 ' + c));
  S.requests.push({ _id: 'r1', kind: 'plan', type: 'cancel', status: 'pending', orgUnit: '集采分公司', planId: 'pZZJ', _openid: 'o-sj', byName: '人sj', byRole: 'sales', signers: [{ openid: 'o-bj', name: '人bj' }], signed: [], createTime: new Date(), changes: {} });
  const lr = await call(api, 'o-a', { action: 'listRequests', status: 'pending' });
  ok(((lr && lr.data) || []).some(q => q._id === 'r1'), '运维 listRequests(pending) 含集采计划申请');
  const lb = await call(api, 'o-bb', { action: 'listRequests', status: 'pending' });
  ok(((lb && lb.data) || []).every(q => q._id !== 'r1'), '对照：贸易领导看不到集采计划申请（隔离不松）');
  finish('d7395');
})();
