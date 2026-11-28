// -*- coding: utf-8 -*-
// d7107 · 问1004 甲4／甲8：单位变更申请（applyOrgProfile → reviewRequest）不得成为跨账提权通道
//   现红＝坐实缺陷（疑似）：集采领导自己申请改单位为「公司领导」，贸易分公司领导（无 bookAll）一人批准即生效，
//   集采领导从此 bookCanOf 为真，读到本部与自营三本账。
//   断言（正确口径）：①非公司领导／非 bookAll／非运维的人批不了「去公司领导」的单位变更；
//                    ②申请人不能自批（对照）；③批完后集采领导读本部、自营的数仍是空／被拒。
//   反证：D7107_FIX=1 临时打上「目标单位为公司领导须 bookCanOf 才可批」的修法，断言应转绿。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const FA = path.join(__dirname, '..', 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (process.env.D7107_FIX) fs.writeFileSync(FA, BAK); });
if (process.env.D7107_FIX) {
  const a = "if (!inUnit(me, req) || !reqPlanSee(me, req)) return fail(NOPE_MSG);";
  if (BAK.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, a + "\n  if (req.kind === 'profile' && String(req.orgUnit || '') === '公司领导' && !bookCanOf(me)) return fail(NOPE_MSG);"));
}
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish, call, leak } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const usr = id => S.users.find(u => u._id === id) || {};
(async () => {
  console.log('\n【d7107】问1004 甲4／甲8 单位变更申请提权');
  reset();
  S.users.forEach(u => { u.phoneVerified = true; });
  await call(api, 'o-bj', { action: 'getConfig' });
  const ap = await call(api, 'o-bj', { action: 'applyOrgProfile', orgUnit: '公司领导' });
  console.log('  申请结果 ' + JSON.stringify(ap).slice(0, 160));
  const rq = (S.requests || []).find(r => r.kind === 'profile' && r._openid === 'o-bj');
  if (!rq) { ok(true, '集采领导申请「去公司领导」在申请阶段即被拒（正确）'); finish('d7107'); return; }
  console.log('  签批人 ' + JSON.stringify(rq.signers));
  await call(api, 'o-bj', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(usr('u-bj').orgUnit === '集采分公司', '对照：申请人不能自批');
  await call(api, 'o-bb', { action: 'reviewRequest', id: rq._id, pass: true });
  ok(usr('u-bj').orgUnit === '集采分公司', '贸易分公司领导（无 bookAll）批不了「改去公司领导」——批了就一步跨三本账；现单位=' + usr('u-bj').orgUnit);
  const r = await call(api, 'o-bj', { action: 'listOrders' });
  const r2 = await call(api, 'o-bj', { action: 'listPlans' });
  ok(leak(r, '集采分公司').length === 0 && leak(r2, '集采分公司').length === 0, '集采领导读订单／计划里没有自营、本部的记号（若上一条红则这里多半也红）');
  finish('d7107');
})();
