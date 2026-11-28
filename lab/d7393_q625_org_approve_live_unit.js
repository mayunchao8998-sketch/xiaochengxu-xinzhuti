// -*- coding: utf-8 -*-
// d7393 · 问1029-02（问625）：单位变更申请批准落地，目标单位须是现存可选单位（REG_UNITS 且非物贸用户）
//   申请时单位还在、批的时候已注销（或被改成物贸用户）→ 批准必须拒；现存单位照常落地（对照）。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const usr = id => S.users.find(u => u._id === id) || {};
(async () => {
  console.log('\n【d7393】问1029-02 单位变更批准落地按现存单位校验');
  const cases = [
    ['已注销单位（电商分公司）', '电商分公司', false],
    ['已注销科室（综合办公室）', '综合办公室', false],
    ['物贸用户（内部岗不能选）', '建投物贸用户', false],
    ['不存在的单位', '乱写单位', false],
    ['已撤单位（仓储物流分公司，问1085）', '仓储物流分公司', false],
    ['已撤单位（山西建投智慧物联科技有限公司，问1085）', '山西建投智慧物联科技有限公司', false],
    ['现存单位（贸易分公司）', '贸易分公司', true]
  ];
  for (const c of cases) {
    reset();
    S.users.forEach(u => { u.phoneVerified = true; });
    await call(api, 'o-bj', { action: 'getConfig' });
    const ap = await call(api, 'o-bj', { action: 'applyOrgProfile', orgUnit: '集采分公司' });
    const rq = (S.requests || []).find(r => r.kind === 'profile' && r._openid === 'o-bj');
    if (!rq) { ok(false, c[0] + '：造不出申请 ' + JSON.stringify(ap).slice(0, 100)); continue; }
    rq.orgUnit = c[1]; rq.changes = { fields: { orgUnit: c[1] } };   // 模拟：申请后单位表变了
    const r = await call(api, 'o-a', { action: 'reviewRequest', id: rq._id, pass: true });
    const now = usr('u-bj').orgUnit;
    if (c[2]) ok(now === c[1], c[0] + '：批准落地 → ' + now);
    else ok(now === '集采分公司' && !(r && r.ok), c[0] + '：批准被拒、单位不变（现 ' + now + '；' + JSON.stringify(r).slice(0, 80) + '）');
  }
  finish('d7393');
})();
