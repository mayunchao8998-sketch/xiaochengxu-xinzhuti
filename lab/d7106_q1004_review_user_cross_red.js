// -*- coding: utf-8 -*-
// d7106 · 问1004 甲4／甲8：谁能批「人」——贸易分公司领导（无 bookAll）不得批集采、本部、公司领导单位的人
//   现红＝坐实缺陷（疑似 inUnit 对 贸易分公司 领导放行任意 userUnitDoc）：贸易分公司领导 reviewUser 批准了 orgUnit＝公司领导 的 boss 注册，
//   该人 bookCanOf 为真，一步跨三本账。
//   断言（正确口径）：贸易分公司领导批 集采／本部／公司领导 单位的待审人员一律被拒，被审人 status 仍 pending。
//   反证：本演练自身即反证（对照组：集采领导批集采人、贸易领导批贸易人必须通过，证明断言不是一律拒）
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const FA = path.join(__dirname, '..', 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (process.env.D7106_FIX) fs.writeFileSync(FA, BAK); });
// 反证：D7106_FIX=1 临时打上「非 bookAll 领导只批本单位的人」的修法，断言应转绿（证明断言能区分好坏）
if (process.env.D7106_FIX) {
  const a = "if (u2 && !inUnit(me, userUnitDoc(u2))) return fail(NOPE_MSG);";
  if (BAK.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "if (u2 && (!inUnit(me, userUnitDoc(u2)) || (!bookCanOf(me) && me.role !== 'admin' && String(u2.orgUnit || '') !== String(me.orgUnit || '')))) return fail(NOPE_MSG);"));
}
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const st = id => (S.users.find(u => u._id === 'u-' + id) || {}).status;
(async () => {
  console.log('\n【d7106】问1004 甲4／甲8 谁能批人');
  reset();
  S.users.push(
    U('xa', 'boss', { orgUnit: '公司领导', status: 'pending' }),
    U('xb', 'sales', { orgUnit: '集采分公司', status: 'pending' }),
    U('xc', 'sales', { orgUnit: '物资贸易总部', status: 'pending' }),
    U('xd', 'sales', { orgUnit: '贸易分公司', status: 'pending' }),
    U('xe', 'sales', { orgUnit: '集采分公司', status: 'pending' }));
  S.users.forEach(u => { u.phoneVerified = true; });
  const bb = S.users.find(u => u.role === 'boss' && u.orgUnit === '贸易分公司' && !u.bookAll);
  const jb = S.users.find(u => u.role === 'boss' && u.orgUnit === '集采分公司');
  console.log('  贸易领导=' + (bb && bb._openid) + ' 集采领导=' + (jb && jb._openid));
  await call(api, bb._openid, { action: 'getConfig' });
  await call(api, bb._openid, { action: 'reviewUser', id: 'u-xa', pass: true });
  ok(st('xa') === 'pending', '贸易分公司领导不能批准「公司领导」单位的 boss 注册（批了＝一步 bookCanOf 跨三本账）');
  await call(api, bb._openid, { action: 'reviewUser', id: 'u-xb', pass: true });
  ok(st('xb') === 'pending', '贸易分公司领导不能批准集采分公司的人');
  await call(api, bb._openid, { action: 'reviewUser', id: 'u-xc', pass: true });
  ok(st('xc') === 'pending', '贸易分公司领导不能批准物资贸易总部的人');
  // 对照组
  await call(api, bb._openid, { action: 'reviewUser', id: 'u-xd', pass: true });
  ok(st('xd') === 'active', '对照：贸易分公司领导批本单位的人可以通过');
  await call(api, jb._openid, { action: 'reviewUser', id: 'u-xe', pass: true });
  ok(st('xe') === 'active', '对照：集采领导批本单位的人可以通过');
  console.log('  状态 xa/xb/xc=' + st('xa') + '/' + st('xb') + '/' + st('xc'));
  finish('d7106');
})();
