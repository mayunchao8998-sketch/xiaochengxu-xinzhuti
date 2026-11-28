// -*- coding: utf-8 -*-
// d7249（问1004-43，原 Fable d7179，已修转绿）· 曾红＝缺陷「没填单位的老领导 qUnitWeek 拿到自营在库吨数」（问1004 丙1；裁定④空单位老领导不算公司领导、不跨账；问499 修补五「没填单位的领导不给自营吨数」）
//   现状：actQUnitWeek 只判 unitScope(me) 为真，没填单位的领导 unitScope 是空范围占位（真值），照样封一份周报，rem 里是自营各规格在库吨；
//         qStock／qLedger／qBoot 都有 emptyUnitBoss 这道闸，这里漏了。
//   反证：d7249_mut 撤掉 actQUnitWeek 的 emptyUnitBoss 闸，应转红
'use strict';
const Q = require('./q452_fixture');
const { L, S, FAM, NAME, SPEC, TOK, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d7249】没填单位的老领导 qUnitWeek 拿到自营在库吨' + (''));
  reset(); S.users.push({ _id: 'u-eb', _openid: 'o-eb', name: '人eb', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '' });
  const lg = console.log; console.log = () => {};
  const r = await call(api, 'o-eb', { action: 'qUnitWeek' }); console.log = lg;
  const s = JSON.stringify(r && r.data === undefined ? null : r && r.data);
  const seen = FAM.filter(o => s.indexOf(TOK[o]) >= 0 || s.indexOf(SPEC[o]) >= 0).map(o => NAME[o]);
  const i = s.indexOf(SPEC['']);
  ok(seen.length === 0, '没填单位的老领导 qUnitWeek 回包不带任何一本账的规格、单号' + (seen.length ? '　现状带：' + seen.join('、') + '　…' + s.slice(Math.max(0, i - 10), i + 70) : ''));
  // 正对照：贸易分公司领导照常拿得到本单位周报
  const r2 = await (async () => { console.log = () => {}; try { return await call(api, 'o-bb', { action: 'qUnitWeek' }); } finally { console.log = lg; } })();
  ok(r2 && r2.ok === true, '正对照：贸易分公司领导 qUnitWeek 照常给（' + JSON.stringify(r2).slice(0, 50) + '）');
  finish('d7249');
})();
